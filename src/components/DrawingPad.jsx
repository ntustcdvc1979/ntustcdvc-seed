import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { selectedStyle, theme } from '../styles/theme';

// 畫布實際解析度；存檔的圖就是這個大小，線條簡單的圖約 10~40KB
const SIZE = 256;
const COLORS = ['#1a1a1a', '#ff5252', '#f5be30', '#bad32d', '#4a90e2', '#a78bfa'];
const BRUSHES = [
  { label: '細', width: 4 },
  { label: '粗', width: 10 },
];
const MAX_UNDO = 20;
const BACKGROUND = '#ffffff';

const toolClass = 'cursor-pointer h-8 px-3 rounded-full border-2 border-black font-black text-xs transition-all';
const toolStyle = (active) => (active ? selectedStyle : { backgroundColor: '#fff', color: theme.dark });

/**
 * 「自己畫」的畫板，手機手指與電腦滑鼠都能畫。
 * 透過 ref 取得：toDataURL() 匯出 PNG、hasContent() 是否有畫任何東西、
 * isDirty() 是否有還沒存檔的筆跡、markSaved() 存檔後呼叫。
 */
export default function DrawingPad({ initialImage, ref }) {
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef(null);
  const undoStack = useRef([]);
  const hasContentRef = useRef(Boolean(initialImage));
  const dirtyRef = useRef(false);
  const [color, setColor] = useState(COLORS[0]);
  const [brush, setBrush] = useState(BRUSHES[0].width);
  const [erasing, setErasing] = useState(false);
  const [canUndo, setCanUndo] = useState(false);

  useEffect(() => {
    const ctx = canvasRef.current.getContext('2d');
    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(0, 0, SIZE, SIZE);
    if (!initialImage) return;
    // 編輯已經畫過的圖：在原本的圖上繼續畫
    const img = new Image();
    img.onload = () => ctx.drawImage(img, 0, 0, SIZE, SIZE);
    img.src = initialImage;
  }, [initialImage]);

  useImperativeHandle(ref, () => ({
    toDataURL: () => canvasRef.current.toDataURL('image/png'),
    hasContent: () => hasContentRef.current,
    isDirty: () => dirtyRef.current,
    markSaved: () => { dirtyRef.current = false; },
  }), []);

  const ctx = () => canvasRef.current.getContext('2d');

  // 畫布在畫面上會被縮放，要把手指位置換算回 256×256 的座標
  const toCanvasPoint = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * SIZE) / rect.width,
      y: ((e.clientY - rect.top) * SIZE) / rect.height,
    };
  };

  const saveUndo = () => {
    undoStack.current.push({ image: ctx().getImageData(0, 0, SIZE, SIZE), hasContent: hasContentRef.current });
    if (undoStack.current.length > MAX_UNDO) undoStack.current.shift();
    setCanUndo(true);
    dirtyRef.current = true; // 每次下筆或清空之前都會經過這裡
  };

  const strokeTo = (to) => {
    const c = ctx();
    const from = lastPointRef.current || to;
    c.strokeStyle = erasing ? BACKGROUND : color;
    c.lineWidth = erasing ? brush * 2 : brush;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(from.x, from.y);
    // 起點與終點相同時稍微偏移，點一下也能畫出圓點
    c.lineTo(to.x + (from === to ? 0.01 : 0), to.y);
    c.stroke();
    lastPointRef.current = to;
    if (!erasing) hasContentRef.current = true;
  };

  const handlePointerDown = (e) => {
    e.preventDefault();
    canvasRef.current.setPointerCapture(e.pointerId);
    saveUndo();
    drawingRef.current = true;
    lastPointRef.current = null;
    strokeTo(toCanvasPoint(e));
  };

  const handlePointerMove = (e) => {
    if (!drawingRef.current) return;
    strokeTo(toCanvasPoint(e));
  };

  const stopDrawing = () => {
    drawingRef.current = false;
    lastPointRef.current = null;
  };

  const undo = () => {
    const previous = undoStack.current.pop();
    if (!previous) return;
    ctx().putImageData(previous.image, 0, 0);
    hasContentRef.current = previous.hasContent;
    setCanUndo(undoStack.current.length > 0);
  };

  const clear = () => {
    saveUndo();
    const c = ctx();
    c.fillStyle = BACKGROUND;
    c.fillRect(0, 0, SIZE, SIZE);
    hasContentRef.current = false;
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <canvas
        ref={canvasRef}
        width={SIZE}
        height={SIZE}
        aria-label="畫下這一天的心情"
        className="w-full max-w-[256px] aspect-square rounded-2xl border-4 border-black bg-white touch-none cursor-crosshair"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={stopDrawing}
        onPointerCancel={stopDrawing}
        onPointerLeave={stopDrawing}
      />

      <div className="flex gap-2" role="group" aria-label="顏色">
        {COLORS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => { setColor(c); setErasing(false); }}
            aria-label={`顏色 ${c}`}
            aria-pressed={!erasing && color === c}
            className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${!erasing && color === c ? 'border-black scale-125' : 'border-gray-300'}`}
            style={{ backgroundColor: c }}
          />
        ))}
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        {BRUSHES.map((b) => (
          <button key={b.width} type="button" onClick={() => setBrush(b.width)} className={toolClass} style={toolStyle(brush === b.width)}>
            {b.label}
          </button>
        ))}
        <button type="button" onClick={() => setErasing((v) => !v)} className={toolClass} style={toolStyle(erasing)}>橡皮擦</button>
        <button type="button" onClick={undo} disabled={!canUndo} className={`${toolClass} disabled:opacity-30 disabled:cursor-not-allowed`} style={toolStyle(false)}>↩ 復原</button>
        <button type="button" onClick={clear} className={toolClass} style={toolStyle(false)}>清空</button>
      </div>
    </div>
  );
}
