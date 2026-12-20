import React from 'react';
import { selectedStyle, theme } from '../../styles/theme';
import { findEmotion } from '../../config/emotions';
import {
  addDays, dayOfMonth, firstOfMonth, formatDay, formatMonth, formatWeekday, monthWeeks, sevenDaysOf, weekdayChar,
} from '../../utils/dateKeys';

// 泥土裡的小石子，和種子插畫的盆土呼應
const SOIL_BACKGROUND = [
  'radial-gradient(circle at 12px 8px, #a98b6d 1.2px, transparent 1.6px)',
  'radial-gradient(circle at 34px 19px, #7a5b45 1.6px, transparent 2px)',
  'radial-gradient(circle at 51px 6px, #d8c3a5 1px, transparent 1.4px)',
].join(',');

/** 從土裡長出來的心情：半埋在土裡的種子，頭上兩片葉子 */
function Sprout({ entry }) {
  const mood = findEmotion(entry.emotion);
  return (
    <span className="absolute bottom-[25px] left-1/2 -translate-x-1/2 z-0 flex flex-col items-center" aria-hidden="true">
      <svg width="22" height="13" viewBox="0 0 22 13" className="-mb-[3px]">
        <g fill={theme.green} stroke={theme.dark} strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round">
          <path d="M11 12.5V7.5" fill="none" />
          <path d="M11 8C5.5 8.6 2.2 6 1.4 1.4 6.6 1 10 3.4 11 8Z" />
          <path d="M11 8c.4-3.8 3.4-6 9-5.6C19.4 6.6 16 8.8 11 8Z" />
        </g>
      </svg>
      {entry.drawing ? (
        <img src={entry.drawing} alt="" className="w-[30px] h-[30px] rounded-full border-2 border-black bg-white object-cover" />
      ) : (
        <span
          className="w-[30px] h-[30px] rounded-full border-2 border-black flex items-center justify-center text-[17px] leading-none"
          style={{ backgroundColor: mood?.color ?? '#c9a27a' }}
        >
          {mood?.emoji}
        </span>
      )}
    </span>
  );
}

function Day({ dateKey, entry, isSelected, isToday, isFuture, onSelect }) {
  const mood = entry && findEmotion(entry.emotion);
  const state = entry ? `已記錄${mood ? `，${mood.label}` : ''}` : '還沒記錄';
  return (
    <button
      type="button"
      onClick={() => onSelect(dateKey)}
      disabled={isFuture}
      aria-pressed={isSelected}
      aria-current={isToday ? 'date' : undefined}
      aria-label={`${formatDay(dateKey)}${formatWeekday(dateKey)}${isToday ? '（今天）' : ''}${isFuture ? '' : `，${state}`}`}
      className="relative h-[72px] flex items-end justify-center pb-[3px] cursor-pointer disabled:cursor-default rounded-xl focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-black"
    >
      {entry && <Sprout entry={entry} />}
      {/* 選到但還沒寫的日子：等著播種的位置 */}
      {!entry && isSelected && (
        <span className="absolute bottom-[34px] z-0 w-[26px] h-[26px] rounded-full border-2 border-dashed flex items-center justify-center text-base font-black leading-none" style={{ borderColor: theme.muted, color: theme.muted }} aria-hidden="true">
          +
        </span>
      )}
      <span
        className={`relative z-20 min-w-[26px] h-[22px] px-1 rounded-full flex items-center justify-center text-[13px] font-black tabular-nums border-2 ${isSelected ? 'border-black' : 'border-transparent'}`}
        style={isSelected ? selectedStyle : { color: isToday ? theme.yellow : isFuture ? '#93806f' : '#fff8e8' }}
      >
        {dayOfMonth(dateKey)}
      </span>
    </button>
  );
}

const navClass = 'w-10 h-10 flex items-center justify-center rounded-full border-2 border-black bg-white text-lg font-black leading-none cursor-pointer active:translate-y-0.5 transition-transform disabled:opacity-25 disabled:cursor-default';

/**
 * 心田的「田」：七天一壟土，寫過的日子會長出那天的心情。
 * 平常只顯示最近七天，展開後看得到整個月。
 */
export default function FieldCalendar({ today, selected, entries, anchor, expanded, onSelect, onMove, onToggleExpanded, onBackToToday }) {
  const weeks = expanded ? monthWeeks(anchor) : [sevenDaysOf(anchor, today)];
  const weekdays = expanded ? [...'日一二三四五六'] : weeks[0].map(weekdayChar);
  const previous = expanded ? firstOfMonth(anchor, -1) : addDays(anchor, -7);
  const next = expanded ? firstOfMonth(anchor, 1) : addDays(anchor, 7);
  const showsToday = weeks.flat().includes(today);

  return (
    <section aria-label="選擇日期">
      <div className="flex items-center justify-between mb-2">
        <button type="button" onClick={() => onMove(previous)} aria-label={expanded ? '上個月' : '更早七天'} className={navClass}>‹</button>
        <div className="flex items-center gap-1 whitespace-nowrap">
          <button
            type="button"
            onClick={onToggleExpanded}
            aria-expanded={expanded}
            className="h-10 px-2 rounded-full font-black text-base cursor-pointer flex items-center gap-1.5"
            style={{ color: theme.dark }}
          >
            {formatMonth(anchor)}
            <span className={`text-xs transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true">▼</span>
          </button>
          {(!showsToday || selected !== today) && (
            <button type="button" onClick={onBackToToday} aria-label="回到今天" className="h-9 px-3 rounded-full border-2 border-black bg-white text-xs font-black cursor-pointer" style={{ color: theme.dark }}>
              今天
            </button>
          )}
        </div>
        <button type="button" onClick={() => onMove(next)} disabled={expanded ? next > today : showsToday} aria-label={expanded ? '下個月' : '往後七天'} className={navClass}>›</button>
      </div>

      <div className="grid grid-cols-7 px-1 text-center text-xs font-black" style={{ color: theme.muted }} aria-hidden="true">
        {weekdays.map((w) => <span key={w}>{w}</span>)}
      </div>

      <div className="space-y-1">
        {weeks.map((week) => (
          <div key={week.find(Boolean)} className="relative isolate grid grid-cols-7 px-1">
            <div
              className="absolute inset-x-0 bottom-0 h-[30px] z-10 rounded-[14px] border-2 border-black pointer-events-none"
              style={{ backgroundColor: theme.soil, backgroundImage: SOIL_BACKGROUND, backgroundSize: '60px 26px' }}
            />
            {week.map((dateKey, i) => (dateKey ? (
              <Day
                key={dateKey}
                dateKey={dateKey}
                entry={entries[dateKey]}
                isSelected={dateKey === selected}
                isToday={dateKey === today}
                isFuture={dateKey > today}
                onSelect={onSelect}
              />
            ) : <span key={i} />))}
          </div>
        ))}
      </div>
    </section>
  );
}
