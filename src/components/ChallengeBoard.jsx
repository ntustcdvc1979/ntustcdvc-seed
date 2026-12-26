import React, { useEffect, useState } from 'react';
import { theme } from '../styles/theme';
import { getTodayKey } from '../utils/gameLogic';
import { loadChallengeBoard, joinGrowthChallenge, isDayComplete } from '../services/growthChallenge';
import { enablePush, pushPermission, PUSH_REASON_TEXT } from '../services/push';

const MEDALS = ['🥇', '🥈', '🥉'];

/**
 * 排行榜的「寒假挑戰」分頁：參加者各自的連續完成天數。
 * @param {string} currentUid
 * @param {boolean} joined 自己是否已加入
 * @param {boolean} wantsPush 設定裡有沒有開推播（關掉的人不再提醒開通知）
 * @param {{ water: boolean, journal: boolean, task: boolean }} myToday 自己今天的進度（主畫面的資料，比排行榜快取新）
 * @param {string} keyword 搜尋框的文字（小寫）
 * @param {() => void} onJoin 還沒加入時按「加入挑戰」
 */
export default function ChallengeBoard({ currentUid, joined, wantsPush, myToday, keyword, onJoin }) {
  const [players, setPlayers] = useState([]);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const today = getTodayKey();

  useEffect(() => {
    let isMounted = true;
    loadChallengeBoard(today)
      .then((list) => {
        if (!isMounted) return;
        setPlayers(list);
        setStatus('ready');
      })
      .catch((err) => {
        console.error('載入寒假挑戰排行榜失敗:', err);
        if (isMounted) setStatus('error');
      });
    return () => { isMounted = false; };
  }, [today]);

  const ranked = players.map((p) => (p.uid === currentUid
    ? { ...p, today: { ...p.today, water: p.today.water || myToday.water, journal: p.today.journal || myToday.journal, task: p.today.task || myToday.task } }
    : p));
  // 同分（連續天數、最高紀錄都一樣）的人名次相同
  const ranks = [];
  ranked.forEach((p, i) => { ranks[i] = i > 0 && sameScore(p, ranked[i - 1]) ? ranks[i - 1] : i; });
  const rankOf = new Map(ranked.map((p, i) => [p.uid, ranks[i]]));

  const visible = keyword ? ranked.filter((p) => (p.name || '').toLowerCase().includes(keyword)) : ranked;
  const me = ranked.find((p) => p.uid === currentUid);

  return (
    <div className="space-y-4">
      {joined ? (
        <>
          {me && <MyProgress player={me} today={today} />}
          {wantsPush && <NotificationSwitch />}
        </>
      ) : (
        <div className="p-4 border-2 border-black rounded-2xl text-center" style={{ backgroundColor: theme.bg }}>
          <p className="font-black mb-1" style={{ color: theme.dark }}>每天澆水 💧＋寫心田 🌾＋小任務 🎯</p>
          <p className="text-xs font-bold mb-3" style={{ color: theme.muted }}>三件都完成算一天，看看你能連續幾天！</p>
          <button
            type="button"
            onClick={onJoin}
            className="cursor-pointer px-6 py-2 rounded-xl border-2 border-black font-black text-white shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] active:translate-y-0.5 active:shadow-none transition-all"
            style={{ backgroundColor: theme.green }}
          >
            加入挑戰
          </button>
        </div>
      )}

      <div>
        <p className="text-sm font-black text-gray-400 uppercase mb-3 tracking-widest ml-1">連續完成天數</p>
        {status === 'loading' ? (
          <p className="text-center py-8 font-bold text-gray-400 animate-pulse">連線仙界中...</p>
        ) : status === 'error' ? (
          <p role="alert" className="text-center py-8 text-sm font-bold text-red-700">排行榜載入失敗，請關閉後再試一次</p>
        ) : visible.length === 0 ? (
          <p className="text-gray-400 text-center py-4 font-bold text-xs italic">{keyword ? '無相符結果' : '還沒有人加入挑戰'}</p>
        ) : (
          <ol className="space-y-3">
            {visible.map((p) => (
              <PlayerRow today={today} key={p.uid} player={p} rank={rankOf.get(p.uid)} isMe={p.uid === currentUid} />
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

const sameScore = (a, b) => a.current === b.current && (a.best ?? 0) === (b.best ?? 0);

function PlayerRow({ player, rank, isMe, today }) {
  const done = isDayComplete(today, player.today, player.lastCompleteDate);
  return (
    <li
      className="p-3 border-2 border-black rounded-2xl flex items-center gap-3 bg-white shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]"
      style={isMe ? { backgroundColor: theme.bg } : undefined}
    >
      <span className="w-7 text-center font-black shrink-0" style={{ color: theme.muted }}>
        {player.current > 0 && rank < 3 ? MEDALS[rank] : rank + 1}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-black text-sm truncate">{player.name || '未知用戶'} {isMe && '(你)'}</p>
        <p className="text-xs font-bold flex items-center gap-1 whitespace-nowrap" style={{ color: theme.muted }}>
          今天
          <TaskDot done={player.today.water} icon="💧" label="澆水" />
          <TaskDot done={player.today.journal} icon="🌾" label="心田" />
          <TaskDot done={player.today.task} icon="🎯" label="小任務" />
          {done && <span className="font-black" style={{ color: theme.green }}>完成</span>}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className="font-black text-lg leading-none whitespace-nowrap" style={{ color: player.current > 0 ? theme.soil : '#c4c4c4' }}>
          🔥 {player.current}<span className="text-xs ml-0.5">天</span>
        </p>
        {(player.best ?? 0) > 0 && (
          <p className="text-[11px] font-bold mt-1 whitespace-nowrap" style={{ color: theme.muted }}>最高 {player.best} 天</p>
        )}
      </div>
    </li>
  );
}

function TaskDot({ done, icon, label }) {
  return (
    <span className={done ? '' : 'grayscale opacity-30'} aria-label={`${label}${done ? '已完成' : '未完成'}`} title={label}>
      {icon}
    </span>
  );
}

/** 自己今天的進度 */
function MyProgress({ player, today }) {
  const { water, journal, task } = player.today;
  const left = isDayComplete(today, player.today, player.lastCompleteDate)
    ? []
    : [!water && '💧 澆水', !journal && '🌾 寫心田', !task && '🎯 小任務'].filter(Boolean);
  return (
    <div className="p-4 border-2 border-black rounded-2xl flex items-center gap-4" style={{ backgroundColor: theme.bg }}>
      <div className="text-center shrink-0">
        <p className="text-3xl font-black leading-none" style={{ color: theme.soil }}>🔥{player.current}</p>
        <p className="text-xs font-black mt-1" style={{ color: theme.muted }}>連續天數</p>
      </div>
      <p className="text-sm font-bold leading-relaxed" style={{ color: theme.dark }}>
        {left.length === 0
          ? '今天的挑戰完成了，明天繼續加油！'
          : `今天還差 ${left.join('、')}，${player.current > 0 ? '完成就能延續連續天數' : '完成就是第 1 天'}`}
      </p>
    </div>
  );
}

/** 已加入但這台裝置還沒開通知時，可以在這裡開啟 */
function NotificationSwitch() {
  const [permission, setPermission] = useState(pushPermission);
  const [state, setState] = useState({ busy: false, message: null });

  if (permission === 'granted' && !state.message) return null;

  const turnOn = async () => {
    setState({ busy: true, message: null });
    const push = await enablePush();
    setPermission(pushPermission());
    if (!push.token) {
      setState({ busy: false, message: PUSH_REASON_TEXT[push.reason] ?? PUSH_REASON_TEXT.error });
      return;
    }
    try {
      await joinGrowthChallenge(push.token);
      setState({ busy: false, message: '這台裝置已開啟通知 🔔' });
    } catch (err) {
      console.error('儲存推播代碼失敗:', err);
      setState({ busy: false, message: PUSH_REASON_TEXT.error });
    }
  };

  return (
    <div className="flex items-center gap-3 px-3 py-2.5 border-2 border-dashed border-gray-300 rounded-2xl">
      <p className="flex-1 text-xs font-bold leading-relaxed" style={{ color: theme.muted }}>
        {state.message ?? '開啟通知，提醒你每天完成挑戰'}
      </p>
      {permission !== 'granted' && (
        <button
          type="button"
          onClick={turnOn}
          disabled={state.busy}
          className="shrink-0 cursor-pointer px-3 py-1.5 rounded-xl border-2 border-black bg-white font-black text-xs disabled:opacity-50 disabled:cursor-wait"
          style={{ color: theme.dark }}
        >
          {state.busy ? '開啟中…' : '🔔 開啟通知'}
        </button>
      )}
    </div>
  );
}
