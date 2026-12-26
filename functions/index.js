/**
 * 崇德心靈種子 — Cloud Functions
 *
 * 慈語
 *   getQuotes             取得慈語目錄。登入者拿到全部，未登入（智慧語錄頁）只拿到一般慈語
 *   onQuoteWritten        慈語有變動時標記目錄需要更新
 *   refreshQuoteCatalog   每 10 分鐘檢查一次，需要時重建目錄
 *   recordWisdomDraw      智慧語錄頁每抽一次就記一筆（不需登入，不含訪客資訊）
 * 萌芽解憂所
 *   askQuotes             用 RAG 挑出最合適的仙佛慈語，並存進歷史紀錄
 *   getAiHistory          讀取自己的歷史紀錄
 *   clearAiHistory        清除自己的歷史紀錄
 * 管理後台
 *   saveEvent / deleteEvent / reorderEvents   近期活動
 *   getWisdomDraws        最近 7 天智慧語錄被抽到的語錄
 * 寒假成長挑戰
 *   joinGrowthChallenge        加入挑戰，並發送推播與歡迎信
 *   onUserWrittenForChallenge  使用者澆水 / 寫心田 / 完成小任務時，更新連續完成天數
 *   sendDailyChallengeReminder 每天早上 9 點、晚上 9 點（台灣時間）用推播與 Gmail 提醒還沒完成的參加者
 *   sendChallengeReminderNow   管理後台：立刻發送一次提醒（測試用）
 *   previewChallengeReminders  管理後台：各種狀況下提醒的推播與信件內容（不發送）
 *   listGrowthChallengers / removeGrowthChallenger   管理後台：參加名單
 *   sendQueuedMail             寄出 mail_queue 裡的信（Gmail）
 *
 * Gemini API 金鑰只存在 Firebase Secret Manager（GEMINI_API_KEY），不會出現在前端程式碼或 git 裡。
 * Gmail 的帳號與應用程式密碼也存在 Secret Manager（GMAIL_USER、GMAIL_APP_PASSWORD）。
 * quote_catalog、ai_chats、wisdom_draws、push_tokens、mail_queue 沒有開放給前端，只能透過這裡的函式存取；
 * growth_challenge 前端只能讀。
 */
import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { setGlobalOptions } from 'firebase-functions/v2';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onDocumentCreated, onDocumentWritten } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret } from 'firebase-functions/params';
import * as logger from 'firebase-functions/logger';
import {
  GeminiError,
  MAX_PICKED,
  TIMEOUT_STATUS,
  embedTexts,
  isKeyError,
  normalizeApiKey,
  pickQuotes,
  retrieve,
} from './rag.js';
import { loadCatalog, metaRef, needsRebuild, rebuildCatalog } from './catalog.js';
import { requireAdmin } from './admin.js';
import { parseEventInput } from './events.js';
import { createRateLimiter, listRecentDraws, recordDraw } from './wisdomDraws.js';
import {
  COLLECTION as CHALLENGE,
  ROLLOUT as CHALLENGE_ROLLOUT,
  currentStreak,
  dailyTaskDoneOn,
  initialProgress,
  isDayComplete,
  isCountableDay,
  markTask,
  notifyPrefs,
  parseNotifyPrefs,
  reminderFor,
  reminderSlot,
  applyUpdate,
  prevDayKey,
  todayKey,
} from './growthChallenge.js';
import {
  challengeReminderMail,
  challengeWelcomeMail,
  isPushToken,
  queueMail,
  removePushTokens,
  savePushToken,
  sendPushBatch,
  sendPushToUser,
} from './notify.js';
import { sendMail } from './mail.js';

initializeApp();
const db = getFirestore();

const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');
// Gmail 還沒設定好之前，在 functions/.env 寫 GMAIL_ENABLED=false：
// 部署時 Firebase 會檢查所有宣告過的金鑰，關掉時連宣告都不做，其他函式才能照常部署
const MAIL_ENABLED = process.env.GMAIL_ENABLED !== 'false';
const GMAIL_USER = MAIL_ENABLED ? defineSecret('GMAIL_USER') : null;
const GMAIL_APP_PASSWORD = MAIL_ENABLED ? defineSecret('GMAIL_APP_PASSWORD') : null;

// Firestore 資料庫也在 asia-east1，觸發器必須跟資料庫同一區
setGlobalOptions({ region: 'asia-east1', maxInstances: 3 });

// 交給 Gemini 挑選的候選慈語數量
const TOP_K = 8;
const MAX_QUESTION_LENGTH = 300;
// 每隔多久確認一次目錄有沒有新版本（只讀 1 份 meta 文件）
const CATALOG_CHECK_MS = 5 * 60 * 1000;
// 排程重建時最多替幾則新慈語算向量；免費額度每分鐘 100 則，留一些給使用者提問
const SCHEDULED_EMBED_LIMIT = 80;
// 萌芽解憂所保留最近幾筆問答
const HISTORY_LIMIT = 50;
// 道親身分的快取時間；管理員修改後最晚這麼久生效
const TAOQIN_CACHE_MS = 10 * 60 * 1000;

// 一次提問的時間預算。Function 上限是 60 秒，前端會等到 70 秒；
// 超過預算還沒挑好慈語，就直接回傳相似度最高的幾則，不讓使用者白等。
const REQUEST_BUDGET_MS = 50_000;
const EMBED_TIMEOUT_MS = 10_000;
const PICK_TIMEOUT_MS = 30_000;
// 剩下的時間少於這個數字，就不呼叫 Gemini 挑選了
const MIN_PICK_TIME_MS = 5_000;
const FALLBACK_REPLY = '為你找到幾則相關的仙佛慈語，願它們陪你走過此刻。';

// ───────────── 慈語目錄 ─────────────

let catalog = null; // { version, quotes, byId, withVectors, checkedAt }
let catalogLoading = null;

/** 取得慈語目錄。大多數時候直接用記憶體裡的；每 5 分鐘只花 1 次讀取確認有沒有新版本 */
function getCatalog() {
  if (catalog && Date.now() - catalog.checkedAt < CATALOG_CHECK_MS) return Promise.resolve(catalog);

  // 同時有好幾個請求時共用同一次讀取
  catalogLoading ??= (async () => {
    let meta = (await metaRef(db).get()).data();
    if (!meta?.version) {
      // 第一次使用：直接從 daily_quotes 建立（沿用舊版向量，不需要金鑰）
      logger.info('慈語目錄不存在，開始建立');
      await rebuildCatalog(db, null, { maxEmbed: 0 });
      meta = (await metaRef(db).get()).data();
    }
    if (catalog?.version === meta.version) {
      catalog.checkedAt = Date.now();
    } else {
      catalog = { ...(await loadCatalog(db, meta)), checkedAt: Date.now() };
    }
    return catalog;
  })().finally(() => { catalogLoading = null; });

  return catalogLoading;
}

const toPublicQuote = ({ id, content, author, type }) => ({ id, content, author, type });

export const getQuotes = onCall(async (request) => {
  const { quotes } = await getCatalog();
  // 智慧語錄頁不需要登入，只提供一般慈語（等同非道親）
  const visible = request.auth ? quotes : quotes.filter((q) => q.type === 'non_Taoqin');
  return { quotes: visible.map(toPublicQuote) };
});

// 活動現場很多人會共用同一個 WiFi（同一個 IP），所以上限放得很寬，只擋惡意灌資料
const allowDraw = createRateLimiter(300);

/** 智慧語錄頁抽一次就呼叫一次。不需要登入，所以只接受目錄裡真的存在的一般慈語 */
export const recordWisdomDraw = onCall(async (request) => {
  if (!allowDraw(request.rawRequest.ip)) throw new HttpsError('resource-exhausted', '請稍後再試');
  const quote = (await getCatalog()).byId.get(request.data?.quoteId);
  if (quote?.type !== 'non_Taoqin') throw new HttpsError('invalid-argument', '找不到這則語錄');
  await recordDraw(db, quote.id);
  return { ok: true };
});

/** 慈語被新增、修改或刪除時，只標記「需要更新」，由排程統一重建，避免大量上傳時重建好幾百次 */
export const onQuoteWritten = onDocumentWritten('daily_quotes/{quoteId}', async () => {
  await metaRef(db).set({ dirtyAt: Date.now() }, { merge: true });
});

export const refreshQuoteCatalog = onSchedule(
  { schedule: 'every 10 minutes', secrets: [GEMINI_API_KEY], timeoutSeconds: 300, memory: '512MiB' },
  async () => {
    const meta = (await metaRef(db).get()).data();
    if (!needsRebuild(meta)) return;

    const result = await rebuildCatalog(db, normalizeApiKey(GEMINI_API_KEY.value()), {
      maxEmbed: SCHEDULED_EMBED_LIMIT,
      maxWaitMs: 60_000,
    });
    logger.info('慈語目錄已重建', result);
  },
);

// ───────────── 萌芽解憂所 ─────────────

const chatRef = (uid) => db.collection('ai_chats').doc(uid);
const legacyHistoryRef = (uid) => chatRef(uid).collection('messages');

const requireAuth = (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', '請先登入');
  return request.auth.uid;
};

const taoQinCache = new Map(); // uid → { value, at }

/** 道親身分以資料庫為準，不相信前端傳來的值；判斷方式與前端抽慈語一致 */
async function isTaoQinUser(uid) {
  const cached = taoQinCache.get(uid);
  if (cached && Date.now() - cached.at < TAOQIN_CACHE_MS) return cached.value;
  const value = (await db.collection('users').doc(uid).get()).data()?.isTaoQin === true;
  taoQinCache.set(uid, { value, at: Date.now() });
  return value;
}

/** Gemini 太慢或太忙時，改用相似度最高的幾則，至少讓使用者拿到慈語 */
const shouldFallback = (err) =>
  err instanceof GeminiError && (err.status === TIMEOUT_STATUS || err.status === 429 || err.status >= 500);

export const askQuotes = onCall(
  { secrets: [GEMINI_API_KEY], timeoutSeconds: 60, memory: '512MiB' },
  async (request) => {
    const uid = requireAuth(request);

    const question = String(request.data?.question ?? '').trim();
    if (!question) {
      throw new HttpsError('invalid-argument', '請輸入想問的問題');
    }
    if (question.length > MAX_QUESTION_LENGTH) {
      throw new HttpsError('invalid-argument', `問題請在 ${MAX_QUESTION_LENGTH} 字以內`);
    }

    const apiKey = normalizeApiKey(GEMINI_API_KEY.value());
    const startedAt = Date.now();
    const timing = {};
    let reply;
    let quotes;
    try {
      const [{ withVectors }, isTaoQin] = await Promise.all([getCatalog(), isTaoQinUser(uid)]);
      timing.catalogMs = Date.now() - startedAt;
      const visibleQuotes = withVectors.filter((q) => isTaoQin || q.type === 'non_Taoqin');

      let t = Date.now();
      const [queryVector] = await embedTexts(apiKey, [question], 'RETRIEVAL_QUERY', {
        maxWaitMs: 5_000,
        timeoutMs: EMBED_TIMEOUT_MS,
      });
      timing.embedMs = Date.now() - t;

      const candidates = retrieve(queryVector, visibleQuotes, TOP_K);
      if (candidates.length === 0) {
        throw new HttpsError('failed-precondition', '慈語索引還沒建立好，請通知管理員');
      }

      let picked;
      const remaining = REQUEST_BUDGET_MS - (Date.now() - startedAt);
      t = Date.now();
      try {
        if (remaining < MIN_PICK_TIME_MS) throw new GeminiError(TIMEOUT_STATUS, '時間預算不足，略過挑選');
        const result = await pickQuotes(apiKey, question, candidates, {
          timeoutMs: Math.min(PICK_TIMEOUT_MS, remaining),
        });
        reply = result.reply;
        picked = result.picked;
      } catch (err) {
        if (!shouldFallback(err)) throw err;
        logger.warn('挑選慈語太慢或失敗，改用相似度最高的慈語', { uid, error: err.message });
        timing.fallback = true;
        reply = FALLBACK_REPLY;
        picked = candidates.slice(0, MAX_PICKED).map((_, i) => i);
      }
      timing.pickMs = Date.now() - t;

      // 慈語內容直接取自資料庫，一字不改地回傳
      quotes = picked.map((i) => toPublicQuote(candidates[i]));
    } catch (err) {
      if (err instanceof HttpsError) throw err;
      logger.error('askQuotes 失敗', { uid, error: err.message });
      if (isKeyError(err)) {
        logger.error('GEMINI_API_KEY 無效：請用 npm run check-key 確認金鑰後，重新執行 functions:secrets:set 並重新部署');
        throw new HttpsError('failed-precondition', 'AI 服務的金鑰設定有誤，請通知管理員');
      }
      if (err instanceof GeminiError && err.status === 429) {
        throw new HttpsError('resource-exhausted', '目前提問的人太多了，請稍等一分鐘再試 🙏');
      }
      throw new HttpsError('internal', 'AI 暫時無法回應，請稍後再試');
    }

    // 各步驟花了多久，回答變慢時看紀錄就知道卡在哪裡（npm run logs）
    logger.info('askQuotes 完成', { ...timing, totalMs: Date.now() - startedAt });

    // 每位使用者的紀錄放在同一份文件；arrayUnion 直接附加，不需要先讀取。
    // 只存慈語 id，之後讀歷史時再從目錄取原文，確保顯示的永遠是原文
    const createdAt = Date.now();
    try {
      await chatRef(uid).set({
        entries: FieldValue.arrayUnion({ question, reply, quoteIds: quotes.map((q) => q.id), createdAt }),
      }, { merge: true });
    } catch (err) {
      // 存不進歷史不影響這次回答
      logger.warn('儲存歷史紀錄失敗', { uid, error: err.message });
    }

    return { reply, quotes, createdAt };
  },
);

export const getAiHistory = onCall(async (request) => {
  const uid = requireAuth(request);
  const [snap, { byId }] = await Promise.all([chatRef(uid).get(), getCatalog()]);
  const data = snap.data();
  let entries = data?.entries || [];
  let needsWrite = false;

  // 舊版每筆問答一份文件；第一次讀取時搬進同一份文件，之後打開只要讀 1 次
  if (!data?.migrated) {
    const legacy = await legacyHistoryRef(uid).orderBy('createdAt', 'desc').limit(HISTORY_LIMIT).get();
    if (!legacy.empty) {
      entries = [...legacy.docs.map((d) => {
        const { question, reply, quoteIds, createdAt } = d.data();
        return { question, reply: reply || '', quoteIds: quoteIds || [], createdAt };
      }), ...entries];
      await db.recursiveDelete(legacyHistoryRef(uid));
    }
    needsWrite = true;
  }

  entries.sort((a, b) => a.createdAt - b.createdAt);
  if (entries.length > HISTORY_LIMIT) {
    entries = entries.slice(-HISTORY_LIMIT);
    needsWrite = true;
  }
  if (needsWrite) await chatRef(uid).set({ entries, migrated: true }, { merge: true });

  return {
    entries: entries.map((e) => ({
      id: String(e.createdAt),
      question: e.question,
      reply: e.reply || '',
      // 已被刪除的慈語就略過
      quotes: (e.quoteIds || []).map((id) => byId.get(id)).filter(Boolean).map(toPublicQuote),
      createdAt: e.createdAt,
    })),
  };
});

export const clearAiHistory = onCall(async (request) => {
  const uid = requireAuth(request);
  // 連同舊版的子集合一起刪除
  await db.recursiveDelete(chatRef(uid));
  await chatRef(uid).set({ entries: [], migrated: true });
  return { ok: true };
});

// ───────────── 管理後台：近期活動 ─────────────
// 活動的 Firestore 規則是「前端不可寫」，所以由這裡用 Admin SDK 寫入，並檢查是不是管理員。

// Firestore 的 NOT_FOUND 錯誤代碼
const FIRESTORE_NOT_FOUND = 5;

export const saveEvent = onCall(async (request) => {
  requireAdmin(request);
  const { id, title, description, posterUrl, endDate } = parseEventInput(request.data);
  const events = db.collection('events');

  if (id) {
    try {
      // update 遇到不存在的文件會直接失敗，不必先讀一次確認
      await events.doc(id).update({
        title,
        description,
        posterUrl,
        // 清空結束日期 = 一直顯示，所以要把欄位整個拿掉
        endDate: endDate || FieldValue.delete(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    } catch (err) {
      if (err.code === FIRESTORE_NOT_FOUND) throw new HttpsError('not-found', '找不到這個活動，可能已經被刪除了');
      throw err;
    }
    return { id };
  }

  // 新活動排在最前面：order 比目前最小的再小 1（order 越小越前面）
  const first = await events.orderBy('order', 'asc').limit(1).get();
  const order = (first.empty ? 0 : first.docs[0].data().order) - 1;

  const ref = await events.add({
    title,
    description,
    posterUrl,
    order,
    ...(endDate ? { endDate } : {}),
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  return { id: ref.id };
});

export const deleteEvent = onCall(async (request) => {
  requireAdmin(request);
  const id = String(request.data?.id ?? '');
  if (!/^[^/]{1,1500}$/.test(id)) throw new HttpsError('invalid-argument', '活動編號不正確');
  await db.collection('events').doc(id).delete();
  return { ok: true };
});

const MAX_REORDER = 200;

/** 依照 ids 的順序重新編排活動（第一個 order = 0）；已被刪除的活動會被略過 */
export const reorderEvents = onCall(async (request) => {
  requireAdmin(request);
  const ids = request.data?.ids;
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_REORDER
      || !ids.every((id) => typeof id === 'string' && /^[^/]{1,1500}$/.test(id))
      || new Set(ids).size !== ids.length) {
    throw new HttpsError('invalid-argument', '活動順序資料不正確');
  }

  const refs = ids.map((id) => db.collection('events').doc(id));
  const snaps = await db.getAll(...refs);
  const batch = db.batch();
  snaps.forEach((snap, index) => {
    if (snap.exists) batch.update(snap.ref, { order: index });
  });
  await batch.commit();
  return { ok: true };
});

// ───────────── 管理後台：智慧語錄 ─────────────

/** 最近 7 天的抽籤紀錄；語錄內容另外放在 quotes，同一則被抽很多次也只傳一份 */
export const getWisdomDraws = onCall(async (request) => {
  requireAdmin(request);
  const [days, { byId }] = await Promise.all([listRecentDraws(db), getCatalog()]);
  const ids = new Set(days.flatMap((day) => day.draws.map((draw) => draw.id)));
  return {
    days,
    // 已經從資料庫刪除的語錄不會出現在這裡，由前端標示
    quotes: [...ids].map((id) => byId.get(id)).filter(Boolean).map(toPublicQuote),
  };
});

// ───────────── 寒假成長挑戰 ─────────────

const challengeRef = (uid) => db.collection(CHALLENGE).doc(uid);

/** 開放範圍是 'admin' 時，只有管理員能加入 */
function requireChallengeAccess(request) {
  const uid = requireAuth(request);
  if (CHALLENGE_ROLLOUT === 'admin') requireAdmin(request);
  return uid;
}

/**
 * 加入挑戰。前端在使用者按下「加入挑戰」時呼叫，可以順便帶上這台裝置的推播代碼，
 * 以及使用者選的通知設定 notify: { push, email }（不想收的就不會發）。
 * 已經加入過的人再呼叫，只會補存推播代碼，不會重複寄信。
 */
export const joinGrowthChallenge = onCall(async (request) => {
  const uid = requireChallengeAccess(request);
  const pushToken = request.data?.pushToken;
  if (pushToken != null && !isPushToken(pushToken)) throw new HttpsError('invalid-argument', '推播代碼不正確');
  const chosenPrefs = parseNotifyPrefs(request.data?.notify);

  const userRef = db.collection('users').doc(uid);
  const now = Date.now();
  const { joined, name, prefs } = await db.runTransaction(async (tx) => {
    const [userSnap, challengeSnap] = await Promise.all([tx.get(userRef), tx.get(challengeRef(uid))]);
    const user = userSnap.data() ?? {};
    const name = user.name || request.auth.token.name || '種子主人';
    const prefs = notifyPrefs({ challengeNotify: { ...user.challengeNotify, ...chosenPrefs } });
    if (challengeSnap.exists) return { joined: false, name, prefs };
    tx.set(challengeRef(uid), { name, joinedAt: now, ...initialProgress(user, now) });
    tx.set(userRef, { growthChallengeJoinedAt: now, challengeNotify: prefs }, { merge: true });
    return { joined: true, name, prefs };
  });

  if (pushToken) await savePushToken(db, uid, pushToken);
  if (!joined) return { alreadyJoined: true, pushed: 0, mailQueued: false };

  // 通知失敗不影響加入；原因寫進紀錄（npm run logs）
  let pushed = 0;
  if (prefs.push) {
    try {
      pushed = await sendPushToUser(db, uid, {
        title: '🌱 已加入寒假成長挑戰',
        body: `${name}，每天澆水 💧＋寫心田 🌾＋小任務 🎯，一起累積連續天數吧！`,
      });
    } catch (err) {
      logger.warn('加入挑戰的推播失敗', { uid, error: err.message });
    }
  }

  let mailQueued = false;
  const { email, email_verified: emailVerified } = request.auth.token;
  if (prefs.email && email && emailVerified) {
    try {
      await queueMail(db, { to: email, uid, kind: 'challenge-welcome', ...challengeWelcomeMail(name) });
      mailQueued = true;
    } catch (err) {
      logger.warn('加入挑戰的歡迎信排入佇列失敗', { uid, error: err.message });
    }
  }

  return { alreadyJoined: false, pushed, mailQueued, prefs };
});

/**
 * 使用者澆水（lastCheckIn）或寫下今天的心田（lastJournalDate）時，記到挑戰進度裡。
 * 只有已加入挑戰的人（users 有 growthChallengeJoinedAt）才會多讀一次，其他人的寫入直接略過。
 */
export const onUserWrittenForChallenge = onDocumentWritten('users/{uid}', async (event) => {
  const before = event.data?.before?.data() ?? {};
  const after = event.data?.after?.data();
  if (!after?.growthChallengeJoinedAt) return;

  const tasks = [];
  if (after.lastCheckIn !== before.lastCheckIn && isCountableDay(after.lastCheckIn)) tasks.push(['water', after.lastCheckIn]);
  if (after.lastJournalDate !== before.lastJournalDate && isCountableDay(after.lastJournalDate)) tasks.push(['journal', after.lastJournalDate]);
  const taskDate = after.dailyTask?.date;
  if (dailyTaskDoneOn(after, taskDate) && !dailyTaskDoneOn(before, taskDate) && isCountableDay(taskDate)) tasks.push(['task', taskDate]);
  const nameChanged = after.name && after.name !== before.name;
  if (tasks.length === 0 && !nameChanged) return;

  const ref = challengeRef(event.params.uid);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return;
    let doc = snap.data();
    let update = {};
    for (const [task, key] of tasks) {
      const change = markTask(doc, key, task);
      if (!change) continue;
      doc = applyUpdate(doc, change);
      update = { ...update, ...change };
    }
    if (nameChanged && after.name !== doc.name) update.name = after.name;
    if (Object.keys(update).length > 0) tx.update(ref, update);
  });
});

const reminderStatusRef = () => db.collection('job_status').doc('challengeReminder');

// Firebase Auth 一次最多查 100 位使用者
const AUTH_LOOKUP_LIMIT = 100;

/**
 * 參加者登入用的 Google 帳戶 Email（已驗證的才算）。
 * 不用 users 文件裡的 email：那個欄位本人改得到，改成別人的信箱就能讓提醒寄給別人。
 * @returns {Promise<Map<string, string>>} uid → Email
 */
async function verifiedEmails(uids) {
  const emails = new Map();
  for (let i = 0; i < uids.length; i += AUTH_LOOKUP_LIMIT) {
    const { users } = await getAuth().getUsers(uids.slice(i, i + AUTH_LOOKUP_LIMIT).map((uid) => ({ uid })));
    users.forEach((u) => { if (u.email && u.emailVerified) emails.set(u.uid, u.email); });
  }
  return emails;
}

/**
 * 提醒所有今天還沒完成的參加者：設定裡有開推播的發推播、有開 Gmail 的寄信。
 * 結果依早上 / 晚上分開記在 job_status/challengeReminder。
 * @param {'schedule'|'admin'} trigger
 * @param {'morning'|'evening'} slot
 */
async function sendChallengeReminders(trigger, slot) {
  const now = Date.now();
  const snap = await db.collection(CHALLENGE).get();
  const pushItems = [];
  const mails = [];
  let reminded = 0;

  if (!snap.empty) {
    const uids = snap.docs.map((d) => d.id);
    const [users, emails] = await Promise.all([
      db.getAll(...uids.map((uid) => db.collection('users').doc(uid))),
      verifiedEmails(uids),
    ]);
    snap.docs.forEach((d, i) => {
      const data = d.data();
      const reminder = reminderFor(data, now, slot);
      if (!reminder) return;
      const prefs = notifyPrefs(users[i].data());
      if (prefs.push) pushItems.push({ uid: d.id, title: reminder.title, body: reminder.body });
      const email = emails.get(d.id);
      if (prefs.email && email) {
        mails.push({ to: email, uid: d.id, kind: 'challenge-reminder', ...challengeReminderMail(users[i].data()?.name || data.name, reminder) });
      }
      if (prefs.push || (prefs.email && email)) reminded += 1;
    });
  }

  const [{ sent, failed }] = await Promise.all([
    sendPushBatch(db, pushItems),
    Promise.all(mails.map((mail) => queueMail(db, mail))),
  ]);
  const summary = {
    at: now,
    trigger,
    participants: snap.size,
    reminded,
    devicesSent: sent,
    devicesFailed: failed,
    emailsQueued: mails.length,
  };
  await reminderStatusRef().set({ [slot]: summary }, { merge: true });
  return { slot, ...summary };
}

export const sendDailyChallengeReminder = onSchedule(
  { schedule: '0 9,21 * * *', timeZone: 'Asia/Taipei', timeoutSeconds: 300 },
  async () => {
    const slot = reminderSlot();
    logger.info('寒假挑戰提醒已發送', await sendChallengeReminders('schedule', slot));
  },
);

/** 管理後台：不用等到 9 點，立刻發送一次早上（morning）或晚上（evening）的提醒 */
export const sendChallengeReminderNow = onCall(async (request) => {
  requireAdmin(request);
  const slot = ['morning', 'evening'].includes(request.data?.slot) ? request.data.slot : reminderSlot();
  return sendChallengeReminders('admin', slot);
});

/**
 * 管理後台：預覽各種狀況下早上、晚上會收到的提醒（用範例資料產生，不會發送）
 * 內容和真正發送的是同一段程式產生的。
 */
export const previewChallengeReminders = onCall(async (request) => {
  requireAdmin(request);
  const now = Date.now();
  const today = todayKey(now);
  const yesterday = prevDayKey(today);
  const samples = [
    { label: '剛加入、今天還沒開始', doc: { days: {}, streak: 0, best: 0 } },
    { label: '連續 5 天、今天還沒開始', doc: { days: {}, streak: 5, best: 5, lastCompleteDate: yesterday } },
    { label: '連續 5 天、今天澆水了', doc: { days: { [today]: { water: true } }, streak: 5, best: 5, lastCompleteDate: yesterday } },
    { label: '今天寫了心田、還沒澆水和小任務', doc: { days: { [today]: { journal: true } }, streak: 0, best: 0 } },
    { label: '連續 5 天、只差小任務', doc: { days: { [today]: { water: true, journal: true } }, streak: 5, best: 5, lastCompleteDate: yesterday } },
    { label: '中斷過（最高 7 天）', doc: { days: {}, streak: 7, best: 7, lastCompleteDate: prevDayKey(prevDayKey(yesterday)) } },
  ];
  const name = '小樹苗';
  return {
    samples: samples.map(({ label, doc }) => ({
      label,
      morning: reminderFor(doc, now, 'morning'),
      evening: reminderFor(doc, now, 'evening'),
    })),
    welcomeMail: challengeWelcomeMail(name),
    reminderMail: challengeReminderMail(name, reminderFor(samples[2].doc, now, 'evening')),
  };
});

/** 管理後台：參加挑戰的名單（含 Email、通知裝置數、歡迎信寄送狀態） */
export const listGrowthChallengers = onCall(async (request) => {
  requireAdmin(request);
  const [snap, reminderSnap] = await Promise.all([db.collection(CHALLENGE).get(), reminderStatusRef().get()]);
  // 舊版只有早上一次、欄位直接放在文件上，當作早上的結果
  const { morning, evening, ...legacy } = reminderSnap.data() ?? {};
  const lastReminder = { morning: morning ?? (legacy.at ? legacy : null), evening: evening ?? null };
  if (snap.empty) return { today: todayKey(), challengers: [], lastReminder };

  const uids = snap.docs.map((d) => d.id);
  const [users, tokens, mails] = await Promise.all([
    db.getAll(...uids.map((uid) => db.collection('users').doc(uid))),
    db.getAll(...uids.map((uid) => db.collection('push_tokens').doc(uid))),
    db.collection('mail_queue').where('kind', '==', 'challenge-welcome').get(),
  ]);
  const mailByUid = new Map(mails.docs.map((d) => d.data()).sort((a, b) => a.createdAt - b.createdAt).map((m) => [m.uid, m]));

  const today = todayKey();
  const challengers = snap.docs.map((d, i) => {
    const data = d.data();
    const mail = mailByUid.get(d.id);
    return {
      uid: d.id,
      name: data.name,
      email: users[i].data()?.email ?? '',
      joinedAt: data.joinedAt,
      streak: currentStreak(data),
      best: data.best ?? 0,
      lastCompleteDate: data.lastCompleteDate ?? null,
      today: data.days?.[today] ?? {},
      completedDays: Object.entries(data.days ?? {}).filter(([key, day]) => isDayComplete(key, day)).length,
      devices: tokens[i].data()?.tokens?.length ?? 0,
      mailStatus: mail?.status ?? null,
      mailError: mail?.error ?? null,
    };
  });
  return { today, challengers, lastReminder };
});

/** 管理後台：把某人移出挑戰（測試加入流程用），連同推播代碼一起刪除 */
export const removeGrowthChallenger = onCall(async (request) => {
  requireAdmin(request);
  const uid = String(request.data?.uid ?? '');
  if (!/^[^/]{1,128}$/.test(uid)) throw new HttpsError('invalid-argument', '使用者編號不正確');
  const batch = db.batch();
  batch.delete(challengeRef(uid));
  batch.set(db.collection('users').doc(uid), { growthChallengeJoinedAt: FieldValue.delete() }, { merge: true });
  await batch.commit();
  await removePushTokens(db, uid);
  return { ok: true };
});

/**
 * 寄出 mail_queue 裡的信。需要先在 Secret Manager 設定 GMAIL_USER 與 GMAIL_APP_PASSWORD（見 README）。
 * 寄送結果寫回同一份文件（status: sent / failed）。
 * GMAIL_ENABLED=false 時不建立這個函式（見上方 MAIL_ENABLED）。
 */
export const sendQueuedMail = !MAIL_ENABLED ? undefined : onDocumentCreated(
  { document: 'mail_queue/{id}', secrets: [GMAIL_USER, GMAIL_APP_PASSWORD] },
  async (event) => {
    const mail = event.data?.data();
    if (!mail || mail.status !== 'pending') return;
    try {
      await sendMail({ user: GMAIL_USER.value(), pass: GMAIL_APP_PASSWORD.value() }, mail);
      // 每天的提醒信寄出就刪掉，佇列才不會越堆越多；寄失敗的留著方便查原因
      if (mail.kind === 'challenge-reminder') await event.data.ref.delete();
      else await event.data.ref.update({ status: 'sent', sentAt: Date.now() });
    } catch (err) {
      logger.error('寄信失敗', { id: event.params.id, error: err.message });
      await event.data.ref.update({ status: 'failed', error: String(err.message).slice(0, 300) });
    }
  },
);
