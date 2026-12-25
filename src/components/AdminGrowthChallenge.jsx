import React, { useEffect, useState } from 'react';
import { theme } from '../styles/theme';
import { GROWTH_CHALLENGE_ROLLOUT } from '../config/growthChallenge';
import { fetchGrowthChallengers, removeGrowthChallenger, invalidateChallengeBoard, sendChallengeReminderNow } from '../services/growthChallenge';
import ConfirmDialog from './ConfirmDialog';

const formatDate = (ms) => new Date(ms).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

const MAIL_STATUS = {
  pending: { text: '說明信待寄出', color: '#a16207' },
  sent: { text: '說明信已寄出', color: '#15803d' },
  failed: { text: '說明信寄送失敗', color: '#b91c1c' },
};

/** 管理後台：寒假成長挑戰的參加名單 */
export default function AdminGrowthChallenge() {
  const [list, setList] = useState([]);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [attempt, setAttempt] = useState(0);
  const [removing, setRemoving] = useState(null); // 要移除的人
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [lastReminder, setLastReminder] = useState(null);
  const [confirmSend, setConfirmSend] = useState(false);

  useEffect(() => {
    let isMounted = true;
    fetchGrowthChallengers()
      .then((data) => {
        if (!isMounted) return;
        setList([...data.challengers].sort((a, b) => b.streak - a.streak || b.best - a.best || a.joinedAt - b.joinedAt));
        setLastReminder(data.lastReminder);
        setStatus('ready');
      })
      .catch((err) => {
        console.error('載入挑戰名單失敗:', err);
        if (isMounted) setStatus('error');
      });
    return () => { isMounted = false; };
  }, [attempt]);

  const reload = () => {
    setStatus('loading');
    setAttempt((n) => n + 1);
  };

  const confirmRemove = async () => {
    setBusy(true);
    setError(null);
    try {
      await removeGrowthChallenger(removing.uid);
      invalidateChallengeBoard();
      setList((prev) => prev.filter((p) => p.uid !== removing.uid));
      setRemoving(null);
    } catch (err) {
      console.error('移除參加者失敗:', err);
      setError('移除失敗，請再試一次');
    } finally {
      setBusy(false);
    }
  };

  const sendNow = async () => {
    setBusy(true);
    setError(null);
    try {
      setLastReminder(await sendChallengeReminderNow());
      setConfirmSend(false);
    } catch (err) {
      console.error('發送提醒失敗:', err);
      setError('發送提醒失敗，請再試一次');
    } finally {
      setBusy(false);
    }
  };

  const doneToday = list.filter((p) => p.today.water && p.today.journal).length;

  return (
    <section className="text-left">
      <div className="flex justify-between items-center gap-3">
        <h2 className="text-lg font-black" style={{ color: theme.dark }}>寒假成長挑戰</h2>
        <button
          type="button"
          onClick={reload}
          disabled={status === 'loading'}
          className="shrink-0 h-9 px-3 cursor-pointer rounded-full border-2 border-black bg-white font-black text-xs disabled:opacity-40 disabled:cursor-wait"
          style={{ color: theme.dark }}
        >
          {status === 'loading' ? '載入中…' : '重新整理'}
        </button>
      </div>
      <p className="text-xs font-bold mt-1 mb-4 leading-relaxed" style={{ color: theme.muted }}>
        {status === 'ready' && `共 ${list.length} 人加入，今天 ${doneToday} 人完成。`}
        每天澆水＋寫心田才算完成一天。
        {GROWTH_CHALLENGE_ROLLOUT === 'admin' && '目前只開放給管理員測試（src/config/growthChallenge.js）。'}
      </p>

      <ReminderCard lastReminder={lastReminder} onSendNow={() => setConfirmSend(true)} />

      {error && (
        <p role="alert" className="mb-4 text-sm font-bold text-red-700 bg-red-50 border-2 border-red-200 rounded-2xl px-4 py-2.5">{error}</p>
      )}

      {status === 'error' ? (
        <p role="alert" className="py-8 text-center text-sm font-bold text-red-700">名單載入失敗，請按「重新整理」再試一次</p>
      ) : status === 'ready' && list.length === 0 ? (
        <p className="py-8 text-center text-sm font-bold" style={{ color: theme.muted }}>還沒有人加入挑戰</p>
      ) : (
        <ul className="space-y-3">
          {list.map((p) => <ChallengerRow key={p.uid} player={p} onRemove={() => setRemoving(p)} />)}
        </ul>
      )}

      {confirmSend && (
        <ConfirmDialog
          title="立即發送提醒？"
          message="會推播給所有今天還沒完成、而且設定裡有開推播的參加者，內容和每天早上 9 點的提醒一樣。"
          confirmLabel="發送"
          busy={busy}
          onConfirm={sendNow}
          onCancel={() => setConfirmSend(false)}
        />
      )}

      {removing && (
        <ConfirmDialog
          title="移出挑戰？"
          message={`${removing.name} 的連續天數與通知設定會一起刪除；下次打開網頁時會再收到加入邀請。`}
          confirmLabel="移出"
          busy={busy}
          onConfirm={confirmRemove}
          onCancel={() => setRemoving(null)}
        />
      )}
    </section>
  );
}

/** 每日提醒：說明與最近一次發送結果 */
function ReminderCard({ lastReminder, onSendNow }) {
  return (
    <div className="mb-4 p-3 rounded-2xl border-2 border-black flex items-center gap-3" style={{ backgroundColor: theme.bg }}>
      <span className="text-2xl" aria-hidden="true">⏰</span>
      <div className="min-w-0 flex-1 text-xs font-bold leading-relaxed" style={{ color: theme.muted }}>
        <p className="font-black text-sm" style={{ color: theme.dark }}>每天早上 9:00 推播提醒</p>
        <p>只發給今天還沒完成、設定裡有開推播的人</p>
        {lastReminder ? (
          <p>
            上次 {formatDate(lastReminder.at)}{lastReminder.trigger === 'admin' ? '（手動）' : ''}：
            提醒 {lastReminder.reminded} 人，送達 {lastReminder.devicesSent} 台裝置
            {lastReminder.devicesFailed > 0 && `，${lastReminder.devicesFailed} 台失敗`}
          </p>
        ) : (
          <p>還沒發送過</p>
        )}
      </div>
      <button
        type="button"
        onClick={onSendNow}
        className="shrink-0 cursor-pointer px-3 py-1.5 rounded-xl border-2 border-black bg-white font-black text-xs shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] active:translate-y-0.5 active:shadow-none transition-all"
        style={{ color: theme.dark }}
      >
        立即發送
      </button>
    </div>
  );
}

function ChallengerRow({ player, onRemove }) {
  const mail = MAIL_STATUS[player.mailStatus];
  return (
    <li className="p-3 border-2 border-black rounded-2xl bg-white">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-black text-sm truncate" style={{ color: theme.dark }}>{player.name || '未知用戶'}</p>
          {player.email && <p className="text-xs font-bold text-gray-400 truncate">{player.email}</p>}
        </div>
        <div className="text-right shrink-0">
          <p className="font-black text-lg leading-none" style={{ color: player.streak > 0 ? theme.soil : '#c4c4c4' }}>🔥 {player.streak}</p>
          <p className="text-[11px] font-bold mt-1" style={{ color: theme.muted }}>最高 {player.best}・共 {player.completedDays} 天</p>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold" style={{ color: theme.muted }}>
        <span>
          今天 <span className={player.today.water ? '' : 'grayscale opacity-30'}>💧</span>
          <span className={player.today.journal ? '' : 'grayscale opacity-30'}>🌾</span>
        </span>
        <span>{formatDate(player.joinedAt)} 加入</span>
        <span>{player.devices > 0 ? `🔔 ${player.devices} 台裝置` : '🔕 沒開通知'}</span>
        {mail && <span style={{ color: mail.color }} title={player.mailError || undefined}>✉️ {mail.text}</span>}
        <button
          type="button"
          onClick={onRemove}
          className="ml-auto cursor-pointer px-2.5 py-1 rounded-lg border-2 border-gray-300 font-black text-gray-500 hover:border-red-400 hover:text-red-600"
        >
          移出
        </button>
      </div>
      {player.mailError && <p className="mt-1 text-[11px] font-bold text-red-700 break-all">{player.mailError}</p>}
    </li>
  );
}
