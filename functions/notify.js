/**
 * 通知：Web Push（Firebase Cloud Messaging）與 Email（Gmail）。
 *
 * push_tokens/{uid}   { tokens: string[] }   每台允許通知的裝置一組推播代碼
 * mail_queue/{id}     { to, subject, text, html, status, createdAt }
 *
 * 兩個 collection 都沒有開放給前端（推播代碼和 Email 不能被其他使用者讀到），只有 Cloud Function 能讀寫。
 * Email 先放進 mail_queue，由 sendQueuedMail 寄出；這樣 Gmail 的應用程式密碼還沒設定時，其他功能照樣能部署。
 */
import { FieldValue } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';

export const SITE_URL = 'https://ntustcdvc1979.github.io/ntustcdvc-seed/';
const ICON_URL = `${SITE_URL}newlogo_icon.ico`;

const tokensRef = (db, uid) => db.collection('push_tokens').doc(uid);

// FCM 的推播代碼很長，但不會超過這個長度；也擋掉明顯不是代碼的值
export const isPushToken = (token) => typeof token === 'string' && /^[\w:-]{20,4096}$/.test(token);

export async function savePushToken(db, uid, token) {
  await tokensRef(db, uid).set({ tokens: FieldValue.arrayUnion(token), updatedAt: Date.now() }, { merge: true });
}

// 這些錯誤代表代碼已經失效（使用者取消通知、清除網站資料、換手機）
const DEAD_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/invalid-argument',
]);

const toMessage = (token, { title, body, link = SITE_URL }) => ({
  token,
  webpush: {
    notification: { title, body, icon: ICON_URL },
    fcmOptions: { link },
  },
  // service worker（public/push-sw.js）也會讀 data，避免不同瀏覽器格式不同
  data: { title, body, link },
});

// FCM 一次最多送 500 則
const FCM_BATCH = 500;

/**
 * 一次發送很多則推播（每個人可以是不同內容），送到每個人的所有裝置；失效的代碼順便清掉。
 * @param {Array<{ uid: string, title: string, body: string, link?: string }>} items
 * @returns {Promise<{ sent: number, failed: number }>} 成功 / 失敗的裝置數
 */
export async function sendPushBatch(db, items) {
  if (items.length === 0) return { sent: 0, failed: 0 };
  const tokenSnaps = await db.getAll(...items.map((item) => tokensRef(db, item.uid)));

  const messages = [];
  const owners = [];
  items.forEach((item, i) => {
    for (const token of tokenSnaps[i].data()?.tokens ?? []) {
      messages.push(toMessage(token, item));
      owners.push({ uid: item.uid, token });
    }
  });

  let sent = 0;
  let failed = 0;
  const dead = new Map(); // uid → 失效的代碼
  for (let start = 0; start < messages.length; start += FCM_BATCH) {
    const { responses } = await getMessaging().sendEach(messages.slice(start, start + FCM_BATCH));
    responses.forEach((r, j) => {
      if (r.success) { sent += 1; return; }
      failed += 1;
      const { uid, token } = owners[start + j];
      if (DEAD_TOKEN_CODES.has(r.error?.code)) dead.set(uid, [...(dead.get(uid) ?? []), token]);
    });
  }
  await Promise.all([...dead].map(([uid, tokens]) => tokensRef(db, uid).update({ tokens: FieldValue.arrayRemove(...tokens) })));
  return { sent, failed };
}

/** 發送推播給某位使用者的所有裝置，回傳成功送出的裝置數 */
export async function sendPushToUser(db, uid, message) {
  return (await sendPushBatch(db, [{ uid, ...message }])).sent;
}

export async function removePushTokens(db, uid) {
  await tokensRef(db, uid).delete();
}

/** 放進寄信佇列；真正寄出由 sendQueuedMail 負責 */
export async function queueMail(db, { to, uid, subject, text, html, kind }) {
  const ref = await db.collection('mail_queue').add({ to, uid, subject, text, html, kind, status: 'pending', createdAt: Date.now() });
  return ref.id;
}

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const button = (label) => `<p><a href="${SITE_URL}" style="display:inline-block;background:#bad32d;color:#fff;font-weight:bold;padding:10px 20px;border-radius:12px;text-decoration:none">${escapeHtml(label)}</a></p>`;

/** 一行一段的信件內容；{ button: '文字' } 會變成連到網站的按鈕 */
function renderMail(lines) {
  const text = lines.map((l) => (typeof l === 'string' ? l : `${l.button}：${SITE_URL}`)).join('\n');
  const html = `<div style="font-family:sans-serif;font-size:15px;line-height:1.8;color:#1a1a1a">${
    lines.map((l) => (typeof l === 'string' ? escapeHtml(l) : button(l.button))).join('<br>')
  }</div>`;
  return { text, html };
}

/**
 * 每天的提醒信（內容與推播相同）
 * @param {{ title: string, body: string, left: string[] }} reminder
 */
export function challengeReminderMail(name, reminder) {
  const next = reminder.left[0] ?? '';
  const label = next.includes('澆水') ? '💧 現在就去澆水' : next.includes('心田') ? '🌾 現在就去寫心田' : '🎯 現在就去完成小任務';
  return {
    subject: reminder.title,
    ...renderMail([
      `${name} 你好：`,
      '',
      reminder.body,
      '',
      { button: label },
      '',
      '不想收到這封信，可以在網站的「⚙️ 設定 → 寒假挑戰通知」關掉 Gmail。',
      '崇德心靈種子',
    ]),
  };
}

/** 加入寒假成長挑戰的歡迎信 */
export function challengeWelcomeMail(name) {
  const subject = '🌱 歡迎加入寒假成長挑戰！';
  const lines = [
    `${name} 你好：`,
    '',
    '你已經加入「寒假成長挑戰」，從今天開始和大家一起成長 🌱',
    '',
    '每天完成這三件事，就算完成一天：',
    '💧 澆水：領取一則仙佛慈語',
    '🌾 心田：寫下今天的心情與省思',
    '🎯 小任務：完成今天的每日小任務（在「心田」按鈕下方）',
    '',
    '連續完成的天數會顯示在排行榜的「寒假挑戰」，中斷了就從 1 重新開始。',
    '今天還沒完成也不會馬上歸零，隔天補上就能延續。',
    '',
    { button: '💧 現在就去澆水' },
    '',
    '崇德心靈種子',
  ];
  return { subject, ...renderMail(lines) };
}
