/**
 * 每日小任務：存在 users/{uid}.dailyTask = { date: 'YYYY-MM-DD', id, done, doneAt? }。
 * 每天第一次打開時隨機抽一項，同一天不變；按「換一個」才會重抽（已完成的不能換）。
 * 完成後由 Cloud Function（onUserWrittenForChallenge）記進寒假成長挑戰。
 */
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase-config';
import { DAILY_TASKS } from '../config/dailyTasks';

export const findDailyTask = (id) => DAILY_TASKS.find((t) => t.id === id) ?? null;

/** 這位使用者抽得到的任務（taoqinOnly 的只給道親） */
export const availableDailyTasks = (isTaoQin) => DAILY_TASKS.filter((t) => isTaoQin || !t.taoqinOnly);

/** 隨機抽一項，避開 excludeIds（例如昨天的、現在的） */
export function pickDailyTask(excludeIds = [], isTaoQin = false) {
  const all = availableDailyTasks(isTaoQin);
  const pool = all.filter((t) => !excludeIds.includes(t.id));
  const list = pool.length > 0 ? pool : all;
  return list[Math.floor(Math.random() * list.length)];
}

/** 今天的小任務紀錄；還沒抽、是別天的、任務已經下架、或這個人抽不到這項（例如不再是道親）都回傳 null */
export function todayDailyTask(userData, todayKey) {
  const record = userData?.dailyTask;
  const task = record?.date === todayKey ? findDailyTask(record.id) : null;
  if (!task) return null;
  // 已經完成的照樣算，避免完成紀錄消失
  return record.done || !task.taoqinOnly || userData.isTaoQin === true ? record : null;
}

export const isDailyTaskDone = (userData, todayKey) => todayDailyTask(userData, todayKey)?.done === true;

/** 這位使用者看得到的慈語（非道親只看一般慈語，和澆水抽慈語的規則一樣） */
export const dailyTaskQuotes = (task, isTaoQin) => task.quotes.filter((q) => isTaoQin || q.type === 'non_Taoqin');

export async function saveDailyTask(uid, record) {
  await updateDoc(doc(db, 'users', uid), { dailyTask: record });
}
