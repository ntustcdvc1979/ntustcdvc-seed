import React, { useState } from 'react';
import { theme } from '../styles/theme';
import { enablePush, PUSH_REASON_TEXT } from '../services/push';
import { joinGrowthChallenge, invalidateChallengeBoard } from '../services/growthChallenge';
import Switch from './Switch';

const TASKS = [
  { icon: '💧', title: '每天澆水', text: '領取一則仙佛慈語' },
  { icon: '🌾', title: '每天寫心田', text: '記下今天的心情與省思' },
  { icon: '🎯', title: '完成每日小任務', text: '每天一件實踐的小事' },
];

/**
 * 寒假成長挑戰的邀請視窗。
 * 按「加入挑戰」才算加入，之後就不會再跳出；按「下次再說」只會在這次使用期間不再出現。
 * @param {(prefs: { push: boolean, email: boolean }) => void} onJoined 加入成功（主畫面記下來，之後不再邀請）
 * @param {() => void} onDismiss 下次再說
 * @param {() => void} onClose 加入後關閉
 * @param {boolean} preview 管理後台預覽：不問通知權限、不真的加入，只模擬加入後的畫面
 */
export default function GrowthChallengeModal({ onJoined, onDismiss, onClose, preview = false }) {
  const [status, setStatus] = useState('invite'); // invite | joining | joined | error
  const [result, setResult] = useState(null);
  // 推播、Gmail 各自決定要不要；之後也能在「設定」裡改
  const [notify, setNotify] = useState({ push: true, email: true });

  const join = async () => {
    if (preview) {
      setResult({ pushed: notify.push ? 1 : 0, mailQueued: notify.email, pushReason: notify.push ? null : 'off' });
      setStatus('joined');
      return;
    }
    setStatus('joining');
    // 先問通知權限（iPhone 只允許在按下按鈕的當下詢問），問不到也照樣加入
    const push = notify.push ? await enablePush() : { token: null, reason: 'off' };
    try {
      const data = await joinGrowthChallenge(push.token, notify);
      invalidateChallengeBoard();
      setResult({ ...data, pushReason: push.reason });
      setStatus('joined');
      onJoined(notify);
    } catch (err) {
      console.error('加入挑戰失敗:', err);
      setStatus('error');
    }
  };

  const joined = status === 'joined';

  return (
    <div className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="growth-challenge-title"
        className="w-full max-w-[360px] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-[2.5rem] border-4 border-black p-7 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] animate-in zoom-in-95 duration-300 text-center"
        style={{ backgroundColor: theme.bg }}
      >
        {preview && (
          <p className="-mt-2 mb-3 text-[11px] font-black rounded-full border-2 border-dashed border-gray-400 py-1" style={{ color: theme.muted }}>
            👀 預覽模式・不會真的加入或發送通知
          </p>
        )}
        <div className="text-5xl mb-2" aria-hidden="true">{joined ? '🎉' : '🌱'}</div>
        <p className="text-xs font-black tracking-[0.3em] mb-1" style={{ color: theme.muted }}>WINTER CHALLENGE</p>
        <h2 id="growth-challenge-title" className="text-2xl font-black mb-4" style={{ color: theme.dark }}>
          {joined ? '已加入挑戰！' : '寒假成長挑戰'}
        </h2>

        {!joined ? (
          <>
            <ul className="space-y-2.5 mb-4 text-left">
              {TASKS.map((t) => (
                <li key={t.title} className="flex items-center gap-3 bg-white border-2 border-black rounded-2xl px-4 py-3">
                  <span className="text-2xl" aria-hidden="true">{t.icon}</span>
                  <span>
                    <span className="block font-black" style={{ color: theme.dark }}>{t.title}</span>
                    <span className="block text-xs font-bold" style={{ color: theme.muted }}>{t.text}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-sm font-bold leading-relaxed mb-1" style={{ color: theme.dark }}>
              三件都完成就算一天，累積 <span className="font-black" style={{ color: theme.soil }}>🔥 連續天數</span>，
              在排行榜和大家一起成長！
            </p>
            <div className="mb-5 text-left">
              <p className="text-xs font-black mb-1.5" style={{ color: theme.muted }}>加入後要通知我（之後可以在 ⚙️ 設定裡改）</p>
              <div className="bg-white border-2 border-black rounded-2xl divide-y-2 divide-gray-100">
                {[{ key: 'push', icon: '🔔', label: '推播通知' }, { key: 'email', icon: '✉️', label: 'Gmail' }].map((o) => (
                  <div key={o.key} className="flex items-center gap-2.5 px-3.5 py-2">
                    <span aria-hidden="true">{o.icon}</span>
                    <span className="flex-1 text-sm font-black" style={{ color: theme.dark }}>{o.label}</span>
                    <Switch
                      checked={notify[o.key]}
                      onChange={(v) => setNotify((prev) => ({ ...prev, [o.key]: v }))}
                      disabled={status === 'joining'}
                      label={o.label}
                    />
                  </div>
                ))}
              </div>
            </div>

            {status === 'error' && (
              <p role="alert" className="mb-4 text-sm font-bold text-red-700 bg-red-50 border-2 border-red-200 rounded-2xl px-4 py-2.5">
                加入失敗，請確認網路連線後再試一次
              </p>
            )}

            <div className="grid grid-cols-[1fr_1.4fr] gap-3">
              <button
                type="button"
                onClick={onDismiss}
                disabled={status === 'joining'}
                className="cursor-pointer py-3 rounded-2xl border-2 border-black font-black bg-white shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] active:translate-y-0.5 active:shadow-none transition-all disabled:opacity-50"
                style={{ color: theme.dark }}
              >
                下次再說
              </button>
              <button
                type="button"
                onClick={join}
                disabled={status === 'joining'}
                className="cursor-pointer py-3 rounded-2xl border-2 border-black font-black text-white shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] active:translate-y-0.5 active:shadow-none transition-all disabled:opacity-60 disabled:cursor-wait"
                style={{ backgroundColor: theme.green }}
              >
                {status === 'joining' ? '加入中…' : '加入挑戰'}
              </button>
            </div>
          </>
        ) : (
          <>
            <ul className="space-y-2 mb-6 text-left text-sm font-bold" style={{ color: theme.dark }}>
              <ResultRow ok={result.pushed > 0} icon="🔔">
                {result.pushed > 0
                  ? '已傳送通知到這台裝置'
                  : !notify.push ? '不接收推播通知（可以在 ⚙️ 設定裡打開）'
                    : PUSH_REASON_TEXT[result.pushReason] ?? PUSH_REASON_TEXT.error}
              </ResultRow>
              <ResultRow ok={result.mailQueued} icon="✉️">
                {result.mailQueued ? '說明信正在寄到你的 Gmail'
                  : !notify.email ? '不接收 Gmail（可以在 ⚙️ 設定裡打開）' : '這次沒有寄出說明信'}
              </ResultRow>
              <ResultRow ok icon="🔥">
                每天澆水＋寫心田＋小任務，連續天數會顯示在「排行榜 → 寒假挑戰」
              </ResultRow>
            </ul>
            <button
              type="button"
              onClick={onClose}
              className="w-full cursor-pointer py-3 rounded-2xl border-2 border-black font-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] active:translate-y-0.5 active:shadow-none transition-all"
              style={{ backgroundColor: theme.yellow, color: theme.dark }}
            >
              開始今天的挑戰
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function ResultRow({ ok, icon, children }) {
  return (
    <li className={`flex gap-2.5 rounded-2xl border-2 px-3.5 py-2.5 ${ok ? 'border-black bg-white' : 'border-dashed border-gray-300 bg-white/60'}`}>
      <span aria-hidden="true">{icon}</span>
      <span className="leading-relaxed">{children}</span>
    </li>
  );
}
