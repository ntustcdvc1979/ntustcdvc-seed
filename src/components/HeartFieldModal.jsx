import React, { useEffect, useRef, useState } from 'react';
import { selectedStyle, theme } from '../styles/theme';
import { getTodayKey } from '../utils/gameLogic';
import { formatDay, visibleRange } from '../utils/dateKeys';
import { fetchReflectionPrompts, getJournalRange } from '../services/journal';
import BackgroundImg from '../assets/background.webp';
import ConfirmDialog from './ConfirmDialog';
import FieldCalendar from './heartField/FieldCalendar';
import DayEditor from './heartField/DayEditor';
import { Garden, History } from './heartField/EntryLists';

const TABS = [
  ['record', '✍️ 記錄'],
  ['history', '📖 回顧'],
  ['garden', '🌻 心園'],
];

/**
 * 心田：記錄每天的修辦省思（心情貼圖 + 省思），可以補寫過去的日子，也可以選擇公開到心園。
 * @param {string} userName 公開時顯示的暱稱（必須等於使用者資料裡的 name，規則會檢查）
 * @param {(dateKey: string) => void} onSaved 存下「今天」的紀錄後通知主畫面（顯示今天已記錄）
 */
export default function HeartFieldModal({ uid, userName, onClose, onSaved }) {
  const today = getTodayKey();
  const [tab, setTab] = useState('record');
  // 打開過的分頁就一直留著（只是隱藏），切回來不必重新讀取；內容過期時移除，下次打開才重讀
  const [opened, setOpened] = useState(() => new Set(['record']));

  const [selected, setSelected] = useState(today); // 正在填寫的日子
  const [anchor, setAnchor] = useState(today);     // 田裡顯示的是哪七天 / 哪個月
  const [expanded, setExpanded] = useState(false);
  const [entries, setEntries] = useState({});      // 日期 → 紀錄；null = 還沒寫；沒有 key = 還沒讀
  const [prompts, setPrompts] = useState([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [pendingLeave, setPendingLeave] = useState(null); // 有未存檔內容時，等使用者確認的動作
  const editorRef = useRef(null);
  const recordRef = useRef(null);

  const { from, to } = visibleRange(anchor, expanded, today);

  useEffect(() => {
    let isMounted = true;
    getJournalRange(uid, from, to)
      .then((loaded) => {
        if (!isMounted) return;
        setEntries((prev) => ({ ...loaded, ...prev })); // 已經在畫面上的（可能剛存檔）優先
        setLoadFailed(false);
      })
      .catch((err) => {
        console.error('讀取心田失敗:', err);
        if (isMounted) setLoadFailed(true);
      });
    return () => { isMounted = false; };
  }, [uid, from, to, attempt]);

  useEffect(() => {
    let isMounted = true;
    fetchReflectionPrompts().then((list) => { if (isMounted) setPrompts(list); });
    return () => { isMounted = false; };
  }, []);

  // 換日期後從頭看起（例如從回顧點「編輯」進來）
  useEffect(() => { recordRef.current.scrollTop = 0; }, [selected]);

  const openTab = (id) => {
    setTab(id);
    setOpened((prev) => new Set(prev).add(id));
  };
  const expireTabs = (...ids) => setOpened((prev) => new Set([...prev].filter((id) => !ids.includes(id))));

  /** 換日期或關閉之前，先確認沒有寫到一半的內容 */
  const leaveEditor = (action) => {
    if (editorRef.current?.isDirty()) setPendingLeave(() => action);
    else action();
  };

  const openDay = (dateKey) => {
    const show = () => {
      setSelected(dateKey);
      setAnchor(dateKey);
      setExpanded(false);
      setTab('record');
    };
    if (dateKey === selected) show();
    else leaveEditor(show);
  };

  const handleSaved = (entry) => {
    const wasPublic = entries[entry.date]?.isPublic === true;
    setEntries((prev) => ({ ...prev, [entry.date]: entry }));
    expireTabs('history', ...(entry.isPublic || wasPublic ? ['garden'] : []));
    if (entry.date === getTodayKey()) onSaved?.(entry.date);
  };

  const handleVisibilityChange = (dateKey, isPublic) => {
    setEntries((prev) => (prev[dateKey] ? { ...prev, [dateKey]: { ...prev[dateKey], isPublic } } : prev));
    expireTabs('garden');
  };

  const selectedEntry = entries[selected];

  return (
    <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-md flex items-end" onClick={() => leaveEditor(onClose)}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="心田"
        className="w-full max-w-[450px] mx-auto h-[92dvh] rounded-t-[2rem] border-4 border-b-0 border-black flex flex-col overflow-hidden text-left animate-in slide-in-from-bottom duration-300"
        style={{ backgroundColor: theme.bg }}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="border-b-2 border-black" style={{ backgroundImage: `url(${BackgroundImg})`, backgroundSize: '360px' }}>
          <div className="flex justify-between items-center pl-5 pr-2 pt-3">
            <h3 className="text-2xl font-black" style={{ color: theme.dark }}>🌾 心田</h3>
            <button type="button" onClick={() => leaveEditor(onClose)} aria-label="關閉心田" className="w-12 h-12 font-black text-xl cursor-pointer hover:opacity-50 transition-opacity" style={{ color: theme.dark }}>✕</button>
          </div>
          {/* 分頁像插在田邊的牌子，選到的那一塊和下面的內容連在一起 */}
          <div className="flex gap-1.5 px-5 pt-1" role="tablist">
            {TABS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => openTab(id)}
                className="flex-1 h-11 cursor-pointer rounded-t-xl border-2 border-b-0 border-black font-black text-sm transition-colors"
                style={tab === id ? selectedStyle : { backgroundColor: '#fff', color: theme.dark }}
              >
                {label}
              </button>
            ))}
          </div>
        </header>

        {/* 每個分頁各自捲動，切換時位置不會亂掉；寫到一半的內容也不會不見 */}
        <div ref={recordRef} className={tab === 'record' ? 'flex-1 overflow-y-auto px-5 pt-4' : 'hidden'}>
          <FieldCalendar
            today={today}
            selected={selected}
            entries={entries}
            anchor={anchor}
            expanded={expanded}
            onSelect={openDay}
            onMove={setAnchor}
            onToggleExpanded={() => {
              if (expanded) setAnchor(selected); // 收起來時回到正在填寫的那七天
              setExpanded(!expanded);
            }}
            onBackToToday={() => openDay(today)}
          />
          {loadFailed && (
            <p role="alert" className="mt-3 text-sm font-black text-red-700">
              有些日子讀不到，請確認網路連線。
              <button type="button" onClick={() => setAttempt((n) => n + 1)} className="ml-1 underline underline-offset-4 cursor-pointer">再試一次</button>
            </p>
          )}
          <div className="mt-6">
            {selectedEntry === undefined ? (
              !loadFailed && <p className="text-center py-12 text-sm font-bold" style={{ color: theme.muted }}>翻開心田中…</p>
            ) : (
              <DayEditor
                key={selected}
                ref={editorRef}
                uid={uid}
                userName={userName}
                dateKey={selected}
                today={today}
                entry={selectedEntry}
                prompts={prompts}
                onSaved={handleSaved}
              />
            )}
          </div>
        </div>
        {opened.has('history') && (
          <div className={tab === 'history' ? 'flex-1 overflow-y-auto px-5 py-5' : 'hidden'}>
            <History uid={uid} userName={userName} onEdit={openDay} onVisibilityChange={handleVisibilityChange} />
          </div>
        )}
        {opened.has('garden') && (
          <div className={tab === 'garden' ? 'flex-1 overflow-y-auto px-5 py-5' : 'hidden'}>
            <Garden uid={uid} />
          </div>
        )}
      </div>

      {pendingLeave && (
        <ConfirmDialog
          title="還沒存檔"
          message={`${formatDay(selected)}的心田有還沒存的內容，離開後就不見了。`}
          confirmLabel="不存了"
          cancelLabel="繼續寫"
          onConfirm={() => {
            setPendingLeave(null);
            pendingLeave();
          }}
          onCancel={() => setPendingLeave(null)}
        />
      )}
    </div>
  );
}
