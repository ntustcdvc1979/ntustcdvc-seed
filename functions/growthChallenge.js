/**
 * 寒假成長挑戰：每天「澆水」（領取慈語）＋「寫心田」＋「完成每日小任務」，三件都完成才算一天，累積連續完成天數。
 * （TASK_RULE_SINCE 之前的日子只要澆水＋寫心田兩件）
 *
 * growth_challenge/{uid}
 *   name              暱稱（跟著 users/{uid}.name 更新）
 *   joinedAt          加入時間（ms）
 *   days              { 'YYYY-MM-DD': { water: true, journal: true, task: true, done: true } }（done = 那天完成了）
 *   streak            到 lastCompleteDate 為止的連續天數
 *   best              最高連續天數
 *   lastCompleteDate  最後一個完成的日期
 *
 * 只有 Cloud Function 能寫（進度由 users/{uid} 的 lastCheckIn、lastJournalDate 變動觸發），
 * 前端改不了自己的天數；登入者可以讀，給排行榜用。
 */
import { dayKey } from './wisdomDraws.js';

export const COLLECTION = 'growth_challenge';

/**
 * 開放範圍，與 src/config/growthChallenge.js 相同：
 *   'admin' — 只有管理員看得到、能加入（測試中）
 *   'all'   — 所有登入的使用者
 */
export const ROLLOUT = 'all';

const DAY_MS = 24 * 60 * 60 * 1000;

/** 'YYYY-MM-DD' 的前一天（用 UTC 計算，避開時區與日光節約） */
export function prevDayKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) - DAY_MS).toISOString().slice(0, 10);
}

/** 今天（台灣時間）的日期，以及前端可能送來的日期是否算數 */
export const todayKey = (now = Date.now()) => dayKey(now);

/**
 * 前端用裝置時間寫日期，跨午夜時可能和伺服器差一天；
 * 只接受台灣時間的今天或昨天，避免改裝置時間補登很久以前的日子。
 */
export function isCountableDay(key, now = Date.now()) {
  return typeof key === 'string' && (key === dayKey(now) || key === dayKey(now - DAY_MS));
}

/** 從這天起，每日小任務也要完成才算一天（之前的日子只看澆水＋心田） */
export const TASK_RULE_SINCE = '2026-12-26';

/** 某天的進度算不算完成 */
export const isDayComplete = (key, day) =>
  Boolean(day?.done) || Boolean(day?.water && day?.journal && (day?.task || key < TASK_RULE_SINCE));

/**
 * 記下某天完成了一件事，回傳要寫回的欄位（沒有變化時回傳 null）。
 * @param {object} doc 目前的 growth_challenge 文件內容
 * @param {string} key 日期
 * @param {'water'|'journal'|'task'} task
 */
export function markTask(doc, key, task) {
  const day = { ...(doc.days?.[key] ?? {}) };
  if (day[task]) return null;
  day[task] = true;
  const completed = isDayComplete(key, day);
  if (completed) day.done = true;

  const update = { [`days.${key}`]: day };
  // 只會往後推進；補到比最後完成日還早的日子不影響連續天數
  if (completed && (!doc.lastCompleteDate || key > doc.lastCompleteDate)) {
    const streak = doc.lastCompleteDate === prevDayKey(key) ? (doc.streak ?? 0) + 1 : 1;
    update.streak = streak;
    update.best = Math.max(doc.best ?? 0, streak);
    update.lastCompleteDate = key;
  }
  return update;
}

/** 現在的連續天數：最後完成日是今天或昨天才算還在連續中（今天還沒完成不會馬上歸零） */
export function currentStreak(doc, now = Date.now()) {
  if (!doc?.lastCompleteDate) return 0;
  const today = dayKey(now);
  return doc.lastCompleteDate === today || doc.lastCompleteDate === prevDayKey(today) ? (doc.streak ?? 0) : 0;
}

const taipeiHour = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Taipei', hour: 'numeric', hourCycle: 'h23' });

/** 早上 9 點那次是 'morning'，晚上 9 點那次是 'evening'（以台灣時間下午 3 點為界） */
export const reminderSlot = (now = Date.now()) => (Number(taipeiHour.format(now)) < 15 ? 'morning' : 'evening');

/**
 * 提醒內容；今天都已經完成的人不提醒（回傳 null）。
 * 早上提醒今天的挑戰，晚上只提醒還沒做的那一件。
 * @param {'morning'|'evening'} slot
 * @returns {{ title: string, body: string, left: string[] } | null}
 */
export function reminderFor(doc, now = Date.now(), slot = reminderSlot(now)) {
  const today = doc.days?.[dayKey(now)] ?? {};
  const key = dayKey(now);
  // lastCompleteDate 是今天：已經算過完成（例如規則改成三件之前就完成了）
  if (doc.lastCompleteDate === key || isDayComplete(key, today)) return null;
  const left = [!today.water && '💧 澆水', !today.journal && '🌾 寫心田', !today.task && '🎯 小任務'].filter(Boolean);

  const streak = currentStreak(doc, now);
  const restarting = streak === 0 && (doc.best ?? 0) > 0;
  const todo = `今天還差 ${left.join('、')}`;

  if (slot === 'evening') {
    if (streak > 0) {
      const title = left.length === 1 ? `🌙 還差一步，今天完成就連續 ${streak + 1} 天` : `🌙 今天完成就連續 ${streak + 1} 天`;
      return { title, body: `${todo}，睡前完成就不會中斷喔！`, left };
    }
    if (restarting) return { title: '🌙 今晚重新出發', body: `${todo}，完成就是新的第 1 天！最高紀錄是 ${doc.best} 天`, left };
    return { title: '🌙 今天的挑戰還沒完成', body: `${todo}，睡前完成就是第 1 天！`, left };
  }

  if (streak > 0) return { title: `🔥 早安！今天完成就連續 ${streak + 1} 天`, body: `${todo}，一起保持下去！`, left };
  if (restarting) return { title: '🌱 早安！今天重新出發', body: `${todo}，最高紀錄是 ${doc.best} 天，再挑戰一次吧！`, left };
  return { title: '🌱 早安！寒假成長挑戰開始囉', body: `${todo}，完成就是第 1 天！`, left };
}

/**
 * 使用者自己選的挑戰通知設定（users/{uid}.challengeNotify），沒設定過就是兩個都要。
 * 推播與 Gmail 分開設定；之後加的提醒也要先看這裡。
 * @returns {{ push: boolean, email: boolean }}
 */
export const notifyPrefs = (user) => ({
  push: user?.challengeNotify?.push !== false,
  email: user?.challengeNotify?.email !== false,
});

/** 前端傳來的通知設定：只接受 true / false，其他值當作沒傳 */
export function parseNotifyPrefs(input) {
  if (input == null || typeof input !== 'object') return null;
  const prefs = {};
  for (const key of ['push', 'email']) if (typeof input[key] === 'boolean') prefs[key] = input[key];
  return Object.keys(prefs).length ? prefs : null;
}

/** 把 markTask 的結果套用到記憶體中的文件（'days.日期' 這種欄位路徑也一併處理） */
export function applyUpdate(doc, update) {
  const next = { ...doc, days: { ...(doc.days ?? {}) } };
  for (const [field, value] of Object.entries(update)) {
    if (field.startsWith('days.')) next.days[field.slice(5)] = value;
    else next[field] = value;
  }
  return next;
}

/** 使用者資料裡「這天的小任務已完成」 */
export const dailyTaskDoneOn = (user, key) =>
  typeof key === 'string' && user?.dailyTask?.date === key && user.dailyTask.done === true;

/** 加入挑戰時的初始進度：今天已經澆水 / 寫過心田 / 完成小任務的話直接算進去 */
export function initialProgress(user, now = Date.now()) {
  const today = dayKey(now);
  let doc = { days: {}, streak: 0, best: 0, lastCompleteDate: null };
  for (const [task, done] of [
    ['water', user?.lastCheckIn === today],
    ['journal', user?.lastJournalDate === today],
    ['task', dailyTaskDoneOn(user, today)],
  ]) {
    const update = done && markTask(doc, today, task);
    if (update) doc = applyUpdate(doc, update);
  }
  return doc;
}
