'use client';

import { useEffect, useRef } from 'react';

const GLYPHS =
  'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789';

const FONT_STACK =
  '"Noto Sans Mono CJK JP","Noto Sans CJK JP","MS Gothic","Yu Gothic","Hiragino Kaku Gothic ProN","WenQuanYi Micro Hei Mono",ui-monospace,monospace';

const HEAD = '#f0f9ff';
const TRAIL = '#38bdf8';
const GLOW = '#7dd3fc';
const VOID = '#000000';

type Column = {
  y: number;
  speed: number;
  length: number;
  glyphs: string[];
};

function pickGlyph() {
  return GLYPHS[Math.floor(Math.random() * GLYPHS.length)] ?? '0';
}

function makeGlyphs(length: number) {
  return Array.from({ length }, pickGlyph);
}

export function MatrixRain() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    let width = 0;
    let height = 0;
    let fontSize = 16;
    let colWidth = 16;
    let columns: Column[] = [];

    const resetColumn = (column: Column, scatter: boolean) => {
      const rows = height / fontSize;
      column.length = 16 + Math.floor(Math.random() * 18);
      column.speed = 0.42 + Math.random() * 0.7;
      column.glyphs = makeGlyphs(column.length + 2);
      column.y = scatter ? Math.random() * (rows + column.length) - column.length : -Math.random() * 18;
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fontSize = width < 640 ? 13 : 16;
      ctx.font = `600 ${fontSize}px ${FONT_STACK}`;
      colWidth = Math.max(11, Math.ceil(ctx.measureText('ｱ').width) + 1);
      const count = Math.ceil(width / colWidth) + 1;
      columns = Array.from({ length: count }, () => {
        const column: Column = { y: 0, speed: 1, length: 20, glyphs: [] };
        resetColumn(column, true);
        return column;
      });
      ctx.fillStyle = VOID;
      ctx.fillRect(0, 0, width, height);
    };

    const drawColumn = (column: Column, index: number, flicker: boolean) => {
      const x = index * colWidth;
      if (flicker && Math.random() > 0.82) {
        const slot = Math.floor(Math.random() * column.glyphs.length);
        column.glyphs[slot] = pickGlyph();
      }

      for (let t = column.length; t >= 0; t -= 1) {
        const y = (column.y - t) * fontSize;
        if (y < -fontSize || y > height + fontSize) continue;
        const glyph = column.glyphs[t % column.glyphs.length] ?? '0';
        if (t === 0) {
          ctx.shadowColor = GLOW;
          ctx.shadowBlur = 14;
          ctx.fillStyle = HEAD;
          ctx.globalAlpha = 1;
          ctx.fillText(glyph, x, y);
        } else {
          const fade = 1 - t / column.length;
          ctx.shadowColor = GLOW;
          ctx.shadowBlur = 3 + fade * 9;
          ctx.fillStyle = TRAIL;
          ctx.globalAlpha = 0.18 + fade * 0.82;
          ctx.fillText(glyph, x, y);
        }
      }
      ctx.globalAlpha = 1;
    };

    const paint = (advance: boolean) => {
      ctx.shadowBlur = 0;
      ctx.fillStyle = VOID;
      ctx.fillRect(0, 0, width, height);
      ctx.font = `600 ${fontSize}px ${FONT_STACK}`;
      ctx.textBaseline = 'top';

      const rows = height / fontSize;
      for (let i = 0; i < columns.length; i += 1) {
        const column = columns[i];
        drawColumn(column, i, advance);
        if (!advance) continue;
        column.y += column.speed;
        if (column.y - column.length > rows + 1) resetColumn(column, false);
      }
      ctx.shadowBlur = 0;
    };

    resize();
    paint(false);
    if (!reduceMotion) {
      const tick = () => {
        paint(true);
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }

    const onResize = () => {
      resize();
      paint(false);
    };

    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return <canvas ref={canvasRef} className="maps-rain" aria-hidden="true" />;
}
