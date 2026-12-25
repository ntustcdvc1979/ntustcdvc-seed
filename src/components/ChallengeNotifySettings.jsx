import React, { useState } from 'react';
import { theme } from '../styles/theme';
import Switch from './Switch';
import { joinGrowthChallenge, notifyPrefs, saveNotifyPref } from '../services/growthChallenge';
import { enablePush, PUSH_REASON_TEXT } from '../services/push';

/**
 * 設定裡的「寒假挑戰通知」：推播與 Gmail 分開開關。
 * 打開推播時，順便替這台裝置開啟通知（需要瀏覽器允許）。
 */
export default function ChallengeNotifySettings({ uid, userData, setUserData }) {
  const prefs = notifyPrefs(userData);
  const [busy, setBusy] = useState(null); // 'push' | 'email' | null
  const [message, setMessage] = useState(null);

  const update = async (key, value) => {
    setBusy(key);
    setMessage(null);
    try {
      if (key === 'push' && value) {
        // 開推播時這台裝置也要能收到；不能收（例如 iPhone 沒加入主畫面）還是會存下設定，其他裝置照常收到
        const push = await enablePush();
        if (push.token) await joinGrowthChallenge(push.token);
        else setMessage(PUSH_REASON_TEXT[push.reason] ?? PUSH_REASON_TEXT.error);
      }
      await saveNotifyPref(uid, key, value);
      setUserData((prev) => ({ ...prev, challengeNotify: { ...notifyPrefs(prev), [key]: value } }));
    } catch (err) {
      console.error('儲存通知設定失敗:', err);
      setMessage('儲存失敗，請確認網路連線後再試一次');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <label className="text-sm font-black text-gray-500">寒假挑戰通知</label>
      <div className="border-4 border-black rounded-xl divide-y-2 divide-gray-100">
        <Row
          icon="🔔"
          title="推播通知"
          note="傳到允許通知的手機或電腦"
          checked={prefs.push}
          busy={busy === 'push'}
          onChange={(v) => update('push', v)}
        />
        <Row
          icon="✉️"
          title="Gmail"
          note={userData?.email && userData.email.includes('@') ? userData.email : '寄到登入的 Google 帳戶'}
          checked={prefs.email}
          busy={busy === 'email'}
          onChange={(v) => update('email', v)}
        />
      </div>
      {message && <p role="status" className="text-xs font-bold leading-relaxed" style={{ color: theme.muted }}>{message}</p>}
    </div>
  );
}

function Row({ icon, title, note, checked, busy, onChange }) {
  return (
    <div className="flex items-center gap-3 px-3 py-2.5">
      <span className="text-xl" aria-hidden="true">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="font-black text-sm" style={{ color: theme.dark }}>{title}</p>
        <p className="text-xs font-bold truncate" style={{ color: theme.muted }}>{busy ? '儲存中…' : note}</p>
      </div>
      <Switch checked={checked} onChange={onChange} disabled={busy} label={title} />
    </div>
  );
}
