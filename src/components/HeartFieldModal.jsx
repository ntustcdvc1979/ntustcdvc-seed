import React, { useEffect, useRef, useState } from 'react';
import { selectedStyle, theme } from '../styles/theme';
import { getTodayKey } from '../utils/gameLogic';
import { CUSTOM_EMOTION, EMOTIONS, findEmotion } from '../config/emotions';
import {
  DRAWING_MAX_LENGTH, REFLECTION_MAX_LENGTH,
  fetchReflectionPrompts, getJournalEntry, listGardenEntries, listJournalEntries, saveJournalEntry, setJournalVisibility,
} from '../services/journal';
import DrawingPad from './DrawingPad';
import ConfirmDialog from './ConfirmDialog';

// 一次顯示幾個引導題目，按「換一批」輪到下一批
const PROMPTS_PER_PAGE = 3;

const formatDate = (dateKey) => {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('zh-TW', { month: 'long', day: 'numeric', weekday: 'short' });
};

const TABS = [
  ['today', '✍️ 今天'],
  ['history', '📖 回顧'],
  ['garden', '🌻 心園'],
];

/**
 * 心田：記錄每天的修辦省思（心情貼圖 + 省思），可以選擇公開到心園。
 * @param {string} userName 公開時顯示的暱稱（必須等於使用者資料裡的 name，規則會檢查）
 * @param {(dateKey: string) => void} onSaved 存檔後通知主畫面（顯示今天已記錄）
 */
export default function HeartFieldModal({ uid, userName, onClose, onSaved }) {
  const [tab, setTab] = useState('today');
  // 打開過的分頁就一直留著（只是隱藏），切回來不必重新讀取
  const [visited, setVisited] = useState(() => new Set(['today']));
  // 今天存檔後，回顧要重新整理才看得到最新內容
  const [historyVersion, setHistoryVersion] = useState(0);

  const openTab = (id) => {
    setTab(id);
    setVisited((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
  };

  const handleSaved = (dateKey) => {
    setHistoryVersion((v) => v + 1);
    onSaved?.(dateKey);
  };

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
            {TABS.map(([id, label]) => (
              <button
                key={id}
                onClick={() => openTab(id)}
                className="flex-1 cursor-pointer py-2 rounded-xl border-2 border-black font-black text-sm transition-all"
                style={tab === id ? selectedStyle : { backgroundColor: '#fff', color: theme.dark }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 custom-scrollbar">
          {/* 切換分頁時只隱藏，寫到一半的內容不會不見 */}
          <div className={tab === 'today' ? '' : 'hidden'}>
            <TodayEntry uid={uid} userName={userName} onSaved={handleSaved} />
          </div>
          {visited.has('history') && (
            <div className={tab === 'history' ? '' : 'hidden'}>
              <History key={historyVersion} uid={uid} userName={userName} />
            </div>
          )}
          {visited.has('garden') && (
            <div className={tab === 'garden' ? '' : 'hidden'}>
              <Garden uid={uid} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function TodayEntry({ uid, userName, onSaved }) {
  const today = getTodayKey();
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [existing, setExisting] = useState(null);
  const [emotion, setEmotion] = useState(null);
  const [isPublic, setIsPublic] = useState(false);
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
          setIsPublic(entry.isPublic === true);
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
      const saved = await saveJournalEntry(
        uid, today, { emotion, drawing, reflection: text, promptText, isPublic, authorName: userName }, !existing,
      );
      setExisting(saved);
      const done = existing ? '✅ 已更新今天的心田' : '🌱 今天的心田已經種下了';
      setMessage({ type: 'ok', text: isPublic ? `${done}，大家可以在心園看到` : done });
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

      {/* 公開設定（預設不公開） */}
      <section>
        <h4 className="font-black mb-2" style={{ color: theme.dark }}>誰可以看到</h4>
        <VisibilityChoice isPublic={isPublic} onChange={setIsPublic} />
        <p className="text-xs font-bold text-gray-400 mt-2 leading-relaxed">
          {isPublic
            ? `公開後，登入的夥伴都能在「心園」看到這則心田，並顯示你的暱稱「${userName}」。`
            : '只有你自己看得到。之後也可以在「回顧」裡改成公開。'}
        </p>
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
      className={`flex flex-col items-center gap-1.5 cursor-pointer rounded-2xl border-2 p-2 transition-all ${selected ? '-translate-y-0.5' : 'border-transparent hover:border-gray-300'}`}
      // 選到時：和其他按鈕一樣用 logo 的橘色底，加上黑框讓選取狀態一眼就看得出來
      style={selected ? { ...selectedStyle, borderColor: theme.dark, boxShadow: `3px 3px 0px 0px ${theme.dark}` } : undefined}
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

function VisibilityChoice({ isPublic, onChange }) {
  const option = (value, label) => (
    <button
      type="button"
      onClick={() => onChange(value)}
      aria-pressed={isPublic === value}
      className="flex-1 cursor-pointer py-2.5 rounded-xl border-2 border-black font-black text-sm transition-all"
      style={isPublic === value ? selectedStyle : { backgroundColor: '#fff', color: theme.dark }}
    >
      {label}
    </button>
  );
  return (
    <div className="flex gap-2" role="group" aria-label="誰可以看到">
      {option(false, '🔒 只有我')}
      {option(true, '🌻 公開到心園')}
    </div>
  );
}

/** 一則心田的內容（回顧與心園共用） */
function EntryCard({ entry, author, action }) {
  const mood = findEmotion(entry.emotion);
  return (
    <article className="p-4 rounded-2xl border-2 border-black bg-white">
      <div className="flex items-center gap-3 mb-2">
        {entry.emotion === CUSTOM_EMOTION.id && entry.drawing ? (
          <img src={entry.drawing} alt="自己畫的心情" className="w-14 h-14 rounded-xl border-2 border-black bg-white shrink-0" />
        ) : mood ? (
          <span className="w-12 h-12 text-2xl rounded-full border-2 border-black flex items-center justify-center shrink-0" style={{ backgroundColor: mood.color }}>
            {mood.emoji}
          </span>
        ) : null}
        <div className="min-w-0 flex-1">
          {author && <p className="text-sm font-black truncate" style={{ color: theme.dark }}>{author}</p>}
          <p className={`${author ? 'text-xs text-gray-400' : 'text-sm'} font-black`} style={author ? undefined : { color: theme.dark }}>
            {formatDate(entry.date)}{mood ? ` · ${mood.label}` : ''}
          </p>
        </div>
        {action}
      </div>
      {entry.promptText && <p className="text-xs font-black text-gray-500 mb-1">💭 {entry.promptText}</p>}
      {entry.reflection && (
        <p className="text-sm font-bold leading-relaxed whitespace-pre-wrap break-words" style={{ color: theme.dark }}>{entry.reflection}</p>
      )}
    </article>
  );
}

/** 分頁讀取的共用邏輯：第一頁自動載入，之後按「載入更多」 */
function usePagedList(loader, deps) {
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [error, setError] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let isMounted = true;
    loader(null)
      .then((page) => {
        if (!isMounted) return;
        setItems(page.entries);
        setCursor(page.cursor);
        setHasMore(page.hasMore);
        setStatus('ready');
      })
      .catch((err) => {
        console.error('讀取心田失敗:', err);
        if (!isMounted) return;
        setError(err);
        setStatus('error');
      });
    return () => { isMounted = false; };
    // loader 依 deps 決定，不必每次 render 都重新讀
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const page = await loader(cursor);
      setItems((prev) => [...prev, ...page.entries]);
      setCursor(page.cursor);
      setHasMore(page.hasMore);
    } catch (err) {
      console.error('讀取更多心田失敗:', err);
    } finally {
      setLoadingMore(false);
    }
  };

  return { items, setItems, hasMore, status, error, loadingMore, loadMore };
}

function LoadMoreButton({ loading, onClick, label }) {
  return (
    <button
      onClick={onClick}
      disabled={loading}
      className="w-full cursor-pointer py-3 rounded-2xl border-2 border-black font-black text-sm bg-white disabled:opacity-50"
      style={{ color: theme.dark }}
    >
      {loading ? '載入中...' : label}
    </button>
  );
}

function History({ uid, userName }) {
  const today = getTodayKey();
  const { items, setItems, hasMore, status, loadingMore, loadMore } = usePagedList((cursor) => listJournalEntries(uid, cursor), [uid]);
  const [confirming, setConfirming] = useState(null); // 準備公開的那一則
  const [busyDate, setBusyDate] = useState(null);
  const [error, setError] = useState(null);

  const applyVisibility = async (entry, isPublic) => {
    setError(null);
    setBusyDate(entry.date);
    const update = (value) => setItems((prev) => prev.map((e) => (e.date === entry.date ? { ...e, isPublic: value } : e)));
    update(isPublic); // 先更新畫面，失敗再改回來
    try {
      await setJournalVisibility(uid, entry.date, isPublic, userName);
    } catch (err) {
      console.error('切換公開狀態失敗:', err);
      update(!isPublic);
      setError('切換失敗，請確認網路連線後再試一次');
    } finally {
      setBusyDate(null);
      setConfirming(null);
    }
  };

  if (status === 'loading') return <p className="text-center pt-10 text-sm font-black text-gray-400 animate-pulse">翻閱回顧中...</p>;
  if (status === 'error') return <p className="text-center pt-10 text-sm font-bold text-red-600">回顧暫時打不開，請稍後再試</p>;
  if (items.length === 0) {
    return <p className="text-center pt-10 text-sm font-bold text-gray-400">還沒有任何紀錄，從今天開始耕耘你的心田吧 🌱</p>;
  }

  return (
    <div className="space-y-4">
      {error && <p className="text-sm font-bold text-red-600 bg-red-50 border-2 border-red-200 rounded-2xl px-4 py-2.5">{error}</p>}
      {items.map((entry) => {
        const isPublic = entry.isPublic === true;
        const isToday = entry.date === today;
        return (
          <EntryCard
            key={entry.date}
            entry={entry}
            action={(
              <button
                onClick={() => (isPublic ? applyVisibility(entry, false) : setConfirming(entry))}
                // 今天的紀錄在「今天」分頁調整，避免兩邊的設定互相蓋掉
                disabled={isToday || busyDate === entry.date}
                title={isToday ? '今天的紀錄請在「今天」分頁調整' : undefined}
                aria-label={isPublic ? '已公開，點一下改成不公開' : '不公開，點一下公開到心園'}
                className="shrink-0 self-start cursor-pointer text-[11px] font-black px-2.5 py-1 rounded-full border-2 border-black transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                style={isPublic ? selectedStyle : { backgroundColor: '#fff', color: theme.dark }}
              >
                {isPublic ? '🌻 已公開' : '🔒 不公開'}
              </button>
            )}
          />
        );
      })}
      {hasMore && <LoadMoreButton loading={loadingMore} onClick={loadMore} label="載入更早的紀錄" />}

      {confirming && (
        <ConfirmDialog
          title="公開到心園？"
          message={`登入的夥伴都能在心園看到 ${formatDate(confirming.date)} 的心田，以及你的暱稱「${userName}」。之後隨時可以改回不公開。`}
          confirmLabel="公開"
          busy={busyDate === confirming.date}
          onConfirm={() => applyVisibility(confirming, true)}
          onCancel={() => setConfirming(null)}
        />
      )}
    </div>
  );
}

/** 心園：大家公開的心田 */
function Garden({ uid }) {
  const { items, hasMore, status, error, loadingMore, loadMore } = usePagedList((cursor) => listGardenEntries(cursor), []);

  if (status === 'loading') return <p className="text-center pt-10 text-sm font-black text-gray-400 animate-pulse">走進心園中...</p>;
  if (status === 'error') {
    // 剛部署時資料庫索引還在建立，這段期間查詢會失敗
    const indexBuilding = error?.code === 'failed-precondition';
    return (
      <p className="text-center pt-10 text-sm font-bold text-red-600">
        {indexBuilding ? '心園正在整理中，請過幾分鐘再來看看 🌱' : '心園暫時打不開，請稍後再試'}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-xs font-bold text-gray-400 text-center">這裡是夥伴們願意分享的心田，一起互相勉勵 🌻</p>
      {items.length === 0 ? (
        <p className="text-center pt-6 text-sm font-bold text-gray-400">心園還沒有公開的心田，要不要當第一個分享的人？</p>
      ) : (
        items.map((entry) => (
          <EntryCard
            key={`${entry.uid}/${entry.date}`}
            entry={entry}
            author={`${entry.authorName || '心田夥伴'}${entry.uid === uid ? '（你）' : ''}`}
          />
        ))
      )}
      {hasMore && <LoadMoreButton loading={loadingMore} onClick={loadMore} label="看更多" />}
    </div>
  );
}
