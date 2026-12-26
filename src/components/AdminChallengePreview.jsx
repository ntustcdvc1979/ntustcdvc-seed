import React, { useEffect, useState } from 'react';
import { theme } from '../styles/theme';
import { previewChallengeReminders } from '../services/growthChallenge';
import GrowthChallengeModal from './GrowthChallengeModal';
import ChallengeBoard from './ChallengeBoard';

const NOT_STARTED = { water: false, journal: false, task: false };

/**
 * 管理後台：預覽使用者看到的挑戰畫面（邀請視窗、還沒加入時的排行榜）和提醒內容。
 * 都是預覽，不會加入挑戰、也不會發送任何通知。
 */
export default function AdminChallengePreview() {
  const [open, setOpen] = useState(null); // invite | board
  const [showReminders, setShowReminders] = useState(false);

  const buttons = [
    { id: 'invite', icon: '🌱', label: '邀請視窗', onClick: () => setOpen('invite') },
    { id: 'board', icon: '🔥', label: '排行榜（未加入）', onClick: () => setOpen('board') },
    { id: 'reminders', icon: '🔔', label: showReminders ? '收起提醒內容' : '提醒內容', onClick: () => setShowReminders((v) => !v) },
  ];

  return (
    <div className="mb-4 p-3 rounded-2xl border-2 border-black bg-white">
      <p className="font-black text-sm" style={{ color: theme.dark }}>👀 預覽使用者看到的畫面</p>
      <p className="text-xs font-bold mb-2" style={{ color: theme.muted }}>只是預覽，不會真的加入挑戰或發送通知</p>
      <div className="flex flex-wrap gap-2">
        {buttons.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={b.onClick}
            className="cursor-pointer px-3 py-1.5 rounded-xl border-2 border-black font-black text-xs shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] active:translate-y-0.5 active:shadow-none transition-all"
            style={{ backgroundColor: theme.bg, color: theme.dark }}
          >
            <span aria-hidden="true">{b.icon}</span> {b.label}
          </button>
        ))}
      </div>

      {showReminders && <ReminderPreview />}

      {open === 'board' && (
        <div className="fixed inset-0 z-[140] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setOpen(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="排行榜預覽"
            className="w-full max-w-md max-h-[85dvh] overflow-y-auto bg-white rounded-[2rem] border-4 border-black p-5 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center mb-3">
              <p className="text-xs font-black" style={{ color: theme.muted }}>👀 還沒加入的人看到的「寒假挑戰」分頁</p>
              <button type="button" onClick={() => setOpen(null)} aria-label="關閉預覽" className="cursor-pointer text-xl font-black px-2" style={{ color: theme.dark }}>✕</button>
            </div>
            <ChallengeBoard currentUid={null} joined={false} wantsPush={false} myToday={NOT_STARTED} keyword="" onJoin={() => setOpen('invite')} />
          </div>
        </div>
      )}

      {open === 'invite' && (
        <GrowthChallengeModal preview onJoined={() => {}} onDismiss={() => setOpen(null)} onClose={() => setOpen(null)} />
      )}
    </div>
  );
}

/** 各種狀況下早上 / 晚上的推播文字，以及說明信、提醒信的樣子（由伺服器用同一段程式產生） */
function ReminderPreview() {
  const [data, setData] = useState(null);
  const [status, setStatus] = useState('loading'); // loading | ready | error

  useEffect(() => {
    let isMounted = true;
    previewChallengeReminders()
      .then((d) => { if (isMounted) { setData(d); setStatus('ready'); } })
      .catch((err) => { console.error('載入提醒預覽失敗:', err); if (isMounted) setStatus('error'); });
    return () => { isMounted = false; };
  }, []);

  if (status === 'loading') return <p className="mt-3 text-xs font-bold animate-pulse" style={{ color: theme.muted }}>產生預覽中…</p>;
  if (status === 'error') return <p role="alert" className="mt-3 text-xs font-bold text-red-700">預覽載入失敗，請收起後再試一次</p>;

  return (
    <div className="mt-3 space-y-3">
      {data.samples.map((s) => (
        <div key={s.label} className="rounded-xl border-2 border-gray-200 p-2.5">
          <p className="text-xs font-black mb-1.5" style={{ color: theme.muted }}>{s.label}</p>
          {[['☀️ 9:00', s.morning], ['🌙 21:00', s.evening]].map(([time, msg]) => (
            <div key={time} className="flex gap-2 items-start text-xs mb-1 last:mb-0">
              <span className="shrink-0 font-black w-14" style={{ color: theme.dark }}>{time}</span>
              {msg ? (
                <span className="min-w-0 flex-1 rounded-lg bg-gray-50 border border-gray-200 px-2 py-1">
                  <span className="block font-black" style={{ color: theme.dark }}>{msg.title}</span>
                  <span className="block font-bold" style={{ color: theme.muted }}>{msg.body}</span>
                </span>
              ) : (
                <span className="font-bold" style={{ color: theme.muted }}>（不提醒）</span>
              )}
            </div>
          ))}
        </div>
      ))}
      <p className="text-[11px] font-bold" style={{ color: theme.muted }}>今天三件都完成的人，早晚都不會收到提醒。</p>
      <MailPreview title="✉️ 提醒信（例：晚上、只差心田）" mail={data.reminderMail} />
      <MailPreview title="✉️ 加入時的說明信" mail={data.welcomeMail} />
    </div>
  );
}

function MailPreview({ title, mail }) {
  return (
    <div className="rounded-xl border-2 border-gray-200 overflow-hidden">
      <p className="text-xs font-black px-2.5 pt-2" style={{ color: theme.muted }}>{title}</p>
      <p className="text-sm font-black px-2.5 pb-1.5" style={{ color: theme.dark }}>主旨：{mail.subject}</p>
      {/* 信件 HTML 放在沙盒 iframe 裡，不能執行程式（內容由伺服器產生且已跳脫） */}
      <iframe title={title} sandbox="allow-same-origin" srcDoc={mail.html} className="w-full h-72 bg-white border-t-2 border-gray-200" />
    </div>
  );
}
