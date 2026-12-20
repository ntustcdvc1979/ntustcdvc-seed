import React, { useImperativeHandle, useRef, useState } from 'react';
import { selectedStyle, theme } from '../../styles/theme';
import { CUSTOM_EMOTION, EMOTIONS } from '../../config/emotions';
import { DRAWING_MAX_LENGTH, REFLECTION_MAX_LENGTH, saveJournalEntry } from '../../services/journal';
import { formatDay, formatWeekday, relativeDay } from '../../utils/dateKeys';
import DrawingPad from '../DrawingPad';

// 一次顯示幾個引導題目，按「換一批」輪到下一批
const PROMPTS_PER_PAGE = 3;

// 省思用的稿紙橫線；行高與橫線間距相同，字才會剛好寫在線上
const LINE_HEIGHT = 32;
const PAPER_STYLE = {
  lineHeight: `${LINE_HEIGHT}px`,
  backgroundColor: '#fff',
  backgroundImage: `linear-gradient(transparent ${LINE_HEIGHT - 1}px, #e8dfcd ${LINE_HEIGHT - 1}px)`,
  backgroundSize: `100% ${LINE_HEIGHT}px`,
  backgroundAttachment: 'local', // 橫線跟著文字一起捲動
  color: theme.dark,
};

const formFromEntry = (entry) => ({
  emotion: entry?.emotion ?? null,
  reflection: entry?.reflection ?? '',
  promptText: entry?.promptText ?? null,
  isPublic: entry?.isPublic === true,
});

/**
 * 填寫某一天的心田。父層用 key={dateKey} 換日期，每一天都是乾淨的表單。
 * @param {object|null} entry 這一天已存的紀錄；還沒寫過是 null
 * @param {(entry: object) => void} onSaved
 * @param ref isDirty() 是否有還沒存檔的內容
 */
export default function DayEditor({ uid, userName, dateKey, today, entry, prompts, onSaved, ref }) {
  const [draft, setDraft] = useState({}); // 只記使用者改過的欄位，其餘沿用已存的紀錄
  const [promptPage, setPromptPage] = useState(0);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null); // { type: 'ok' | 'error', text }
  const padRef = useRef(null);

  const saved = formFromEntry(entry);
  const { emotion, reflection, promptText, isPublic } = { ...saved, ...draft };
  const isToday = dateKey === today;
  const dayLabel = isToday ? '今天' : '這天';

  const change = (field, value) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
    setMessage(null);
  };

  useImperativeHandle(ref, () => ({
    isDirty: () => Object.keys(draft).some((field) => draft[field] !== saved[field]) || Boolean(padRef.current?.isDirty()),
  }));

  const promptPageCount = Math.ceil(prompts.length / PROMPTS_PER_PAGE);
  const visiblePrompts = prompts.slice(promptPage * PROMPTS_PER_PAGE, (promptPage + 1) * PROMPTS_PER_PAGE);

  const handleSave = async () => {
    const fail = (text) => setMessage({ type: 'error', text });
    const text = reflection.trim();
    let drawing = null;

    if (emotion === CUSTOM_EMOTION.id) {
      if (!padRef.current?.hasContent()) return fail('請先在畫板上畫下心情，或選一個貼圖');
      drawing = padRef.current.toDataURL();
      if (drawing.length > DRAWING_MAX_LENGTH) return fail('這張圖太複雜了，請簡化一點再試試');
    }
    if (!emotion && !text) return fail('選一個心情，或寫下一點省思吧');

    setSaving(true);
    setMessage(null);
    try {
      const result = await saveJournalEntry(
        uid, dateKey, { emotion, drawing, reflection: text, promptText, isPublic, authorName: userName }, !entry,
      );
      padRef.current?.markSaved();
      setDraft({});
      onSaved(result);
      const done = entry ? `${formatDay(dateKey)}的心田已更新` : `${formatDay(dateKey)}的心田種下了`;
      setMessage({ type: 'ok', text: isPublic ? `${done}，夥伴可以在心園看到` : done });
    } catch (err) {
      console.error('儲存心田失敗:', err);
      fail('儲存失敗，請確認網路連線後再試一次');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="flex items-baseline gap-2 mb-5">
        <h4 className="text-2xl font-black" style={{ color: theme.dark }}>{formatDay(dateKey)}</h4>
        <p className="text-sm font-bold" style={{ color: theme.muted }}>
          {formatWeekday(dateKey)}・{relativeDay(dateKey, today)}
        </p>
      </div>

      <div className="space-y-8">
        <section>
          <h5 className="text-base font-black mb-3" style={{ color: theme.dark }}>{dayLabel}的心情</h5>
          <div className="grid grid-cols-3 gap-x-2 gap-y-3">
            {EMOTIONS.map((e) => (
              <MoodSticker key={e.id} mood={e} selected={emotion === e.id} onClick={() => change('emotion', emotion === e.id ? null : e.id)} />
            ))}
          </div>
          <button
            type="button"
            onClick={() => change('emotion', emotion === CUSTOM_EMOTION.id ? null : CUSTOM_EMOTION.id)}
            aria-pressed={emotion === CUSTOM_EMOTION.id}
            className={`mt-3 w-full h-12 rounded-2xl border-2 border-black font-black text-sm cursor-pointer transition-colors ${emotion === CUSTOM_EMOTION.id ? '' : 'border-dashed'}`}
            style={emotion === CUSTOM_EMOTION.id ? selectedStyle : { color: theme.dark }}
          >
            {CUSTOM_EMOTION.emoji} {CUSTOM_EMOTION.label}
          </button>
          {emotion === CUSTOM_EMOTION.id && (
            <div className="mt-4">
              <DrawingPad ref={padRef} initialImage={entry?.emotion === CUSTOM_EMOTION.id ? entry.drawing : null} />
            </div>
          )}
        </section>

        <section>
          <h5 className="text-base font-black" style={{ color: theme.dark }}>{dayLabel}的省思</h5>
          <p className="text-sm font-bold mt-1 mb-3" style={{ color: theme.muted }}>{dayLabel}遇到了什麼樣的人事物？</p>

          {!promptText && prompts.length > 0 && (
            <div className="mb-3">
              <div className="flex justify-between items-center mb-1">
                <p className="text-xs font-black" style={{ color: theme.muted }}>不知道寫什麼？選一個題目</p>
                {promptPageCount > 1 && (
                  <button type="button" onClick={() => setPromptPage((p) => (p + 1) % promptPageCount)} className="h-9 px-2 -mr-2 text-xs font-black cursor-pointer underline underline-offset-4" style={{ color: theme.dark }}>
                    換一批
                  </button>
                )}
              </div>
              <ul className="rounded-2xl border-2 border-black bg-white divide-y-2 divide-[#eee5d3] overflow-hidden">
                {visiblePrompts.map((p) => (
                  <li key={p}>
                    <button type="button" onClick={() => change('promptText', p)} className="w-full text-left cursor-pointer text-sm font-bold leading-relaxed px-4 py-2.5 hover:bg-[#fff6dc] transition-colors" style={{ color: theme.dark }}>
                      {p}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-2xl border-2 border-black overflow-hidden focus-within:shadow-[3px_3px_0px_0px_rgba(26,26,26,1)] transition-shadow">
            {promptText && (
              <div className="flex items-start gap-2 pl-4 pr-1 py-1 border-b-2 border-black" style={{ backgroundColor: '#fff0c2' }}>
                <p className="flex-1 py-2 text-sm font-black leading-relaxed" style={{ color: theme.dark }}>{promptText}</p>
                <button type="button" onClick={() => change('promptText', null)} aria-label="不使用這個題目" className="w-10 h-10 shrink-0 text-sm font-black cursor-pointer" style={{ color: theme.muted }}>✕</button>
              </div>
            )}
            <textarea
              value={reflection}
              onChange={(e) => change('reflection', e.target.value.slice(0, REFLECTION_MAX_LENGTH))}
              rows={6}
              aria-label={`${dayLabel}的省思`}
              placeholder={promptText ? '試著回答上面的題目…' : '寫下你的體會…'}
              className="block w-full resize-y px-4 font-bold text-base focus:outline-none placeholder:text-[#9a8d7e]"
              style={PAPER_STYLE}
            />
          </div>
          <p className="text-right text-xs font-bold mt-1 tabular-nums" style={{ color: theme.muted }}>{reflection.length} / {REFLECTION_MAX_LENGTH}</p>
        </section>

        <section>
          <h5 className="text-base font-black mb-3" style={{ color: theme.dark }}>誰可以看到</h5>
          <div className="grid grid-cols-2 rounded-2xl border-2 border-black overflow-hidden bg-white" role="group" aria-label="誰可以看到">
            {[[false, '🔒 只有我'], [true, '🌻 公開到心園']].map(([value, label]) => (
              <button
                key={label}
                type="button"
                onClick={() => change('isPublic', value)}
                aria-pressed={isPublic === value}
                className={`h-12 cursor-pointer font-black text-sm transition-colors ${value ? 'border-l-2 border-black' : ''}`}
                style={isPublic === value ? selectedStyle : { color: theme.dark }}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="text-xs font-bold mt-2 leading-relaxed" style={{ color: theme.muted }}>
            {isPublic ? `登入的夥伴都能在心園看到，並顯示你的暱稱「${userName}」。` : '之後隨時可以改成公開。'}
          </p>
        </section>
      </div>

      {/* 存檔鈕固定在底部，不必捲到最下面 */}
      <div className="sticky bottom-0 z-30 -mx-5 px-5 pt-3 pb-5 mt-6 border-t-2 border-black" style={{ backgroundColor: theme.bg }}>
        {message && (
          <p role="status" className={`text-sm font-black mb-2 ${message.type === 'ok' ? 'text-[#4d6100]' : 'text-red-700'}`}>{message.text}</p>
        )}
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          style={{ backgroundColor: theme.green, color: theme.dark }}
          className="w-full h-14 cursor-pointer font-black text-lg rounded-2xl border-2 border-black shadow-[0_4px_0px_0px_rgba(26,26,26,1)] active:translate-y-1 active:shadow-none transition-all disabled:opacity-50 disabled:cursor-wait"
        >
          {saving ? '儲存中…' : `${entry ? '更新' : '種下'}${isToday ? '今天' : formatDay(dateKey)}的心田`}
        </button>
      </div>
    </div>
  );
}

function MoodSticker({ mood, selected, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`flex flex-col items-center gap-1.5 cursor-pointer rounded-2xl border-2 pt-2 pb-2 px-1 transition-all ${selected ? 'border-black shadow-[3px_3px_0px_0px_rgba(26,26,26,1)]' : 'border-transparent hover:bg-[#fff6dc]'}`}
      style={selected ? selectedStyle : undefined}
    >
      <span className="w-14 h-14 text-3xl rounded-full border-2 border-black flex items-center justify-center" style={{ backgroundColor: mood.color }}>
        {mood.image ? <img src={mood.image} alt="" className="w-full h-full object-contain rounded-full" /> : mood.emoji}
      </span>
      <span className="text-[13px] font-black leading-tight text-center text-balance" style={{ color: theme.dark }}>{mood.label}</span>
    </button>
  );
}
