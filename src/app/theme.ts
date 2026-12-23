export const THEME_STORAGE_KEY = 'taborlin-theme';
export const LEGACY_WIND_STORAGE_KEY = 'taborlin-wind-mode-v2';

export const THEMES = ['wind', 'dark', 'light'] as const;
export type Theme = (typeof THEMES)[number];

export function isTheme(value: string | null | undefined): value is Theme {
  return value === 'wind' || value === 'dark' || value === 'light';
}

/** URL and a saved choice win. First visit defaults to the live wind background. */
export function resolveTheme(requested: string | null, saved: string | null, legacy: string | null): Theme {
  if (requested && requested !== 'map') {
    if (requested === '1' || requested === 'true') return 'wind';
    if (requested === '0' || requested === 'false') return 'dark';
  }
  if (isTheme(saved)) return saved;
  if (legacy === 'false') return 'dark';
  if (legacy === 'true') return 'wind';
  return 'wind';
}

export function applyTheme(theme: Theme, explorer = false) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.classList.toggle('dark', theme !== 'light');
  root.classList.toggle('wind-mode-enabled', theme === 'wind' || explorer);
  root.classList.toggle('wind-explorer', explorer);
}

export function readStoredTheme(): { saved: string | null; legacy: string | null } {
  try {
    return {
      saved: localStorage.getItem(THEME_STORAGE_KEY),
      legacy: localStorage.getItem(LEGACY_WIND_STORAGE_KEY),
    };
  } catch {
    return { saved: null, legacy: null };
  }
}

export function persistTheme(theme: Theme) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
    localStorage.setItem(LEGACY_WIND_STORAGE_KEY, theme === 'wind' ? 'true' : 'false');
  } catch {}
}

/** Runs before paint so a saved Dark or Light choice never flashes the default wind canvas. */
export const THEME_BOOTSTRAP_SCRIPT = `(function(){try{var k='taborlin-theme',lk='taborlin-wind-mode-v2',q=new URLSearchParams(location.search).get('wind'),t='wind',s=null,l=null;try{s=localStorage.getItem(k);l=localStorage.getItem(lk)}catch(e){}if(s==='wind'||s==='dark'||s==='light')t=s;else if(l==='false')t='dark';else if(l==='true')t='wind';if(q&&q!=='map'){if(q==='1'||q==='true')t='wind';else if(q==='0'||q==='false')t='dark'}var r=document.documentElement,x=q==='map';r.dataset.theme=t;r.classList.toggle('dark',t!=='light');r.classList.toggle('wind-mode-enabled',t==='wind'||x);r.classList.toggle('wind-explorer',x)}catch(e){document.documentElement.dataset.theme='wind'}})();`;
