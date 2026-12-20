import React, { useEffect, useState } from 'react';
import { selectedStyle, theme } from '../../styles/theme';
import { findEmotion } from '../../config/emotions';
import { listGardenEntries, listJournalEntries, setJournalVisibility } from '../../services/journal';
import { formatDay, formatMonth, formatWeekday } from '../../utils/dateKeys';
import ConfirmDialog from '../ConfirmDialog';

function Notice({ children, tone = 'muted' }) {
  return (
    <p className="text-center py-12 px-4 text-sm font-bold leading-relaxed" style={{ color: tone === 'error' ? '#b91c1c' : theme.muted }}>{children}</p>
  );
}

/** 一則心田：左邊是那天的心情，右邊是省思（回顧與心園共用） */
function EntryCard({ entry, author, actions }) {
  const mood = findEmotion(entry.emotion);
  return (
    <article className="flex rounded-2xl border-2 border-black bg-white overflow-hidden">
      <div className="w-[84px] shrink-0 flex flex-col items-center gap-1 px-1.5 py-4 border-r-2 border-black" style={{ backgroundColor: entry.drawing ? '#fff6dc' : mood?.color ?? '#efe6d6' }}>
        {entry.drawing ? (
          <img src={entry.drawing} alt="自己畫的心情" className="w-16 h-16 rounded-xl border-2 border-black bg-white" />
        ) : (
          <span className="text-4xl leading-none" aria-hidden="true">{mood?.emoji ?? '🌱'}</span>
        )}
        {mood && !entry.drawing && <span className="text-xs font-black leading-tight text-center text-balance" style={{ color: theme.dark }}>{mood.label}</span>}
      </div>
      <div className="min-w-0 flex-1 px-4 py-3">
        <header className="mb-1.5">
          {author && <p className="text-base font-black truncate" style={{ color: theme.dark }}>{author}</p>}
          <p className={author ? 'text-xs font-bold' : 'text-base font-black'} style={{ color: author ? theme.muted : theme.dark }}>
            {formatDay(entry.date)} <span className="text-xs font-bold" style={{ color: theme.muted }}>{formatWeekday(entry.date)}</span>
          </p>
        </header>
        {entry.promptText && <p className="text-xs font-bold leading-relaxed mb-1.5" style={{ color: theme.muted }}>{entry.promptText}</p>}
        {entry.reflection && (
          <p className="text-[15px] font-bold leading-relaxed whitespace-pre-wrap break-words" style={{ color: theme.dark }}>{entry.reflection}</p>
        )}
        {actions && <div className="flex gap-2 mt-3">{actions}</div>}
      </div>
    </article>
  );
}

/** 依月份分組；items 已經由新到舊排好 */
function MonthGroups({ items, renderItem }) {
  return items.map((item, i) => {
    const startsMonth = i === 0 || items[i - 1].date.slice(0, 7) !== item.date.slice(0, 7);
    return (
      <React.Fragment key={`${item.uid ?? ''}/${item.date}`}>
        {startsMonth && <h4 className={`text-lg font-black ${i === 0 ? '' : 'pt-4'}`} style={{ color: theme.dark }}>{formatMonth(item.date)}</h4>}
        {renderItem(item)}
      </React.Fragment>
    );
  });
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
    <button type="button" onClick={onClick} disabled={loading} className="w-full h-12 cursor-pointer rounded-2xl border-2 border-black font-black text-sm bg-white disabled:opacity-50" style={{ color: theme.dark }}>
      {loading ? '載入中…' : label}
    </button>
  );
}

const cardButtonClass = 'h-9 px-3 cursor-pointer text-xs font-black rounded-full border-2 border-black transition-colors disabled:opacity-40 disabled:cursor-wait';
const plainStyle = { backgroundColor: '#fff', color: theme.dark };

/**
 * 回顧：自己過去的心田。
 * @param {(dateKey: string) => void} onEdit 打開那一天來修改
 * @param {(dateKey: string, isPublic: boolean) => void} onVisibilityChange 讓填寫頁同步公開狀態
 */
export function History({ uid, userName, onEdit, onVisibilityChange }) {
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
      onVisibilityChange(entry.date, isPublic);
    } catch (err) {
      console.error('切換公開狀態失敗:', err);
      update(!isPublic);
      setError('切換失敗，請確認網路連線後再試一次');
    } finally {
      setBusyDate(null);
      setConfirming(null);
    }
  };

  if (status === 'loading') return <Notice>翻閱回顧中…</Notice>;
  if (status === 'error') return <Notice tone="error">回顧暫時打不開，請稍後再試</Notice>;
  if (items.length === 0) return <Notice>田裡還沒有紀錄，從今天開始種下第一則吧。</Notice>;

  return (
    <div className="space-y-3">
      {error && <p role="alert" className="text-sm font-black text-red-700">{error}</p>}
      <MonthGroups
        items={items}
        renderItem={(entry) => {
          const isPublic = entry.isPublic === true;
          return (
            <EntryCard
              entry={entry}
              actions={(
                <>
                  <button type="button" onClick={() => onEdit(entry.date)} aria-label={`編輯${formatDay(entry.date)}的心田`} className={cardButtonClass} style={plainStyle}>編輯</button>
                  <button
                    type="button"
                    onClick={() => (isPublic ? applyVisibility(entry, false) : setConfirming(entry))}
                    disabled={busyDate === entry.date}
                    aria-label={isPublic ? '已公開，點一下改成不公開' : '不公開，點一下公開到心園'}
                    className={cardButtonClass}
                    style={isPublic ? selectedStyle : plainStyle}
                  >
                    {isPublic ? '🌻 已公開' : '🔒 不公開'}
                  </button>
                </>
              )}
            />
          );
        }}
      />
      {hasMore && <LoadMoreButton loading={loadingMore} onClick={loadMore} label="載入更早的紀錄" />}

      {confirming && (
        <ConfirmDialog
          title="公開到心園？"
          message={`登入的夥伴都能在心園看到${formatDay(confirming.date)}的心田，以及你的暱稱「${userName}」。之後隨時可以改回不公開。`}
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
export function Garden({ uid }) {
  const { items, hasMore, status, error, loadingMore, loadMore } = usePagedList((cursor) => listGardenEntries(cursor), []);

  if (status === 'loading') return <Notice>走進心園中…</Notice>;
  if (status === 'error') {
    // 剛部署時資料庫索引還在建立，這段期間查詢會失敗
    return <Notice tone="error">{error?.code === 'failed-precondition' ? '心園正在整理中，請過幾分鐘再來看看' : '心園暫時打不開，請稍後再試'}</Notice>;
  }
  if (items.length === 0) return <Notice>心園還沒有公開的心田，要不要當第一個分享的人？</Notice>;

  return (
    <div className="space-y-3">
      <MonthGroups
        items={items}
        renderItem={(entry) => <EntryCard entry={entry} author={`${entry.authorName || '心田夥伴'}${entry.uid === uid ? '（你）' : ''}`} />}
      />
      {hasMore && <LoadMoreButton loading={loadingMore} onClick={loadMore} label="看更多" />}
    </div>
  );
}
