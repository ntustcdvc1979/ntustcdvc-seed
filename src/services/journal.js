/**
 * 心田：每天的修辦省思。
 *
 *   users/{uid}/journal/{YYYY-MM-DD}   每人每天一份，只有本人能讀寫（見 firestore.rules）
 *   reflection_prompts/{id}            引導省思的預設題目 { text, order }，由 src/utils/uploadPrompts.cjs 維護
 */
import {
  collection, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, startAfter, writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase-config';
import defaultPrompts from '../data/defaultReflectionPrompts.json';

export const REFLECTION_MAX_LENGTH = 2000;
// 自己畫的心情圖（base64）最大長度；Firestore 規則也有同樣的上限
export const DRAWING_MAX_LENGTH = 300_000;
export const JOURNAL_PAGE_SIZE = 10;

const journalCol = (uid) => collection(db, 'users', uid, 'journal');

// 同一次使用網頁期間，題目和今天的紀錄只讀一次
let promptsCache = null;
const entryCache = new Map(); // `${uid}/${dateKey}` → entry | null

/** 讀取預設題目；資料庫還沒有題目或讀取失敗時，用內建的預設題目 */
export async function fetchReflectionPrompts() {
  if (promptsCache) return promptsCache;
  try {
    const snap = await getDocs(collection(db, 'reflection_prompts'));
    const prompts = snap.docs
      .map((d) => d.data())
      .filter((p) => typeof p.text === 'string' && p.text.trim())
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map((p) => p.text.trim());
    promptsCache = prompts.length ? prompts : defaultPrompts;
    return promptsCache;
  } catch (err) {
    console.warn('讀取心田題目失敗，改用內建題目:', err);
    return defaultPrompts;
  }
}

/** @returns {Promise<object|null>} 那一天的紀錄；還沒寫過回傳 null */
export async function getJournalEntry(uid, dateKey) {
  const key = `${uid}/${dateKey}`;
  if (entryCache.has(key)) return entryCache.get(key);
  const snap = await getDoc(doc(journalCol(uid), dateKey));
  const entry = snap.exists() ? snap.data() : null;
  entryCache.set(key, entry);
  return entry;
}

/**
 * 儲存那一天的心田，同時在使用者資料記下「最後記錄的日期」，
 * 主畫面就能直接判斷今天寫過了沒，不必再多讀一次。
 */
export async function saveJournalEntry(uid, dateKey, { emotion, drawing, reflection, promptText }, isNew) {
  const entry = {
    date: dateKey,
    emotion: emotion || null,
    drawing: drawing || null,
    reflection: reflection || '',
    promptText: promptText || null,
  };

  const batch = writeBatch(db);
  batch.set(doc(journalCol(uid), dateKey), {
    ...entry,
    updatedAt: serverTimestamp(),
    ...(isNew ? { createdAt: serverTimestamp() } : {}),
  }, { merge: true });
  batch.update(doc(db, 'users', uid), { lastJournalDate: dateKey });
  await batch.commit();

  entryCache.set(`${uid}/${dateKey}`, entry);
  return entry;
}

/**
 * 由新到舊列出過去的心田，一次 JOURNAL_PAGE_SIZE 筆。
 * @param {object|null} cursor 上一頁回傳的 cursor
 */
export async function listJournalEntries(uid, cursor = null) {
  const snap = await getDocs(query(
    journalCol(uid),
    orderBy('date', 'desc'),
    ...(cursor ? [startAfter(cursor)] : []),
    limit(JOURNAL_PAGE_SIZE),
  ));
  return {
    entries: snap.docs.map((d) => d.data()),
    cursor: snap.docs.at(-1) ?? null,
    hasMore: snap.docs.length === JOURNAL_PAGE_SIZE,
  };
}
