/**
 * 智慧語錄的抽籤紀錄（wisdom_draws/{YYYY-MM-DD}）。
 *
 * 每天一份文件 { draws: [{ id, at }] }，後台看 7 天只要讀 7 次。
 * 只記「哪一則、什麼時間」，不記錄任何可以辨識訪客的資訊。
 * 這個 collection 沒有開放給前端，只有 Cloud Function 能讀寫。
 */
import { FieldValue } from 'firebase-admin/firestore';

const COLLECTION = 'wisdom_draws';
const DAY_MS = 24 * 60 * 60 * 1000;

// 以台灣的日期分天；Cloud Function 的系統時間是 UTC
const taipeiDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' });
export const dayKey = (ms) => taipeiDate.format(ms);

/** 記錄一次抽籤；arrayUnion 直接附加，不需要先讀取，同時很多人抽也不會互相覆蓋 */
export const recordDraw = (db, quoteId, now = Date.now()) =>
  db.collection(COLLECTION).doc(dayKey(now)).set({ draws: FieldValue.arrayUnion({ id: quoteId, at: now }) }, { merge: true });

/**
 * 最近幾天（含今天）的抽籤紀錄，日期與時間都由新到舊。
 * @returns {Promise<Array<{ date: string, draws: Array<{ id: string, at: number }> }>>}
 */
export async function listRecentDraws(db, days = 7, now = Date.now()) {
  const refs = Array.from({ length: days }, (_, i) => db.collection(COLLECTION).doc(dayKey(now - i * DAY_MS)));
  const snaps = await db.getAll(...refs);
  return snaps.map((snap) => ({
    date: snap.id,
    draws: [...(snap.data()?.draws ?? [])].sort((a, b) => b.at - a.at),
  }));
}

/** 簡單的流量限制（每個執行個體各自計算），避免公開的記錄端點被大量灌資料 */
export function createRateLimiter(maxPerMinute) {
  let windowStart = 0;
  const counts = new Map();
  return (key, now = Date.now()) => {
    if (now - windowStart >= 60_000) {
      windowStart = now;
      counts.clear();
    }
    const count = (counts.get(key) ?? 0) + 1;
    counts.set(key, count);
    return count <= maxPerMinute;
  };
}
