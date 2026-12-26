import { collection, doc, getDoc, getDocs, updateDoc } from 'firebase/firestore';
import { db } from '../firebase-config';
import { callable } from './functions';
import { addDays } from '../utils/dateKeys';

/**
 * 加入寒假成長挑戰。已經加入的人再呼叫，只會補存這台裝置的推播代碼。
 * @param {string|null} pushToken
 * @param {{ push: boolean, email: boolean }} [notify] 使用者選的通知設定
 * @returns {Promise<{ alreadyJoined: boolean, pushed: number, mailQueued: boolean }>}
 */
export async function joinGrowthChallenge(pushToken, notify) {
  const { data } = await callable('joinGrowthChallenge')({ ...(pushToken ? { pushToken } : {}), ...(notify ? { notify } : {}) });
  return data;
}

/**
 * 挑戰通知設定（users/{uid}.challengeNotify），沒設定過就是推播、Gmail 都要。
 * 與 functions/growthChallenge.js 的 notifyPrefs 相同。
 */
export const notifyPrefs = (userData) => ({
  push: userData?.challengeNotify?.push !== false,
  email: userData?.challengeNotify?.email !== false,
});

/** 改一項通知設定（'push' 或 'email'） */
export async function saveNotifyPref(uid, key, value) {
  await updateDoc(doc(db, 'users', uid), { [`challengeNotify.${key}`]: value });
}

/** 現在的連續天數：最後完成日是今天或昨天才算（與 functions/growthChallenge.js 的 currentStreak 相同） */
/** 從這天起，每日小任務也要完成才算一天（與 functions/growthChallenge.js 一致） */
export const TASK_RULE_SINCE = '2026-12-26';

/** 某天的進度算不算完成；lastCompleteDate 是那天也算（規則改成三件之前就完成的） */
export const isDayComplete = (key, day, lastCompleteDate) =>
  lastCompleteDate === key || Boolean(day?.done)
  || Boolean(day?.water && day?.journal && (day?.task || key < TASK_RULE_SINCE));

/** 自己的挑戰進度（growth_challenge/{uid}）；還沒有就回傳 null */
export async function fetchMyChallenge(uid) {
  const snap = await getDoc(doc(db, 'growth_challenge', uid));
  return snap.exists() ? snap.data() : null;
}

/**
 * 主畫面顯示的連續天數。今天的進度用主畫面的資料（比較新）：
 * 今天三件都做完、但 Cloud Function 還沒更新時，先自己往上加一天。
 */
export function displayStreak(progress, todayKey, todayDone) {
  const streak = currentStreak(progress, todayKey);
  if (!todayDone || progress?.lastCompleteDate === todayKey) return streak;
  return progress?.lastCompleteDate === addDays(todayKey, -1) ? (progress.streak ?? 0) + 1 : 1;
}

export function currentStreak(doc, todayKey) {
  if (!doc?.lastCompleteDate) return 0;
  return doc.lastCompleteDate === todayKey || doc.lastCompleteDate === addDays(todayKey, -1) ? (doc.streak ?? 0) : 0;
}

// 關掉排行榜再打開時，這段時間內沿用剛剛讀到的名單
const CACHE_MS = 5 * 60 * 1000;
let boardCache = { at: 0, list: null };

/**
 * 寒假挑戰排行榜：所有參加者，依現在的連續天數、最高紀錄排序。
 * @param {string} todayKey
 * @param {{ force?: boolean }} [options]
 */
export async function loadChallengeBoard(todayKey, { force = false } = {}) {
  if (force || !boardCache.list || Date.now() - boardCache.at >= CACHE_MS) {
    const snap = await getDocs(collection(db, 'growth_challenge'));
    boardCache = { at: Date.now(), list: snap.docs.map((d) => ({ uid: d.id, ...d.data() })) };
  }
  return boardCache.list
    .map((p) => ({ ...p, current: currentStreak(p, todayKey), today: p.days?.[todayKey] ?? {} }))
    .sort((a, b) => b.current - a.current || (b.best ?? 0) - (a.best ?? 0) || (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
}

/** 加入後讓排行榜下次重新讀取 */
export const invalidateChallengeBoard = () => { boardCache = { at: 0, list: null }; };

/** 管理後台：參加名單 */
export async function fetchGrowthChallengers() {
  const { data } = await callable('listGrowthChallengers')();
  return data;
}

/**
 * 管理後台：立刻發送一次提醒（推播＋Gmail，內容和 9 點的一樣）
 * @param {'morning'|'evening'} slot 早上或晚上的版本
 * @returns {Promise<{ slot: string, at: number, participants: number, reminded: number, devicesSent: number, devicesFailed: number, emailsQueued: number }>}
 */
export async function sendChallengeReminderNow(slot) {
  const { data } = await callable('sendChallengeReminderNow')({ slot });
  return data;
}

/** 管理後台：各種狀況下的提醒推播與信件內容（不會發送） */
export async function previewChallengeReminders() {
  const { data } = await callable('previewChallengeReminders')();
  return data;
}

/** 管理後台：把某人移出挑戰 */
export async function removeGrowthChallenger(uid) {
  await callable('removeGrowthChallenger')({ uid });
}
