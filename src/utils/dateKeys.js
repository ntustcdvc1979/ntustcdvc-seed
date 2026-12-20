/** 以 YYYY-MM-DD 字串（本地日期）表示的日期運算；字串可以直接用 < > 比較先後 */

const pad = (n) => String(n).padStart(2, '0');

export const toDateKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const fromDateKey = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (key, n) => {
  const date = fromDateKey(key);
  date.setDate(date.getDate() + n);
  return toDateKey(date);
};

/** 往前或往後 n 個月的 1 號 */
export const firstOfMonth = (key, n = 0) => {
  const date = fromDateKey(key);
  return toDateKey(new Date(date.getFullYear(), date.getMonth() + n, 1));
};

/** 從 key 到 todayKey 隔了幾天 */
const daysBetween = (key, todayKey) => Math.round((fromDateKey(todayKey) - fromDateKey(key)) / 86_400_000);

/**
 * 以今天為結尾、每 7 天一段，回傳這一天所在的那一段。
 * 不用「日到六」，因為週日時整排都會是未來，最常補寫的昨天反而看不到。
 */
export const sevenDaysOf = (key, todayKey) => {
  const end = addDays(todayKey, -7 * Math.floor(daysBetween(key, todayKey) / 7));
  return Array.from({ length: 7 }, (_, i) => addDays(end, i - 6));
};

/** 這一天所在的一週（週日開始），共 7 天 */
const weekOf = (key) => {
  const sunday = addDays(key, -fromDateKey(key).getDay());
  return Array.from({ length: 7 }, (_, i) => addDays(sunday, i));
};

/** 這一天所在月份的每一週；不屬於這個月的格子是 null */
export const monthWeeks = (key) => {
  const month = key.slice(0, 7);
  const weeks = [];
  for (let day = firstOfMonth(key); day.startsWith(month); day = addDays(weekOf(day)[6], 1)) {
    weeks.push(weekOf(day).map((d) => (d.startsWith(month) ? d : null)));
  }
  return weeks;
};

/** 田裡看得到的日期範圍：七天或整個月（不含未來） */
export const visibleRange = (anchor, expanded, today) => {
  const days = expanded ? monthWeeks(anchor).flat().filter(Boolean) : sevenDaysOf(anchor, today);
  const last = days.at(-1);
  return { from: days[0], to: last > today ? today : last };
};

export const dayOfMonth = (key) => Number(key.slice(8));
export const formatMonth = (key) => `${Number(key.slice(0, 4))}年${Number(key.slice(5, 7))}月`;
export const formatDay = (key) => `${Number(key.slice(5, 7))}月${dayOfMonth(key)}日`;
export const weekdayChar = (key) => '日一二三四五六'[fromDateKey(key).getDay()];
export const formatWeekday = (key) => `週${weekdayChar(key)}`;

/** 今天、昨天、前天、N 天前 */
export const relativeDay = (key, todayKey) => {
  const days = daysBetween(key, todayKey);
  return ['今天', '昨天', '前天'][days] ?? `${days} 天前`;
};
