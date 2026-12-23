'use client';

import { useEffect, useRef } from 'react';

const KATAKANA = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝｦｧｨｩｪｫｬｭｮｯｰ';
const DIGITS = '0123456789';
const SYMBOLS = ':.=*+-<>|';
const KATAKANA_SET = new Set(KATAKANA);

const FONT_STACK =
  '"Noto Sans Mono CJK JP","Noto Sans CJK JP","Noto Sans JP","MS Gothic","Yu Gothic","Hiragino Kaku Gothic ProN","WenQuanYi Micro Hei Mono",ui-monospace,monospace';

const HEAD = '#f0f9ff';
const TRAIL = '#38bdf8';
const GLOW = '#7dd3fc';
const VOID = '#000000';

const FONT_WEIGHT = 600;
const COL_GAP = 6;
const ROW_GAP = 5;
const FADE_CUTOFF = 0.08;

type Cell = {
  glyph: string;
  brightness: number;
  head: boolean;
};

type Stream = {
  row: number;
  accum: number;
  speed: number;
};

type Column = {
  cells: Cell[];
  streams: Stream[];
  foreground: boolean;
  fadeTau: number;
  spawnIn: number;
  mutateIn: number;
};

function pickGlyph() {
  const roll = Math.random();
  if (roll < 0.78) return KATAKANA[Math.floor(Math.random() * KATAKANA.length)] ?? 'ｱ';
  if (roll < 0.94) return DIGITS[Math.floor(Math.random() * DIGITS.length)] ?? '0';
  return SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)] ?? ':';
}

function fontSizeFor(width: number) {
  return width < 640 ? 20 : 22;
}

function makeCell(): Cell {
  return { glyph: pickGlyph(), brightness: 0, head: false };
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
    let rowHeight = 27;
    let colWidth = 18;
    let glyphWidth = 12;
    let rowCount = 0;
    let columns: Column[] = [];

    const snap = (value: number) => Math.round(value * dpr);

    const applyFont = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.font = `${FONT_WEIGHT} ${Math.round(fontSize * dpr)}px ${FONT_STACK}`;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
    };

    const speedFor = (foreground: boolean) =>
      foreground ? 12.4 + Math.random() * 3.2 : 9.6 + Math.random() * 2.4;

    const spawnStream = (column: Column, row: number) => {
      column.streams.push({
        row,
        accum: Math.random(),
        speed: speedFor(column.foreground),
      });
    };

    const lightCell = (column: Column, row: number) => {
      if (row < 0 || row >= column.cells.length) return;
      const cell = column.cells[row];
      cell.glyph = pickGlyph();
      cell.brightness = 1;
      cell.head = true;
    };

    const seedColumn = (column: Column) => {
      if (Math.random() < 0.18) return;
      const start = Math.floor(Math.random() * (rowCount + 10)) - 6;
      spawnStream(column, start);
      const trail = Math.floor(rowCount * (0.5 + Math.random() * 0.5));
      for (let t = 0; t < trail; t += 1) {
        const row = start - t;
        if (row < 0 || row >= rowCount) continue;
        const cell = column.cells[row];
        cell.glyph = pickGlyph();
        cell.brightness = Math.max(cell.brightness, Math.exp(-t / (trail * 0.38)));
        cell.head = t === 0;
      }
      if (Math.random() > 0.62 && start > rowCount * 0.45) {
        const older = start - Math.floor(rowCount * (0.45 + Math.random() * 0.3));
        spawnStream(column, older);
      }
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
      glyphWidth = Math.max(10, Math.ceil(ctx.measureText('ｱ').width / dpr));
      colWidth = glyphWidth + COL_GAP;
      rowCount = Math.ceil(height / rowHeight) + 1;
      const count = Math.ceil(width / colWidth) + 1;
      columns = Array.from({ length: count }, () => {
        const foreground = Math.random() > 0.38;
        const column: Column = {
          cells: Array.from({ length: rowCount }, makeCell),
          streams: [],
          foreground,
          fadeTau: foreground ? 0.88 + Math.random() * 0.38 : 1.05 + Math.random() * 0.4,
          spawnIn: Math.random() * 1.4,
          mutateIn: 0.35 + Math.random() * 0.8,
        };
        seedColumn(column);
        return column;
      });
      ctx.fillStyle = VOID;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    };

    const stepColumn = (column: Column, dt: number) => {
      for (const cell of column.cells) {
        if (cell.brightness <= 0) continue;
        cell.brightness *= Math.exp(-dt / column.fadeTau);
        if (cell.brightness < FADE_CUTOFF) {
          cell.brightness = 0;
          cell.head = false;
        }
      }

      for (const stream of column.streams) {
        stream.accum += stream.speed * dt;
        while (stream.accum >= 1) {
          stream.accum -= 1;
          if (stream.row >= 0 && stream.row < column.cells.length) {
            column.cells[stream.row].head = false;
          }
          stream.row += 1;
          lightCell(column, stream.row);
        }
      }
      column.streams = column.streams.filter((stream) => stream.row < rowCount);

      column.spawnIn -= dt;
      const lastHead = column.streams.reduce((max, stream) => Math.max(max, stream.row), -rowCount);
      const canOverlap = lastHead > Math.max(8, Math.floor(rowCount * 0.55));
      if (column.spawnIn <= 0 && (column.streams.length === 0 || canOverlap)) {
        spawnStream(column, -Math.floor(Math.random() * 3));
        column.spawnIn = column.foreground ? 1.05 + Math.random() * 1.4 : 1.35 + Math.random() * 1.7;
      }

      column.mutateIn -= dt;
      if (column.mutateIn <= 0) {
        const lit = column.cells.filter((cell) => cell.brightness > 0.12 && !cell.head);
        if (lit.length > 0) {
          const cell = lit[Math.floor(Math.random() * lit.length)];
          cell.glyph = pickGlyph();
        }
        column.mutateIn = 0.32 + Math.random() * 0.75;
      }
    };

    const drawGlyph = (glyph: string, x: number, y: number) => {
      if (!KATAKANA_SET.has(glyph)) {
        ctx.fillText(glyph, x, y);
        return;
      }
      ctx.save();
      ctx.translate(x + Math.round(glyphWidth * dpr), y);
      ctx.scale(-1, 1);
      ctx.fillText(glyph, 0, 0);
      ctx.restore();
    };

    const paint = (dt: number) => {
      applyFont();
      ctx.shadowBlur = 0;
      ctx.fillStyle = VOID;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const advance = dt > 0;
      for (let i = 0; i < columns.length; i += 1) {
        const column = columns[i];
        if (advance) stepColumn(column, dt);
        const cellX = i * colWidth + (colWidth - glyphWidth) / 2;
        const x = snap(cellX);
        const dim = column.foreground ? 1 : 0.62;

        for (let row = 0; row < column.cells.length; row += 1) {
          const cell = column.cells[row];
          if (cell.brightness <= 0) continue;
          const y = snap(row * rowHeight);
          if (cell.head && cell.brightness > 0.82) {
            ctx.shadowColor = GLOW;
            ctx.shadowBlur = 5 * dpr;
            ctx.fillStyle = HEAD;
            ctx.globalAlpha = dim;
            drawGlyph(cell.glyph, x, y);
          } else {
            ctx.shadowColor = GLOW;
            ctx.shadowBlur = cell.brightness > 0.7 ? 2 * dpr : 0;
            ctx.fillStyle = TRAIL;
            ctx.globalAlpha = (0.03 + cell.brightness * 0.78) * dim;
            drawGlyph(cell.glyph, x, y);
          }
        }
      }
      ctx.globalAlpha = 1;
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
