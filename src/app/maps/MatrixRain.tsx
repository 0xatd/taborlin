'use client';

import { useEffect, useRef } from 'react';

const GLYPHS =
  'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝアイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン0123456789';

const FONT_STACK =
  '"Noto Sans Mono CJK JP","Noto Sans CJK JP","Noto Sans JP","MS Gothic","Yu Gothic","Hiragino Kaku Gothic ProN","WenQuanYi Micro Hei Mono",ui-monospace,monospace';

const HEAD = '#f0f9ff';
const TRAIL = '#38bdf8';
const GLOW = '#7dd3fc';
const VOID = '#000000';

const FONT_WEIGHT = 600;
const COL_GAP = 8;
const ROW_GAP = 6;
const SPEED_MIN = 4.4;
const SPEED_SPAN = 3.1;

type Column = {
  y: number;
  speed: number;
  length: number;
  glyphs: string[];
  mutateIn: number;
};

function pickGlyph() {
  return GLYPHS[Math.floor(Math.random() * GLYPHS.length)] ?? '0';
}

function makeGlyphs(length: number) {
  return Array.from({ length }, pickGlyph);
}

function fontSizeFor(width: number) {
  return width < 640 ? 20 : 22;
}

export function MatrixRain() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let disposed = false;
    let frame = 0;
    let last = 0;
    let dpr = 1;
    let width = 0;
    let height = 0;
    let fontSize = 22;
    let rowHeight = 28;
    let colWidth = 30;
    let glyphWidth = 22;
    let columns: Column[] = [];

    const snap = (value: number) => Math.round(value * dpr);

    const applyFont = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.font = `${FONT_WEIGHT} ${Math.round(fontSize * dpr)}px ${FONT_STACK}`;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
    };

    const resetColumn = (column: Column, scatter: boolean) => {
      const rows = height / rowHeight;
      column.length = 20 + Math.floor(Math.random() * 16);
      column.speed = SPEED_MIN + Math.random() * SPEED_SPAN;
      column.glyphs = makeGlyphs(column.length + 2);
      column.mutateIn = 0.28 + Math.random() * 0.9;
      column.y = scatter ? Math.random() * (rows + column.length) - column.length : -Math.random() * 16;
    };

    const resize = () => {
      dpr = Math.max(1, window.devicePixelRatio || 1);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      fontSize = fontSizeFor(width);
      rowHeight = fontSize + ROW_GAP;
      applyFont();
      glyphWidth = Math.max(fontSize, Math.ceil(ctx.measureText('ア').width / dpr));
      colWidth = glyphWidth + COL_GAP;
      const count = Math.ceil(width / colWidth) + 1;
      columns = Array.from({ length: count }, () => {
        const column: Column = { y: 0, speed: SPEED_MIN, length: 24, glyphs: [], mutateIn: 0.5 };
        resetColumn(column, true);
        return column;
      });
      ctx.fillStyle = VOID;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    };

    const mutateColumn = (column: Column, dt: number) => {
      column.mutateIn -= dt;
      if (column.mutateIn > 0) return;
      const slot = Math.floor(Math.random() * column.glyphs.length);
      column.glyphs[slot] = pickGlyph();
      column.mutateIn = 0.32 + Math.random() * 0.95;
    };

    const drawColumn = (column: Column, index: number) => {
      const cellX = index * colWidth + (colWidth - glyphWidth) / 2;

      for (let t = column.length; t >= 0; t -= 1) {
        const y = (column.y - t) * rowHeight;
        if (y < -rowHeight || y > height + rowHeight) continue;
        const glyph = column.glyphs[t % column.glyphs.length] ?? '0';
        const x = snap(cellX);
        const py = snap(y);
        if (t === 0) {
          ctx.shadowColor = GLOW;
          ctx.shadowBlur = 5 * dpr;
          ctx.fillStyle = HEAD;
          ctx.globalAlpha = 1;
          ctx.fillText(glyph, x, py);
        } else {
          const fade = 1 - t / column.length;
          ctx.shadowColor = GLOW;
          ctx.shadowBlur = fade > 0.72 ? 2 * dpr : 0;
          ctx.fillStyle = TRAIL;
          ctx.globalAlpha = 0.16 + fade * 0.84;
          ctx.fillText(glyph, x, py);
        }
      }
      ctx.globalAlpha = 1;
    };

    const paint = (dt: number) => {
      applyFont();
      ctx.shadowBlur = 0;
      ctx.fillStyle = VOID;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const rows = height / rowHeight;
      const advance = dt > 0;
      for (let i = 0; i < columns.length; i += 1) {
        const column = columns[i];
        if (advance) mutateColumn(column, dt);
        drawColumn(column, i);
        if (!advance) continue;
        column.y += column.speed * dt;
        if (column.y - column.length > rows + 1) resetColumn(column, false);
      }
      ctx.shadowBlur = 0;
    };

    resize();
    paint(0);
    void document.fonts?.ready.then(() => {
      if (disposed) return;
      resize();
      paint(0);
    });

    if (!reduceMotion) {
      const tick = (now: number) => {
        if (!last) last = now;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        paint(dt);
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }

    const onResize = () => {
      resize();
      paint(0);
    };

    window.addEventListener('resize', onResize);
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return <canvas ref={canvasRef} className="maps-rain" aria-hidden="true" />;
}
