import React, { useEffect, useRef, useState } from 'react';
import { theme } from '../styles/theme';
import { getTodayKey } from '../utils/gameLogic';
import { formatDay, formatWeekday } from '../utils/dateKeys';
import {
  dailyTaskQuotes,
  findDailyTask,
  pickDailyTask,
  saveDailyTask,
  todayDailyTask,
} from '../services/dailyTask';

/**
 * 每日小任務：每天隨機一項，同一天不變，除非按「換一個小任務」；附上相關的仙佛慈語。
 * @param {boolean} inChallenge 已加入寒假成長挑戰（顯示「三件都完成才算一天」）
 * @param {() => void} onCompleted 按下完成後通知主畫面（更新挑戰排行榜）
 */
export default function DailyTaskModal({ uid, userData, setUserData, inChallenge, onClose, onCompleted }) {
  const today = getTodayKey();
  const record = todayDailyTask(userData, today);
  const task = record ? findDailyTask(record.id) : null;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [assignFailed, setAssignFailed] = useState(false); // 抽任務存檔失敗：等使用者按「再試一次」，不自動重試
  const assigning = useRef(false);

  // 先更新畫面，存檔失敗再改回來
  const save = async (next) => {
    const previous = userData.dailyTask ?? null;
    setSaving(true);
    setError(null);
    setUserData((prev) => ({ ...prev, dailyTask: next }));
    try {
      await saveDailyTask(uid, next);
      return true;
    } catch (err) {
      console.error('儲存每日小任務失敗:', err);
      setUserData((prev) => ({ ...prev, dailyTask: previous }));
      setError('儲存失敗，請確認網路連線後再試一次');
      return false;
    } finally {
      setSaving(false);
    }
  };

  // 今天第一次打開：抽一項（避開昨天的）
  useEffect(() => {
    if (record || assigning.current || assignFailed) return;
    assigning.current = true;
    const yesterday = userData.dailyTask?.id;
    save({ date: today, id: pickDailyTask(yesterday ? [yesterday] : []).id, done: false })
      .then((ok) => { if (!ok) setAssignFailed(true); })
      .finally(() => { assigning.current = false; });
    // 只在「今天還沒有小任務」時執行
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [record, today, assignFailed]);

  const change = () => save({ date: today, id: pickDailyTask([record.id]).id, done: false });
  const complete = async () => {
    if (await save({ ...record, done: true, doneAt: Date.now() })) onCompleted();
  };

  const done = record?.done === true;
  const quotes = task ? dailyTaskQuotes(task, userData.isTaoQin === true) : [];

  return (
    <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="daily-task-title"
        className="w-full max-w-[400px] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-[2.5rem] border-4 border-black p-6 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] animate-in zoom-in-95 duration-300"
        style={{ backgroundColor: theme.bg }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-start mb-4">
          <div>
            <h2 id="daily-task-title" className="text-2xl font-black" style={{ color: theme.dark }}>🎯 每日小任務</h2>
            <p className="text-xs font-black mt-0.5" style={{ color: theme.muted }}>{formatDay(today)} {formatWeekday(today)}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="關閉" className="cursor-pointer text-2xl font-black px-2 leading-none" style={{ color: theme.dark }}>✕</button>
        </div>

        {!task ? (
          assignFailed ? (
            <div className="py-8 text-center">
              <p role="alert" className="mb-4 text-sm font-bold text-red-700">{error}</p>
              <button
                type="button"
                onClick={() => setAssignFailed(false)}
                className="cursor-pointer px-6 py-2 rounded-xl border-2 border-black bg-white font-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]"
                style={{ color: theme.dark }}
              >
                再試一次
              </button>
            </div>
          ) : (
            <p className="py-10 text-center font-bold animate-pulse" style={{ color: theme.muted }}>正在抽今天的小任務…</p>
          )
        ) : (
          <>
            <div
              className="relative bg-white border-2 border-black rounded-3xl px-5 py-5 text-center shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]"
              style={done ? { backgroundColor: '#f4f9dc' } : undefined}
            >
              {done && (
                <span className="absolute -top-3 right-4 px-2.5 py-0.5 rounded-full border-2 border-black text-xs font-black text-white" style={{ backgroundColor: theme.green }}>
                  已完成
                </span>
              )}
              <div className="text-5xl mb-2" aria-hidden="true">{task.icon}</div>
              <p className="text-xl font-black mb-1" style={{ color: theme.dark }}>{task.title}</p>
              <p className="text-sm font-bold leading-relaxed" style={{ color: theme.muted }}>{task.description}</p>
            </div>

            {error && (
              <p role="alert" className="mt-4 text-sm font-bold text-red-700 bg-red-50 border-2 border-red-200 rounded-2xl px-4 py-2.5">{error}</p>
            )}

            {done ? (
              <p className="mt-4 text-center text-sm font-black" style={{ color: theme.dark }}>
                🎉 今天的小任務完成了！明天會有新的小任務
              </p>
            ) : (
              <div className="mt-4 grid grid-cols-[1fr_1.4fr] gap-3">
                <button
                  type="button"
                  onClick={change}
                  disabled={saving}
                  className="cursor-pointer py-3 rounded-2xl border-2 border-black font-black text-sm bg-white shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] active:translate-y-0.5 active:shadow-none transition-all disabled:opacity-50"
                  style={{ color: theme.dark }}
                >
                  🔄 換一個
                </button>
                <button
                  type="button"
                  onClick={complete}
                  disabled={saving}
                  className="cursor-pointer py-3 rounded-2xl border-2 border-black font-black text-white shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] active:translate-y-0.5 active:shadow-none transition-all disabled:opacity-60"
                  style={{ backgroundColor: theme.green }}
                >
                  ✅ 我完成了
                </button>
              </div>
            )}

            {inChallenge && (
              <p className="mt-3 text-center text-xs font-bold" style={{ color: theme.muted }}>
                🔥 寒假挑戰：澆水、寫心田、完成小任務，三件都做到才算一天
              </p>
            )}

            <section className="mt-5">
              <p className="text-sm font-black mb-2" style={{ color: theme.dark }}>📜 仙佛慈語</p>
              <ul className="space-y-2.5">
                {quotes.map((q) => (
                  <li key={q.id} className="bg-white border-2 border-black rounded-2xl px-4 py-3">
                    <p className="text-sm font-bold leading-relaxed" style={{ color: theme.dark }}>{q.content}</p>
                    <p className="mt-1.5 text-xs font-black text-right" style={{ color: theme.muted }}>— {q.author}</p>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
