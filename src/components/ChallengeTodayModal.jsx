import React from 'react';
import { theme } from '../styles/theme';

/**
 * 寒假成長挑戰：連續天數，以及今天的三件事（澆水、心田、小任務）做到了沒。
 * @param {number} streak 目前連續天數
 * @param {number} best 最高紀錄
 * @param {{ water: boolean, journal: boolean, task: boolean }} today
 * @param {{ water: () => void, journal: () => void, task: () => void }} onGo 還沒做的項目按「去做」
 * @param {boolean} completed 今天已經算完成（三件都做到，或規則改成三件前就完成了）
 * @param {() => void} onOpenBoard 看排行榜
 */
export default function ChallengeTodayModal({ streak, best, today, completed, onGo, onOpenBoard, onClose }) {
  const items = [
    { key: 'water', icon: '💧', label: '澆水', hint: '領取一則仙佛慈語', go: '去澆水' },
    { key: 'journal', icon: '🌾', label: '寫心田', hint: '記下今天的心情與省思', go: '去寫' },
    { key: 'task', icon: '🎯', label: '完成小任務', hint: '今天的每日小任務', go: '去完成' },
  ];
  const doneCount = items.filter((i) => today[i.key]).length;
  const allDone = completed || doneCount === items.length;

  return (
    <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="challenge-today-title"
        className="w-full max-w-[380px] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-[2.5rem] border-4 border-black p-6 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] animate-in zoom-in-95 duration-300"
        style={{ backgroundColor: theme.bg }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-start mb-4">
          <h2 id="challenge-today-title" className="text-2xl font-black" style={{ color: theme.dark }}>🔥 寒假成長挑戰</h2>
          <button type="button" onClick={onClose} aria-label="關閉" className="cursor-pointer text-2xl font-black px-2 leading-none" style={{ color: theme.dark }}>✕</button>
        </div>

        <div className="bg-white border-2 border-black rounded-3xl py-4 text-center shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
          <p className="text-xs font-black" style={{ color: theme.muted }}>連續完成</p>
          <p className="text-5xl font-black leading-tight" style={{ color: streak > 0 ? theme.soil : '#c4c4c4' }}>
            {streak}<span className="text-xl ml-1">天</span>
          </p>
          <p className="text-xs font-bold" style={{ color: theme.muted }}>最高紀錄 {Math.max(best, streak)} 天</p>
        </div>

        <div className="mt-5 flex justify-between items-baseline">
          <p className="text-sm font-black" style={{ color: theme.dark }}>今天</p>
          <p className="text-xs font-black" style={{ color: allDone ? theme.green : theme.muted }}>{doneCount} / {items.length}</p>
        </div>
        <ul className="mt-2 space-y-2">
          {items.map((i) => {
            const done = today[i.key];
            return (
              <li
                key={i.key}
                className={`flex items-center gap-3 rounded-2xl border-2 px-3.5 py-2.5 ${done ? 'border-black bg-white' : 'border-dashed border-gray-400 bg-white/60'}`}
              >
                <span className={`text-2xl ${done ? '' : 'grayscale opacity-40'}`} aria-hidden="true">{i.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-black text-sm" style={{ color: theme.dark }}>{i.label}</span>
                  <span className="block text-xs font-bold" style={{ color: theme.muted }}>{i.hint}</span>
                </span>
                {done ? (
                  <span className="shrink-0 text-sm font-black" style={{ color: theme.green }}>✅ 完成</span>
                ) : (
                  <button
                    type="button"
                    onClick={onGo[i.key]}
                    className="shrink-0 cursor-pointer px-3 py-1.5 rounded-xl border-2 border-black font-black text-xs text-white shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] active:translate-y-0.5 active:shadow-none transition-all"
                    style={{ backgroundColor: theme.green }}
                  >
                    {i.go}
                  </button>
                )}
              </li>
            );
          })}
        </ul>

        <p className="mt-4 text-center text-sm font-black" style={{ color: theme.dark }}>
          {allDone
            ? '🎉 今天的挑戰完成了，明天繼續加油！'
            : streak > 0 ? `三件都完成，連續天數就會變成 ${streak + 1} 天` : '三件都完成，就是第 1 天！'}
        </p>

        <button
          type="button"
          onClick={onOpenBoard}
          className="mt-4 w-full cursor-pointer py-3 rounded-2xl border-2 border-black font-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] active:translate-y-0.5 active:shadow-none transition-all"
          style={{ backgroundColor: theme.yellow, color: theme.dark }}
        >
          👥 看挑戰排行榜
        </button>
      </div>
    </div>
  );
}
