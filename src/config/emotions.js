/**
 * 心田的心情貼圖。
 * id 會存進資料庫（Firestore 規則也會檢查），改名或新增時要同步修改 firestore.rules 的 JOURNAL_EMOTIONS。
 * 之後想換成自己設計的貼圖圖片，在這裡加上 image 欄位即可（例如 image: GratitudeImg）。
 */
export const EMOTIONS = [
  { id: 'gratitude', label: '感恩', emoji: '🙏', color: '#fff3c4' },
  { id: 'joy', label: '歡喜', emoji: '😄', color: '#ffe0cc' },
  { id: 'sorrow', label: '憂愁', emoji: '😔', color: '#d6e9ff' },
  { id: 'confused', label: '我也不懂自己的內心', emoji: '😕', color: '#e8e0ff' },
  { id: 'annoyed', label: '心煩', emoji: '😣', color: '#ffd9d9' },
  { id: 'calm', label: '平靜', emoji: '😌', color: '#e6f4c4' },
];

/** 「自己畫」的心情，圖存在紀錄的 drawing 欄位 */
export const CUSTOM_EMOTION = { id: 'custom', label: '自己畫', emoji: '✏️', color: '#ffffff' };

export const findEmotion = (id) => EMOTIONS.find((e) => e.id === id) || (id === CUSTOM_EMOTION.id ? CUSTOM_EMOTION : null);
