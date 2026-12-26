import React, { useState } from 'react';
import { theme } from '../styles/theme';
import { DAILY_TASKS } from '../config/dailyTasks';

/** 管理後台：目前有哪些每日小任務，以及各自附的仙佛慈語（清單在 src/config/dailyTasks.js） */
export default function AdminDailyTasks() {
  const [openId, setOpenId] = useState(null);
  const quoteCount = DAILY_TASKS.reduce((n, t) => n + t.quotes.length, 0);

  return (
    <section className="text-left">
      <h2 className="text-lg font-black" style={{ color: theme.dark }}>每日小任務</h2>
      <p className="text-xs font-bold mt-1 mb-4 leading-relaxed" style={{ color: theme.muted }}>
        共 {DAILY_TASKS.length} 項、{quoteCount} 則慈語。每人每天隨機抽一項（不會和昨天相同），可以按「換一個」重抽。
        標「限道親」的任務只會抽給道親；標「道親」的慈語只有道親看得到。要新增或修改請改 src/config/dailyTasks.js。
      </p>

      <ul className="space-y-3">
        {DAILY_TASKS.map((t, i) => {
          const open = openId === t.id;
          const general = t.quotes.filter((q) => q.type === 'non_Taoqin').length;
          return (
            <li key={t.id} className="border-2 border-black rounded-2xl bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenId(open ? null : t.id)}
                aria-expanded={open}
                className="w-full cursor-pointer flex items-center gap-3 p-3 text-left"
              >
                <span className="w-6 text-center text-xs font-black shrink-0" style={{ color: theme.muted }}>{i + 1}</span>
                <span className="text-2xl shrink-0" aria-hidden="true">{t.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-black" style={{ color: theme.dark }}>
                    {t.title}
                    {t.taoqinOnly && (
                      <span className="ml-1.5 align-middle px-1.5 py-0.5 rounded-full border text-[10px]" style={{ borderColor: theme.green, color: '#5b6b12', backgroundColor: '#f4f9dc' }}>
                        限道親
                      </span>
                    )}
                  </span>
                  <span className="block text-xs font-bold" style={{ color: theme.muted }}>{t.description}</span>
                </span>
                <span className="shrink-0 text-right text-[11px] font-black leading-tight" style={{ color: theme.muted }}>
                  📜 {t.quotes.length} 則<br />{t.taoqinOnly ? '道親' : `一般 ${general}`}
                </span>
                <span className="shrink-0 text-xs font-black" style={{ color: theme.muted }} aria-hidden="true">{open ? '▲' : '▼'}</span>
              </button>
              {open && (
                <ul className="border-t-2 border-gray-100 p-3 space-y-2" style={{ backgroundColor: theme.bg }}>
                  {t.quotes.map((q) => (
                    <li key={q.id} className="bg-white border-2 border-black rounded-xl px-3 py-2">
                      <p className="text-sm font-bold leading-relaxed" style={{ color: theme.dark }}>{q.content}</p>
                      <p className="mt-1 flex justify-between items-center gap-2 text-xs font-black" style={{ color: theme.muted }}>
                        <span
                          className="px-2 py-0.5 rounded-full border"
                          style={q.type === 'Taoqin'
                            ? { borderColor: theme.green, color: '#5b6b12', backgroundColor: '#f4f9dc' }
                            : { borderColor: '#d1d5db' }}
                        >
                          {q.type === 'Taoqin' ? '道親' : '一般'}
                        </span>
                        <span>— {q.author}</span>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
