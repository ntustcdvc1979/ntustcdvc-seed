import React from 'react';
import { theme } from '../styles/theme';

/** 開關按鈕（role="switch"），開的時候是草綠色 */
export default function Switch({ checked, onChange, disabled = false, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="relative shrink-0 w-12 h-7 cursor-pointer rounded-full border-2 border-black transition-colors disabled:opacity-50 disabled:cursor-wait"
      style={{ backgroundColor: checked ? theme.green : '#e5e7eb' }}
    >
      <span
        className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white border-2 border-black transition-transform"
        style={{ transform: checked ? 'translateX(20px)' : 'translateX(0)' }}
      />
    </button>
  );
}
