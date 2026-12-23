'use client';

import { useEffect, useRef } from 'react';

const GLYPHS = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄ0123456789<>/maps';

export function MatrixRain() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    let columns = 0;
    let drops: number[] = [];
    let speeds: number[] = [];
    const fontSize = 15;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.round(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.round(window.innerHeight * dpr));
      canvas.style.width = window.innerWidth + 'px';
      canvas.style.height = window.innerHeight + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      columns = Math.ceil(window.innerWidth / fontSize);
      drops = Array.from({ length: columns }, () => Math.random() * -40);
      speeds = Array.from({ length: columns }, () => 0.35 + Math.random() * 0.55);
      ctx.fillStyle = '#05080d';
      ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
    };

    const paint = (advance: boolean) => {
      ctx.fillStyle = 'rgba(5, 8, 13, 0.16)';
      ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
      ctx.font = fontSize + 'px ui-monospace, SFMono-Regular, Menlo, monospace';
      for (let i = 0; i < columns; i += 1) {
        const glyph = GLYPHS[Math.floor(Math.random() * GLYPHS.length)] ?? '0';
        const x = i * fontSize;
        const y = drops[i] * fontSize;
        const bright = i % 5 === 0;
        ctx.fillStyle = bright ? 'rgba(56, 189, 248, 0.42)' : 'rgba(34, 211, 238, 0.28)';
        ctx.fillText(glyph, x, y);
        if (advance) {
          drops[i] += speeds[i];
          if (y > window.innerHeight && Math.random() > 0.975) drops[i] = Math.random() * -20;
        }
      }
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

    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="maps-rain" aria-hidden="true" />;
}
