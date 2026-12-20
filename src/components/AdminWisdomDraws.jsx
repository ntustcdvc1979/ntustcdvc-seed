import React, { useEffect, useState } from 'react';
import { theme } from '../styles/theme';
import { getTodayKey } from '../utils/gameLogic';
import { formatDay, formatWeekday, relativeDay } from '../utils/dateKeys';
import { fetchWisdomDraws } from '../services/quotes';
import { renderContent } from './utils';

// 一天先顯示幾筆，活動當天可能有幾百筆
const ROWS_PER_DAY = 20;

const formatTime = (ms) => new Date(ms).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false });

/** 最近 7 天，任何人在智慧語錄頁抽到的語錄 */
export default function AdminWisdomDraws() {
  const [days, setDays] = useState([]);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isMounted = true;
    fetchWisdomDraws()
      .then((list) => {
        if (!isMounted) return;
        setDays(list);
        setStatus('ready');
      })
      .catch((err) => {
        console.error('載入抽籤紀錄失敗:', err);
        if (isMounted) setStatus('error');
      });
    return () => { isMounted = false; };
  }, [attempt]);

  const reload = () => {
    setStatus('loading');
    setAttempt((n) => n + 1);
  };

  const total = days.reduce((sum, day) => sum + day.draws.length, 0);

  return (
    <section className="text-left">
      <div className="flex justify-between items-center gap-3">
        <h2 className="text-lg font-black" style={{ color: theme.dark }}>最近 7 天抽到的語錄</h2>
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
      <p className="text-xs font-bold mt-1 mb-4" style={{ color: theme.muted }}>
        {total > 0 && `共 ${total} 次。`}只記錄語錄和時間，不會知道是誰抽的。
      </p>

      {status === 'error' ? (
        <p role="alert" className="py-8 text-center text-sm font-bold text-red-700">抽籤紀錄載入失敗，請按「重新整理」再試一次</p>
      ) : status === 'ready' && total === 0 ? (
        <p className="py-8 text-center text-sm font-bold" style={{ color: theme.muted }}>最近 7 天還沒有人抽語錄</p>
      ) : (
        <div className="space-y-6">
          {days.filter((day) => day.draws.length > 0).map((day) => <DayDraws key={day.date} day={day} />)}
        </div>
      )}
    </section>
  );
}

function DayDraws({ day }) {
  const [showAll, setShowAll] = useState(false);
  const rows = showAll ? day.draws : day.draws.slice(0, ROWS_PER_DAY);

  return (
    <div>
      <h3 className="flex items-baseline gap-2 mb-2 font-black" style={{ color: theme.dark }}>
        {formatDay(day.date)}
        <span className="text-xs font-bold" style={{ color: theme.muted }}>
          {formatWeekday(day.date)}・{relativeDay(day.date, getTodayKey())}・{day.draws.length} 次
        </span>
      </h3>
      <ul className="rounded-2xl border-2 border-black divide-y-2 divide-[#eee5d3] overflow-hidden">
        {rows.map((draw, i) => (
          <li key={`${draw.at}-${i}`} className="flex gap-3 px-4 py-3">
            <time className="shrink-0 text-xs font-bold tabular-nums leading-6" style={{ color: theme.muted }}>{formatTime(draw.at)}</time>
            {draw.quote ? (
              <div className="min-w-0">
                <p className="text-sm font-bold leading-6 break-words" style={{ color: theme.dark }}>{renderContent(draw.quote.content)}</p>
                <p className="text-xs font-bold mt-0.5" style={{ color: theme.muted }}>{draw.quote.author}</p>
              </div>
            ) : (
              <p className="text-sm font-bold leading-6" style={{ color: theme.muted }}>（這則語錄已從資料庫刪除）</p>
            )}
          </li>
        ))}
      </ul>
      {day.draws.length > rows.length && (
        <button type="button" onClick={() => setShowAll(true)} className="mt-2 w-full h-11 cursor-pointer rounded-2xl border-2 border-black bg-white font-black text-sm" style={{ color: theme.dark }}>
          顯示這天全部 {day.draws.length} 次
        </button>
      )}
    </div>
  );
}
