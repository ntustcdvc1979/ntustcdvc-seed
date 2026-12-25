import { getApp } from 'firebase/app';

/**
 * 開啟這台裝置的推播通知，回傳 Firebase Cloud Messaging 的推播代碼。
 *
 * 一定要在使用者按按鈕的當下呼叫：iPhone 只允許「使用者點擊」時跳出通知權限的詢問，
 * 所以第一步就先問權限，其他準備工作（下載 SDK、註冊 service worker）放在後面。
 *
 * @returns {Promise<{ token: string|null, reason: null|'unsupported'|'ios-home-screen'|'denied'|'dismissed'|'error' }>}
 */
export async function enablePush() {
  if (!('Notification' in window) || !('serviceWorker' in navigator)) {
    return { token: null, reason: isIos() ? 'ios-home-screen' : 'unsupported' };
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    try {
      permission = await Notification.requestPermission();
    } catch {
      return { token: null, reason: 'error' };
    }
  }
  if (permission !== 'granted') return { token: null, reason: permission === 'denied' ? 'denied' : 'dismissed' };

  try {
    const { isSupported, getMessaging, getToken } = await import('firebase/messaging');
    if (!(await isSupported())) return { token: null, reason: 'unsupported' };
    const base = import.meta.env.BASE_URL;
    const registration = await navigator.serviceWorker.register(`${base}push-sw.js`, { scope: base });
    await navigator.serviceWorker.ready;
    const token = await getToken(getMessaging(getApp()), { serviceWorkerRegistration: registration });
    return token ? { token, reason: null } : { token: null, reason: 'error' };
  } catch (err) {
    console.error('開啟推播失敗:', err);
    return { token: null, reason: 'error' };
  }
}

/** 這台裝置目前能不能收到通知（不會跳出任何詢問） */
export const pushPermission = () => ('Notification' in window ? Notification.permission : 'unsupported');

const isIos = () => /iPhone|iPad|iPod/i.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** 給使用者看的說明 */
export const PUSH_REASON_TEXT = {
  unsupported: '這個瀏覽器不支援通知，可以改用 Chrome 開啟網站。',
  'ios-home-screen': 'iPhone 要先用 Safari 打開網站，按「分享 → 加入主畫面」，再從主畫面的圖示開啟，才能收到通知。',
  denied: '通知被封鎖了，可以到瀏覽器的網站設定裡改成「允許」。',
  dismissed: '還沒有允許通知，之後可以在排行榜的「寒假挑戰」開啟。',
  error: '通知暫時開不起來，之後可以在排行榜的「寒假挑戰」再試一次。',
};
