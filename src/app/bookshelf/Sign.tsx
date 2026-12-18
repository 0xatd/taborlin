import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from 'react';

import { makeSigns } from './neon/catalog';
import { Picker } from './neon/Picker';

// Original tube drawings. The first stroke forms a continuous silhouette between signs.
export const signs = makeSigns([
  {
    name: 'House Stark · Direwolf',
    color: '#ffac4d',
    line: 'M25 113 39 93 23 99 43 74 29 77 53 53 44 52 68 37 73 13 91 31 107 32 119 43 153 50 143 65 111 65 126 73 144 72 129 84 104 81 86 89 74 109 69 98 51 114 55 101Z',
    detail:
      'M82 28 81 42 91 39 M98 47 112 49 103 54Z M144 52 141 59 150 56 M67 56 48 76 72 68 53 92 84 76 93 66 M119 65 123 69 126 65 M133 65 136 70 138 65',
  },
  {
    name: 'Red Rising · Darrow’s slingBlade',
    color: '#ff4e31',
    line: 'M40 90 55 75C34 14 109 -11 149 38 114 14 69 40 73 70L87 85 77 93 62 84 50 99Z',
    detail: 'M42 91 26 106 34 114 50 97 M31 102 38 109 M36 97 43 104 M53 75 63 84 M65 41Q76 20 103 18',
  },
  {
    name: 'Hogwarts · The winged key',
    color: '#ffd06a',
    line: 'M81 53Q64 16 11 17Q16 33 40 39L20 36Q34 53 57 55L39 56Q53 70 80 65Q89 73 98 65Q125 70 141 56L123 55Q147 53 160 36L140 39Q164 33 169 17Q116 16 99 53Q90 42 81 53Z',
    detail:
      'M83 59A7 7 0 1 1 97 59A7 7 0 0 1 83 59 M86 70V109H104V102H96V97H105V90H94V70 M38 30Q59 35 68 49 M142 30Q121 35 112 49',
  },
  {
    name: 'House Martell · Sun and spear',
    color: '#ff8234',
    line: 'M56 94 64 82 43 85 53 70 31 64 52 55 39 38 61 42 58 21 76 34 84 11 94 31 112 16 109 39 130 32 121 50 144 55 123 65 140 81 117 78 121 101 104 88 96 110 86 90 68 106 70 91Z',
    detail:
      'M22 109 129 31 127 24 157 14 138 42 133 36 26 115Z M70 75A24 24 0 0 1 105 43 M109 53A24 24 0 0 1 78 81',
  },
  {
    name: 'The Kingkiller Chronicle · Talent pipes of the Eolian',
    color: '#ffce8b',
    line: 'M42 24H138V64H122V72H106V81H90V90H74V99H58V109H42Z',
    detail:
      'M58 25V106 M74 25V96 M90 25V86 M106 25V78 M122 25V69 M38 39H142V48H38Z M28 36V56L18 59V53L28 51 M151 77V97L141 100V94L151 92 M151 77Q161 78 161 87',
  },
  {
    name: 'Dune · The two moons of Arrakis',
    color: '#ff9751',
    line: 'M13 93Q49 52 88 71T166 78Q143 80 108 95T13 93Z',
    detail:
      'M64 61A32 32 0 1 1 125 75 M25 83Q52 71 85 87 M91 71Q126 43 166 78 M41 36A9 9 0 1 1 59 36A9 9 0 1 1 41 36 M142 24V36 M136 30H148 M19 100Q59 114 104 102',
  },
  {
    name: 'House Greyjoy · The golden kraken',
    color: '#ffba45',
    line: 'M83 65C52 28 79 12 90 10 101 12 128 28 97 65Q109 78 97 87H83Q71 78 83 65Z',
    detail:
      'M81 67C52 72 64 30 38 34S30 58 39 46 M78 77C49 89 44 50 26 65S32 93 37 79 M84 86C66 83 53 113 69 113S80 100 73 103 M98 67C128 72 116 30 142 34S150 58 141 46 M102 77C131 89 136 50 154 65S148 93 143 79 M96 86C114 83 127 113 111 113S100 100 107 103 M88 89Q90 106 84 112 M93 90Q102 103 95 114',
  },
  {
    name: 'The Wheel of Time · The Great Serpent',
    color: '#81e6d5',
    line: 'M52 63A38 38 0 1 1 128 63A38 38 0 1 1 52 63Z',
    detail:
      'M90 25V63L119.7 39.3 M127 71.4 90 63 106.5 97.2 M73.5 97.2 90 63 53 71.4 M90 63 60.3 39.3 M84 63A6 6 0 1 0 96 63A6 6 0 1 0 84 63 M45 47C55 7 110 1 131 34Q158 80 114 106Q64 131 42 75L33 69 38 48 48 62 45 73Q63 112 101 105',
  },
  {
    name: 'The open book',
    color: '#ffae3d',
    line: 'M12 94 37 59Q67 54 90 78Q113 54 143 59L168 94Q122 87 97 107H83Q58 87 12 94Z',
    detail:
      'M90 78V97 M25 82Q62 77 83 96 M155 82Q118 77 97 96 M82 9Q81 27 64 29Q81 31 82 49Q83 31 100 29Q83 27 82 9 M115 28Q114 39 104 40Q114 41 115 52Q116 41 126 40Q116 39 115 28',
  },
  {
    name: 'Ender’s Game · The enemy’s gate is down',
    color: '#70e4ff',
    line: 'M24 35H69V10H111V35H156L90 114Z',
    detail:
      'M60 51H81V22M99 22V51H120L90 88L70 64M90 40V73 M25 70V94H54M155 70V94H126 M38 9V24M31 16H45M140 14V24M135 19H145',
  },
  {
    name: 'Dungeon Crawler Carl · Royal heart boxers',
    color: '#ff764b',
    line: 'M39 43H141L151 110H102L90 83L78 110H29Z',
    detail:
      'M38 54H142M65 32L58 10L77 21L90 5L103 21L122 10L115 32Z M60 92C28 70 55 61 60 74C67 59 91 72 60 92Z M119 92C87 70 114 61 119 74C126 59 150 72 119 92Z',
  },
  {
    name: 'King Arthur · The sword in the stone',
    color: '#ffc566',
    line: 'M20 108L38 79L64 69L82 74V44L56 48L53 39L84 32V17L79 13L89 4L100 13L95 17V32L127 39L124 48L98 44V74L125 69L144 78L161 108Z',
    detail:
      'M90 48V82L77 93L86 108M88 83L108 87L118 101M81 73L62 92L51 90M25 22V44M14 33H36M151 20V34M144 27H158',
  },
  {
    name: 'The Count of Monte Cristo · Château d’If',
    color: '#f39e5a',
    line: 'M13 96L34 76L46 72V36H41V21H50V28H59V21H69V36H64V56H110V36H104V21H114V28H123V21H132V36H128V70L142 75L166 96Z',
    detail:
      'M80 93V77A9 9 0 0 1 98 77V93M54 44V51M119 44V51M79 56V41H96V56M88 41V9L104 16L88 23M15 107Q36 99 56 107T96 107T136 107T166 107',
  },
  {
    name: 'Raven’s Shadow · Blood Song',
    color: '#ff6046',
    line: 'M90 7Q79 26 59 52C12 125 165 135 121 52Z',
    detail:
      'M80 87V54L104 46V81Q92 93 90 82Q90 75 104 76M80 82Q65 81 67 89Q70 98 80 87M80 61L104 53M33 40Q11 67 34 95M147 40Q169 67 146 95M40 54Q30 68 41 82M140 54Q150 68 139 82',
  },
  {
    name: 'Tarzan · The jungle knife',
    color: '#9ee3a2',
    line: 'M23 108Q77 94 105 49L119 64Q83 109 23 108Z',
    detail:
      'M96 43L127 74M112 54L147 15L157 25L118 61M125 40L134 48M134 31L143 39M142 22L151 30M67 9Q91 32 66 49T56 89M72 29Q34 35 29 10Q57 5 72 29ZM67 48Q91 43 95 22Q71 24 67 48ZM54 65Q26 69 24 46Q49 43 54 65Z',
  },
  {
    name: 'The First Law · Nine marks',
    color: '#ff9952',
    line: 'M28 109L45 33L49 30L38 105Z',
    detail:
      'M52 107L68 25L73 21L62 102Z M77 107L91 26L97 24L86 101Z M102 103L118 28L122 25L111 97Z M129 103L144 33L149 30L139 98Z M18 87L155 60 M20 76L158 50 M26 64L159 38 M33 53L157 28',
  },
]);

const sampleCount = 96;
function sample(line: string) {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', line);
  const length = path.getTotalLength();
  return Array.from({ length: sampleCount }, (_, i) => path.getPointAtLength((i / sampleCount) * length));
}

// Match points around the contour, so a shape changes without a jump at the path seam.
function winding(points: DOMPoint[]) {
  return points.reduce((area, point, i) => {
    const next = points[(i + 1) % points.length];
    return area + point.x * next.y - point.y * next.x;
  }, 0);
}

function fit(a: DOMPoint[], b: DOMPoint[]) {
  if (winding(a) * winding(b) < 0) b.reverse();
  let best = Infinity;
  let offset = 0;
  for (let j = 0; j < b.length; j++) {
    let score = 0;
    for (let i = 0; i < a.length; i++) {
      const q = b[(i + j) % b.length];
      score += (a[i].x - q.x) ** 2 + (a[i].y - q.y) ** 2;
    }
    if (score < best) {
      best = score;
      offset = j;
    }
  }
  return [...b.slice(offset), ...b.slice(0, offset)];
}

function Tube({ index, still }: { index: number; still: boolean }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const outline = useRef<SVGPathElement>(null);
  const detail = useRef<SVGPathElement>(null);
  const previous = useRef(index);
  const [initial] = useState(index);

  useEffect(() => {
    const path = outline.current!;
    const strokes = detail.current!;
    const from = signs[previous.current];
    const to = signs[index];
    previous.current = index;
    if (to === from || still) {
      path.setAttribute('d', to.line);
      strokes.setAttribute('d', to.detail);
      strokes.style.opacity = '1';
      return;
    }
    // On a second tap, start from the visible tubing even mid-transition.
    const a = sample(path.getAttribute('d') || from.line);
    const oldDetail = strokes.getAttribute('d') || from.detail;
    const opacity = Number(strokes.style.opacity || 1);
    const b = fit(a, sample(to.line));
    const start = performance.now();
    let frame = 0;
    function tick(time: number) {
      const t = Math.min(1, Math.max(0, (time - start) / 1050));
      const f = t * t * (3 - 2 * t);
      const line = a.map(
        (p, i) => (p.x + f * (b[i].x - p.x)).toFixed(2) + ',' + (p.y + f * (b[i].y - p.y)).toFixed(2),
      );
      path.setAttribute(
        'd',
        t === 1
          ? to.line
          : 'M' + line.join('L') + (to.line.endsWith('Z') && from.line.endsWith('Z') ? 'Z' : ''),
      );
      strokes.setAttribute('d', t < 0.5 ? oldDetail : to.detail);
      const fade = Math.max(0, Math.abs(t - 0.5) * 3 - 0.5);
      strokes.style.opacity = String(t < 0.5 ? fade * opacity : fade);
      if (t < 1) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [index, still]);

  return (
    <svg viewBox="0 0 180 126" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <defs>
        <g id={id}>
          <path ref={outline} d={signs[initial].line} />
          <path ref={detail} d={signs[initial].detail} />
        </g>
      </defs>
      <use href={'#' + id} className="halo" stroke="currentColor" strokeWidth="10" />
      <use href={'#' + id} className="bloom" stroke="currentColor" strokeWidth="5" />
      <use href={'#' + id} stroke="currentColor" strokeWidth="3.7" />
      <use href={'#' + id} stroke="#fffddc" strokeWidth="1.8" />
    </svg>
  );
}

export const lamps = {
  west: 'House Stark · Direwolf',
  wheel: 'The Wheel of Time · The Great Serpent',
  warhammer: 'King Arthur · The sword in the stone',
  discworld: 'The open book',
};

export function Sign({ place }: { place: keyof typeof lamps }) {
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      signs.findIndex((s) => s.name === lamps[place]),
    ),
  );
  const [motion, setMotion] = useState(false);
  const [picking, setPicking] = useState(false);
  const [world, setWorld] = useState('');
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(true);
  const stage = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const preference = 'taborlin.bookshelf.neon.v1' + (place === 'west' ? '' : '.' + place);
  useEffect(() => {
    const restore = requestAnimationFrame(() => {
      try {
        const saved = JSON.parse(localStorage.getItem(preference) || '{}');
        const pin = signs.findIndex((s) => s.name === saved.pin);
        const start = signs.findIndex((s) => s.world === saved.world);
        if (start >= 0) setWorld(saved.world);
        if (pin >= 0) {
          setIndex(pin);
          setPaused(true);
        } else if (start >= 0) setIndex(start);
      } catch {
        /* The lamp works without storage too. */
      }
      setReady(true);
    });
    const query = matchMedia('(prefers-reduced-motion: reduce)');
    function update() {
      setMotion(!query.matches);
    }
    update();
    query.addEventListener('change', update);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(stage.current!);
    return () => {
      cancelAnimationFrame(restore);
      observer.disconnect();
      query.removeEventListener('change', update);
    };
  }, [preference]);
  const pin = paused ? signs[index].name : undefined;
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(preference, JSON.stringify({ world, pin }));
    } catch {
      /* Private browsing. */
    }
  }, [ready, world, pin, preference]);

  const next = useCallback(() => {
    setIndex((i) => {
      let n = (i + 1) % signs.length;
      while (world && signs[n].world !== world && n !== i) n = (n + 1) % signs.length;
      return n;
    });
  }, [world]);
  useEffect(() => {
    if (paused || picking || !motion || !visible) return;
    const timer = window.setTimeout(next, 7100);
    return () => window.clearTimeout(timer);
  }, [index, paused, motion, visible, next, picking]);

  const sign = signs[index];
  return (
    <div className="little-sign" ref={stage} style={{ '--neon': sign.color } as CSSProperties}>
      <button
        className="switch-sign"
        onClick={next}
        aria-label={
          'Next neon sign. ' + (sign.name.includes(sign.world) ? '' : sign.world + ' · ') + sign.name
        }
        title={sign.name + ' · Click for the next sign'}
      >
        <Tube index={index} still={!motion} />
      </button>
      <button
        className="lamp-base"
        aria-label="Browse neon signs"
        title="Browse neon signs"
        onClick={() => setPicking(true)}
      >
        <span aria-hidden="true">•••</span>
      </button>
      <button
        className="lamp-grid"
        aria-label="Choose a neon collection"
        title="Choose a neon collection"
        onClick={() => setPicking(true)}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
          <path d="M1 1H7V7H1Z M9 1H15V7H9Z M1 9H7V15H1Z M9 9H15V15H9Z" />
        </svg>
      </button>
      {picking && (
        <Picker
          designs={signs}
          world={world}
          current={sign}
          close={() => setPicking(false)}
          choose={(name, item, pin) => {
            setWorld(name);
            setIndex(signs.indexOf(item));
            setPaused(pin);
            setPicking(false);
          }}
        />
      )}
      {motion && (
        <button
          className="lamp-power"
          onClick={() => setPaused(!paused)}
          aria-label={paused ? 'Resume neon signs' : 'Pause neon signs'}
          title={paused ? 'Resume' : 'Pause'}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true" fill="currentColor">
            <path d={paused ? 'M6 3 17 10 6 17Z' : 'M5 4H8V16H5Z M12 4H15V16H12Z'} />
          </svg>
        </button>
      )}
    </div>
  );
}
