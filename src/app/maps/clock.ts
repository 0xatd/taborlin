import type { Scenario } from './sandbox';

export function storyUtcMs(scenario: Scenario, originMs: number, hour: number) {
  if (!originMs) return 0;
  if (scenario === 'live') return originMs + hour * 3_600_000;
  const origin = new Date(originMs);
  const year = origin.getUTCFullYear();
  const month = scenario === 'northeast' ? 0 : 6;
  const day = 15;
  const base = Date.UTC(year, month, day, origin.getUTCHours(), origin.getUTCMinutes(), 0, 0);
  return base + hour * 3_600_000;
}

export function formatStoryClock(utcMs: number) {
  if (!utcMs) return '';
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/New_York',
    timeZoneName: 'short',
  }).format(new Date(utcMs));
}

export function seasonFromDate(utcMs: number): 'winter' | 'summer' | 'shoulder' {
  const month = new Date(utcMs).getUTCMonth();
  if (month === 11 || month <= 1) return 'winter';
  if (month >= 5 && month <= 7) return 'summer';
  return 'shoulder';
}
