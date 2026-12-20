import { callable } from './functions';

/**
 * 取得慈語（登入者拿到全部，未登入只有一般慈語）。
 *
 * 由 Cloud Function 從快取的慈語目錄回傳，幾乎不花 Firestore 讀取次數；
 * 以前直接讀 daily_quotes，每次打開網頁都要讀 500 多次。
 * @returns {Promise<Array<{ id: string, content: string, author: string, type: string }>>}
 */
export async function fetchQuotes() {
  const { data } = await callable('getQuotes')();
  return data.quotes || [];
}

/** 智慧語錄頁抽到一則時記一筆，給後台看；失敗也不影響抽籤，所以不等待、不報錯給訪客 */
export function recordWisdomDraw(quoteId) {
  callable('recordWisdomDraw')({ quoteId }).catch((err) => console.warn('記錄抽籤失敗:', err));
}

/**
 * 最近 7 天智慧語錄的抽籤紀錄（只有管理員能讀），由新到舊。
 * @returns {Promise<Array<{ date: string, draws: Array<{ at: number, quote?: { content: string, author: string } }> }>>}
 */
export async function fetchWisdomDraws() {
  const { data } = await callable('getWisdomDraws')();
  const quotes = new Map(data.quotes.map((q) => [q.id, q]));
  return data.days.map((day) => ({
    date: day.date,
    draws: day.draws.map(({ id, at }) => ({ at, quote: quotes.get(id) })),
  }));
}
