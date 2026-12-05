import React, { useEffect, useRef, useState } from 'react';
import { theme } from '../styles/theme';
import { getTodayKey } from '../utils/gameLogic';
import { CUSTOM_EMOTION, EMOTIONS, findEmotion } from '../config/emotions';
import {
  DRAWING_MAX_LENGTH, REFLECTION_MAX_LENGTH,
  fetchReflectionPrompts, getJournalEntry, listJournalEntries, saveJournalEntry,
} from '../services/journal';
import DrawingPad from './DrawingPad';

// 一次顯示幾個引導題目，按「換一批」輪到下一批
const PROMPTS_PER_PAGE = 3;

const formatDate = (dateKey) => {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('zh-TW', { month: 'long', day: 'numeric', weekday: 'short' });
};

/**
 * 心田：記錄每天的修辦省思（心情貼圖 + 省思）。
 * @param {(dateKey: string) => void} onSaved 存檔後通知主畫面（顯示今天已記錄）
 */
export default function HeartFieldModal({ uid, onClose, onSaved }) {
  const [tab, setTab] = useState('today');

  return (
    <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-md flex items-end" onClick={onClose}>
      <div
        className="bg-white w-full max-w-[450px] mx-auto h-[90dvh] rounded-t-[2.5rem] border-t-8 border-black flex flex-col animate-in slide-in-from-bottom duration-300"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 pt-6 pb-3 border-b-2 border-gray-100">
          <div className="flex justify-between items-start">
            <div>
              <h3 className="text-xl font-black" style={{ color: theme.dark }}>🌾 心田</h3>
              <p className="text-xs font-bold text-gray-400 mt-0.5">記錄每天的修辦省思，耕耘自己的心田</p>
            </div>
            <button onClick={onClose} className="font-black text-2xl p-2 -mt-2 cursor-pointer hover:opacity-50 transition-opacity">✕</button>
          </div>
          <div className="flex gap-2 mt-3">
            {[['today', '✍️ 今天'], ['history', '📖 回顧']].map(([id, label]) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`flex-1 cursor-pointer py-2 rounded-xl border-2 border-black font-black text-sm transition-all ${tab === id ? 'bg-black text-white' : 'bg-white'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 custom-scrollbar">
          {/* 切換分頁時只隱藏，寫到一半的內容不會不見 */}
          <div className={tab === 'today' ? '' : 'hidden'}>
            <TodayEntry uid={uid} onSaved={onSaved} />
          </div>
          {tab === 'history' && <History uid={uid} />}
        </div>
      </div>
    </div>
  );
}

function TodayEntry({ uid, onSaved }) {
  const today = getTodayKey();
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [existing, setExisting] = useState(null);
  const [emotion, setEmotion] = useState(null);
  const [reflection, setReflection] = useState('');
  const [promptText, setPromptText] = useState(null);
  const [prompts, setPrompts] = useState([]);
  const [promptPage, setPromptPage] = useState(0);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null); // { type: 'ok' | 'error', text }
  const padRef = useRef(null);

  useEffect(() => {
    let isMounted = true;
    Promise.all([getJournalEntry(uid, today), fetchReflectionPrompts()])
      .then(([entry, promptList]) => {
        if (!isMounted) return;
        setExisting(entry);
        setPrompts(promptList);
        if (entry) {
          setEmotion(entry.emotion);
          setReflection(entry.reflection || '');
          setPromptText(entry.promptText);
        }
        setStatus('ready');
      })
      .catch((err) => {
        console.error('讀取心田失敗:', err);
        if (isMounted) setStatus('error');
      });
    return () => { isMounted = false; };
  }, [uid, today]);

  const visiblePrompts = prompts.slice(promptPage * PROMPTS_PER_PAGE, (promptPage + 1) * PROMPTS_PER_PAGE);
  const promptPageCount = Math.ceil(prompts.length / PROMPTS_PER_PAGE);

  const handleSave = async () => {
    setMessage(null);
    const text = reflection.trim();
    let drawing = null;

    if (emotion === CUSTOM_EMOTION.id) {
      if (!padRef.current?.hasContent()) {
        setMessage({ type: 'error', text: '請先在畫板上畫下你的心情，或選一個貼圖' });
        return;
      }
      drawing = padRef.current.toDataURL();
      if (drawing.length > DRAWING_MAX_LENGTH) {
        setMessage({ type: 'error', text: '這張圖太複雜了，請簡化一點再試試' });
        return;
      }
    }
    if (!emotion && !text) {
      setMessage({ type: 'error', text: '選一個心情，或寫下一點省思吧' });
      return;
    }

    setSaving(true);
    try {
      const saved = await saveJournalEntry(uid, today, { emotion, drawing, reflection: text, promptText }, !existing);
      setExisting(saved);
      setMessage({ type: 'ok', text: existing ? '✅ 已更新今天的心田' : '🌱 今天的心田已經種下了' });
      onSaved?.(today);
    } catch (err) {
      console.error('儲存心田失敗:', err);
      setMessage({ type: 'error', text: '儲存失敗，請確認網路連線後再試一次' });
    } finally {
      setSaving(false);
    }
  };

  if (status === 'loading') {
    return <p className="text-center pt-10 text-sm font-black text-gray-400 animate-pulse">翻開心田中...</p>;
  }
  if (status === 'error') {
    return <p className="text-center pt-10 text-sm font-bold text-red-600">心田暫時打不開，請確認網路連線後重新整理</p>;
  }

  return (
    <div className="space-y-7">
      <p className="text-sm font-black text-center" style={{ color: theme.green }}>{formatDate(today)}</p>

      {/* 今天的心情 */}
      <section>
        <h4 className="font-black mb-3" style={{ color: theme.dark }}>今天的心情</h4>
        <div className="grid grid-cols-3 gap-3">
          {[...EMOTIONS, CUSTOM_EMOTION].map((e) => (
            <EmotionSticker
              key={e.id}
              emotion={e}
              selected={emotion === e.id}
              onClick={() => setEmotion(emotion === e.id ? null : e.id)}
            />
          ))}
        </div>
        {emotion === CUSTOM_EMOTION.id && (
          <div className="mt-4">
            <DrawingPad ref={padRef} initialImage={existing?.emotion === CUSTOM_EMOTION.id ? existing.drawing : null} />
          </div>
        )}
      </section>

      {/* 今天的省思 */}
      <section>
        <h4 className="font-black mb-1" style={{ color: theme.dark }}>今天的省思</h4>
        <p className="text-xs font-bold text-gray-400 mb-3">今天遇到了什麼樣的人事物？寫下你的省思。</p>

        {promptText ? (
          <div className="relative mb-3 p-3 pr-9 rounded-2xl border-2 bg-[#fffdf5]" style={{ borderColor: theme.yellow }}>
            <p className="text-sm font-black leading-relaxed" style={{ color: theme.dark }}>💭 {promptText}</p>
            <button
              onClick={() => setPromptText(null)}
              aria-label="不使用這個題目"
              className="absolute top-2 right-2 w-6 h-6 text-sm font-black text-gray-400 cursor-pointer hover:text-black"
            >
              ✕
            </button>
          </div>
        ) : prompts.length > 0 && (
          <div className="mb-3">
            <div className="flex justify-between items-center mb-2">
              <p className="text-xs font-black text-gray-400">不知道寫什麼？選一個題目：</p>
              {promptPageCount > 1 && (
                <button
                  onClick={() => setPromptPage((p) => (p + 1) % promptPageCount)}
                  className="text-xs font-black text-gray-400 cursor-pointer hover:text-black"
                >
                  🔄 換一批
                </button>
              )}
            </div>
            <div className="flex flex-col gap-2">
              {visiblePrompts.map((p) => (
                <button
                  key={p}
                  onClick={() => setPromptText(p)}
                  className="text-left cursor-pointer text-sm font-bold px-3 py-2 rounded-xl border-2 border-black bg-white shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] active:translate-y-0.5 active:shadow-none transition-all"
                  style={{ color: theme.dark }}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        )}

        <textarea
          value={reflection}
          onChange={(e) => setReflection(e.target.value.slice(0, REFLECTION_MAX_LENGTH))}
          rows={6}
          placeholder={promptText ? '試著回答上面的題目...' : '今天遇到了什麼人、什麼事？我有什麼體會？'}
          className="w-full resize-y border-2 border-black rounded-2xl px-4 py-3 font-bold text-base leading-relaxed focus:outline-none bg-gray-50"
        />
        <p className="text-right text-[11px] font-bold text-gray-400 mt-1">{reflection.length} / {REFLECTION_MAX_LENGTH}</p>
      </section>

      {message && (
        <p className={`text-sm font-bold rounded-2xl px-4 py-2.5 border-2 ${message.type === 'ok' ? 'text-green-700 bg-green-50 border-green-200' : 'text-red-600 bg-red-50 border-red-200'}`}>
          {message.text}
        </p>
      )}

      <button
        onClick={handleSave}
        disabled={saving}
        style={{ backgroundColor: theme.green }}
        className="w-full cursor-pointer text-white font-black text-lg py-4 rounded-2xl border-4 border-black shadow-[0_6px_0px_0px_#a5bc28] active:translate-y-1 active:shadow-none transition-all disabled:opacity-50 disabled:cursor-wait"
      >
        {saving ? '儲存中...' : existing ? '更新今天的心田' : '🌱 種下今天的心田'}
      </button>
    </div>
  );
}

function EmotionSticker({ emotion, selected, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`flex flex-col items-center gap-1.5 cursor-pointer rounded-2xl border-2 p-2 transition-all ${selected ? 'border-black shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] -translate-y-0.5' : 'border-transparent hover:border-gray-300'}`}
    >
      <span
        className="w-14 h-14 text-3xl rounded-full border-2 border-black flex items-center justify-center"
        style={{ backgroundColor: emotion.color }}
      >
        {emotion.image ? <img src={emotion.image} alt="" className="w-full h-full object-contain rounded-full" /> : emotion.emoji}
      </span>
      <span className="text-xs font-black leading-tight text-center" style={{ color: theme.dark }}>{emotion.label}</span>
    </button>
  );
}

function History({ uid }) {
  const [entries, setEntries] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let isMounted = true;
    listJournalEntries(uid)
      .then((page) => {
        if (!isMounted) return;
        setEntries(page.entries);
        setCursor(page.cursor);
        setHasMore(page.hasMore);
        setStatus('ready');
      })
      .catch((err) => {
        console.error('讀取心田回顧失敗:', err);
        if (isMounted) setStatus('error');
      });
    return () => { isMounted = false; };
  }, [uid]);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const page = await listJournalEntries(uid, cursor);
      setEntries((prev) => [...prev, ...page.entries]);
      setCursor(page.cursor);
      setHasMore(page.hasMore);
    } catch (err) {
      console.error('讀取更多心田失敗:', err);
    } finally {
      setLoadingMore(false);
    }
  };

  if (status === 'loading') return <p className="text-center pt-10 text-sm font-black text-gray-400 animate-pulse">翻閱回顧中...</p>;
  if (status === 'error') return <p className="text-center pt-10 text-sm font-bold text-red-600">回顧暫時打不開，請稍後再試</p>;
  if (entries.length === 0) {
    return <p className="text-center pt-10 text-sm font-bold text-gray-400">還沒有任何紀錄，從今天開始耕耘你的心田吧 🌱</p>;
  }

  return (
    <div className="space-y-4">
      {entries.map((entry) => {
        const mood = findEmotion(entry.emotion);
        return (
          <article key={entry.date} className="p-4 rounded-2xl border-2 border-black bg-white">
            <div className="flex items-center gap-3 mb-2">
              {entry.emotion === CUSTOM_EMOTION.id && entry.drawing ? (
                <img src={entry.drawing} alt="自己畫的心情" className="w-14 h-14 rounded-xl border-2 border-black bg-white shrink-0" />
              ) : mood ? (
                <span className="w-12 h-12 text-2xl rounded-full border-2 border-black flex items-center justify-center shrink-0" style={{ backgroundColor: mood.color }}>
                  {mood.emoji}
                </span>
              ) : null}
              <div className="min-w-0">
                <p className="text-sm font-black" style={{ color: theme.dark }}>{formatDate(entry.date)}</p>
                {mood && <p className="text-xs font-bold text-gray-400">{mood.label}</p>}
              </div>
            </div>
            {entry.promptText && <p className="text-xs font-black text-gray-500 mb-1">💭 {entry.promptText}</p>}
            {entry.reflection && (
              <p className="text-sm font-bold leading-relaxed whitespace-pre-wrap break-words" style={{ color: theme.dark }}>{entry.reflection}</p>
            )}
          </article>
        );
      })}
      {hasMore && (
        <button
          onClick={loadMore}
          disabled={loadingMore}
          className="w-full cursor-pointer py-3 rounded-2xl border-2 border-black font-black text-sm bg-white disabled:opacity-50"
          style={{ color: theme.dark }}
        >
          {loadingMore ? '載入中...' : '載入更早的紀錄'}
        </button>
      )}
    </div>
  );
}
