import { formatCustomers } from './utilityIdentity';
import { topPerils, type PerilKey, type ReliabilityStat, type RiskProfile } from './utilityRisk';

export type ServiceId = 'met' | 'lightning' | 'gis' | 'skyguard' | 'load';

export type DepartmentId = 'storm' | 'control' | 'power';

export type StageId = 't72' | 't24' | 't0' | 't24plus';

export type DecisionId =
  | 'mutual-aid'
  | 'briefing'
  | 'dispatch'
  | 'site-warning'
  | 'lightning-stand-down'
  | 'oms-radar'
  | 'feeder-sequence'
  | 'peak-load';

export type BusinessCaseInput = {
  name: string;
  customers: number;
  reliability: ReliabilityStat;
  femaCount: number;
  femaWindow: string;
  profile: RiskProfile;
};

export type ServiceDef = {
  id: ServiceId;
  name: string;
  summary: string;
  buyer: string;
  department: DepartmentId;
};

export type DepartmentDef = {
  id: DepartmentId;
  name: string;
  services: ServiceId[];
};

export type DecisionDef = {
  id: DecisionId;
  label: string;
  department: DepartmentId;
  services: ServiceId[];
  mode: 'all' | 'any';
};

export type StageDef = {
  id: StageId;
  kicker: string;
  title: string;
  services: ServiceId[];
  mode: 'all' | 'any';
};

export type ProductCase = {
  buyer: string;
  why: string;
  math: string;
  breaks: string;
  value: number;
};

export type LedgerLine = {
  id: string;
  label: string;
  note: string;
  amount: number;
  display: string;
};

export type ExposureLedger = {
  residual: LedgerLine;
  dropped: LedgerLine[];
  allActive: boolean;
  total: number;
  totalDisplay: string;
};

export const SERVICES: ServiceDef[] = [
  {
    id: 'met',
    name: '24/7 Meteorologist Access',
    summary: 'Reactive storm calls · proactive outreach and briefings',
    buyer: 'Storm Room & VP of Grid Ops',
    department: 'storm',
  },
  {
    id: 'lightning',
    name: 'Real-Time Lightning Alerting & Crew Safety',
    summary: 'Strike tracking · crew stand-downs',
    buyer: 'Field Ops, Safety & Crew Superintendents',
    department: 'storm',
  },
  {
    id: 'gis',
    name: 'Weather API & GIS Layers',
    summary: 'OMS/ADMS radar, gust, ice, fire, and lightning layers',
    buyer: 'Control Room / OMS & ADMS',
    department: 'control',
  },
  {
    id: 'skyguard',
    name: 'SkyGuard Site-Specific Warnings',
    summary: 'Substation, yard, and territory warnings',
    buyer: 'Storm Room & Emergency Management',
    department: 'storm',
  },
  {
    id: 'load',
    name: 'Energy & Load Forecast Data',
    summary: 'Temperature, degree-day, and peak-load forecast',
    buyer: 'Power Supply & Load Forecasting',
    department: 'power',
  },
];

export const DEPARTMENTS: DepartmentDef[] = [
  { id: 'storm', name: 'Storm Room / Grid Ops', services: ['met', 'lightning', 'skyguard'] },
  { id: 'control', name: 'Control Room / OMS', services: ['gis'] },
  { id: 'power', name: 'Power Supply & Load', services: ['load'] },
];

export const DECISIONS: DecisionDef[] = [
  { id: 'mutual-aid', label: 'Mutual-aid and crew call', department: 'storm', services: ['met'], mode: 'all' },
  { id: 'briefing', label: 'Pre-storm operational briefing', department: 'storm', services: ['met'], mode: 'all' },
  { id: 'dispatch', label: 'Dispatch and shutoff', department: 'storm', services: ['met', 'skyguard'], mode: 'any' },
  { id: 'site-warning', label: 'Site-specific warning issuance', department: 'storm', services: ['skyguard'], mode: 'all' },
  { id: 'lightning-stand-down', label: 'Lightning crew stand-down', department: 'storm', services: ['lightning'], mode: 'all' },
  { id: 'oms-radar', label: 'OMS radar overlay', department: 'control', services: ['gis'], mode: 'all' },
  { id: 'feeder-sequence', label: 'Feeder restoration sequencing', department: 'control', services: ['gis'], mode: 'all' },
  { id: 'peak-load', label: 'Peak-load recovery forecast', department: 'power', services: ['load'], mode: 'all' },
];

export const STAGES: StageDef[] = [
  { id: 't72', kicker: 'T-72h', title: 'Pre-Staging', services: ['met'], mode: 'all' },
  { id: 't24', kicker: 'T-24h', title: 'Dispatch & Shutoff', services: ['met', 'skyguard'], mode: 'all' },
  { id: 't0', kicker: 'T-0h', title: 'Impact & Crew Safety', services: ['lightning', 'skyguard'], mode: 'all' },
  { id: 't24plus', kicker: 'T+24h', title: 'Restoration & Load', services: ['gis', 'load'], mode: 'all' },
];

const PERIL_LABEL: Record<PerilKey, string> = {
  wind: 'Wind',
  tornado: 'Tornado',
  lightning: 'Lightning',
  ice: 'Ice',
  cold: 'Cold',
  hurricane: 'Hurricane',
  heat: 'Heat',
  fire: 'Fire',
  flood: 'Flood',
};

const PERIL_WEIGHT: Record<PerilKey, number> = {
  wind: 1,
  tornado: 1.15,
  lightning: 0.7,
  ice: 1.1,
  cold: 0.85,
  hurricane: 1.25,
  heat: 0.9,
  fire: 1.2,
  flood: 0.95,
};

const RESIDUAL_SHARE = 0.14;

export const FORMULA_NOTE =
  'Modeled estimate, not a quote or actuarial loss. Restoration = customers × SAIDI hours × $9.40 × peril factor. Crew staging / mutual-aid = customers × $1.80 × peril × FEMA frequency. Peak load-forecast error = customers × $0.65 × heat/cold. Remaining unmitigated risk is the residual plus the share of any AccuWeather service switched off.';

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

function covered(enabled: ReadonlySet<ServiceId>, services: ServiceId[], mode: 'all' | 'any') {
  return mode === 'any' ? services.some((id) => enabled.has(id)) : services.every((id) => enabled.has(id));
}

export function perilIndex(profile: RiskProfile) {
  const keys = Object.keys(PERIL_WEIGHT) as PerilKey[];
  const weighted = keys.reduce((sum, key) => sum + profile[key] * PERIL_WEIGHT[key], 0);
  const max = keys.reduce((sum, key) => sum + 100 * PERIL_WEIGHT[key], 0);
  return clamp01(weighted / max);
}

export function topPeril(profile: RiskProfile): PerilKey {
  return topPerils(profile)[0] ?? 'wind';
}

export function topPerilLine(profile: RiskProfile, limit = 3) {
  return topPerils(profile)
    .slice(0, limit)
    .map((key) => PERIL_LABEL[key] + ' ' + profile[key])
    .join(' · ');
}

export function dispatchFocus(profile: RiskProfile) {
  const ranked = topPerils(profile);
  const lead = ranked[0] ?? 'wind';
  if (lead === 'fire') return 'PSPS / Wildfire';
  if (lead === 'hurricane') return 'Hurricane';
  if (lead === 'heat') return 'Heat';
  if (lead === 'ice' || lead === 'cold') return ranked.includes('tornado') && profile.tornado >= 45 ? 'Ice / Tornado' : 'Ice / Cold';
  if (lead === 'tornado') return profile.ice >= 45 ? 'Ice / Tornado' : 'Tornado';
  if (lead === 'flood') return 'Flood';
  if (lead === 'lightning') return 'Lightning / Wind';
  return 'Wind';
}

export function stageDetail(stage: StageDef, profile: RiskProfile) {
  if (stage.id === 't72') return 'Mutual-aid and crew call';
  if (stage.id === 't24') return dispatchFocus(profile);
  if (stage.id === 't0') return 'Lightning stand-downs and site warnings';
  return 'OMS radar / feeder sequencing and peak-load recovery';
}

export function formatUsd(value: number) {
  const amount = Math.max(0, value);
  if (amount >= 1_000_000_000) return '$' + (amount / 1_000_000_000).toFixed(2) + 'B';
  if (amount >= 10_000_000) return '$' + (amount / 1_000_000).toFixed(1) + 'M';
  if (amount >= 1_000_000) return '$' + (amount / 1_000_000).toFixed(2) + 'M';
  if (amount >= 10_000) return '$' + Math.round(amount / 1000) + 'k';
  return '$' + Math.round(amount).toLocaleString();
}

function usdScale(total: number) {
  if (total >= 1_000_000_000) return { div: 1_000_000_000, digits: 2, suffix: 'B' };
  if (total >= 10_000_000) return { div: 1_000_000, digits: 1, suffix: 'M' };
  if (total >= 1_000_000) return { div: 1_000_000, digits: 2, suffix: 'M' };
  if (total >= 10_000) return { div: 1_000, digits: 0, suffix: 'k' };
  return { div: 1, digits: 0, suffix: '' };
}

function formatScaledUsd(units: number, scale: { digits: number; suffix: string }) {
  const value = scale.digits ? units.toFixed(scale.digits) : Math.round(units).toLocaleString();
  return scale.suffix ? '$' + value + scale.suffix : '$' + value;
}

export function formatUsdParts(parts: number[], total: number) {
  const scale = usdScale(Math.max(total, 0));
  const factor = 10 ** scale.digits;
  const roundedTotal = Math.round((Math.max(total, 0) / scale.div) * factor);
  const rounded = parts.map((part) => Math.round((Math.max(part, 0) / scale.div) * factor));
  if (rounded.length) {
    rounded[rounded.length - 1] += roundedTotal - rounded.reduce((sum, part) => sum + part, 0);
  }
  return {
    parts: rounded.map((part) => formatScaledUsd(part / factor, scale)),
    total: formatScaledUsd(roundedTotal / factor, scale),
  };
}

export function modeledExposure(input: BusinessCaseInput) {
  const customers = Math.max(input.customers, 1);
  const saidi = Math.max(input.reliability.saidiHours, 0.1);
  const peril = perilIndex(input.profile);
  const fema = Math.max(0, input.femaCount);
  const loadPeril = Math.max(input.profile.heat, input.profile.cold) / 100;
  const restoration = customers * saidi * 9.4 * (0.55 + 0.45 * peril);
  const staging = customers * 1.8 * (0.35 + peril) * (1 + Math.min(fema, 48) / 32);
  const load = customers * 0.65 * (0.25 + loadPeril);
  const total = restoration + staging + load;
  return { customers, saidi, peril, restoration, staging, load, total };
}

function rawShares(profile: RiskProfile): Record<ServiceId, number> {
  return {
    met: 0.16 + 0.1 * (Math.max(profile.wind, profile.tornado, profile.ice, profile.hurricane, profile.fire, profile.flood) / 100),
    lightning: 0.1 + 0.12 * (Math.max(profile.lightning, profile.wind, profile.fire) / 100),
    gis: 0.12 + 0.1 * (Math.max(profile.wind, profile.lightning, profile.ice, profile.fire, profile.tornado, profile.hurricane) / 100),
    skyguard: 0.12 + 0.1 * (Math.max(profile.tornado, profile.wind, profile.ice, profile.hurricane, profile.flood) / 100),
    load: 0.08 + 0.1 * (Math.max(profile.heat, profile.cold) / 100),
  };
}

export function serviceShares(profile: RiskProfile) {
  const raw = rawShares(profile);
  const sum = SERVICES.reduce((total, service) => total + raw[service.id], 0);
  const scale = (1 - RESIDUAL_SHARE) / Math.max(sum, 0.01);
  return Object.fromEntries(SERVICES.map((service) => [service.id, raw[service.id] * scale])) as Record<ServiceId, number>;
}

export function remainingUnmitigated(input: BusinessCaseInput, enabled: ReadonlySet<ServiceId>) {
  const { total } = modeledExposure(input);
  const shares = serviceShares(input.profile);
  const dropped = SERVICES.reduce((sum, service) => sum + (enabled.has(service.id) ? 0 : shares[service.id]), 0);
  return total * (RESIDUAL_SHARE + dropped);
}

const DROP_DRIVER: Record<ServiceId, string> = {
  met: 'false-alarm / late mutual-aid staging',
  lightning: 'missed lightning crew stand-downs',
  gis: 'OMS radar and feeder-sequence gap',
  skyguard: 'missed site-specific warnings',
  load: 'peak-load forecast error',
};

export function exposureLedger(input: BusinessCaseInput, enabled: ReadonlySet<ServiceId>): ExposureLedger {
  const exposure = modeledExposure(input);
  const shares = serviceShares(input.profile);
  const residualAmount = exposure.total * RESIDUAL_SHARE;
  const droppedServices = SERVICES.filter((service) => !enabled.has(service.id));
  const droppedAmounts = droppedServices.map((service) => exposure.total * shares[service.id]);
  const total = residualAmount + droppedAmounts.reduce((sum, amount) => sum + amount, 0);
  const displays = formatUsdParts([residualAmount, ...droppedAmounts], total);
  const perilPct = Math.round(exposure.peril * 100);
  return {
    residual: {
      id: 'residual',
      label: 'Baseline residual weather risk',
      note:
        formatCustomers(exposure.customers) +
        ' customers × ' +
        exposure.saidi.toFixed(1) +
        'h SAIDI × peril weight ' +
        perilPct +
        ' · ' +
        (RESIDUAL_SHARE * 100).toFixed(0) +
        '% of modeled exposure',
      amount: residualAmount,
      display: displays.parts[0] ?? formatUsd(residualAmount),
    },
    dropped: droppedServices.map((service, index) => ({
      id: service.id,
      label: service.name + ' dropped — ' + DROP_DRIVER[service.id],
      note:
        (shares[service.id] * 100).toFixed(1) +
        '% of ' +
        formatUsd(exposure.total) +
        ' modeled exposure · customers, SAIDI, FEMA, NRI',
      amount: droppedAmounts[index] ?? 0,
      display: '+' + (displays.parts[index + 1] ?? formatUsd(droppedAmounts[index] ?? 0)),
    })),
    allActive: droppedServices.length === 0,
    total,
    totalDisplay: displays.total,
  };
}

export function serviceValue(input: BusinessCaseInput, id: ServiceId) {
  return modeledExposure(input).total * serviceShares(input.profile)[id];
}

export function decisionsCovered(enabled: ReadonlySet<ServiceId>) {
  return DECISIONS.filter((decision) => covered(enabled, decision.services, decision.mode)).length;
}

export function departmentsProtected(enabled: ReadonlySet<ServiceId>) {
  return DEPARTMENTS.filter((department) => department.services.every((id) => enabled.has(id))).length;
}

export function stageCovered(stage: StageDef, enabled: ReadonlySet<ServiceId>) {
  return covered(enabled, stage.services, stage.mode);
}

export function stageImpact(input: BusinessCaseInput, stage: StageDef, enabled: ReadonlySet<ServiceId>) {
  return stage.services.reduce((sum, id) => sum + (enabled.has(id) ? 0 : serviceValue(input, id)), 0);
}

function utilityFacts(input: BusinessCaseInput) {
  const saidi = input.reliability.saidiHours.toFixed(1) + 'h SAIDI';
  const scope = input.reliability.scope === 'state' ? 'state average' : input.reliability.label;
  return (
    input.name +
    ' serves ' +
    formatCustomers(input.customers) +
    ' customers with ' +
    saidi +
    ' (' +
    scope +
    ') and ' +
    input.femaCount +
    ' FEMA declarations in ' +
    input.femaWindow +
    '. Top FEMA NRI perils: ' +
    topPerilLine(input.profile) +
    '.'
  );
}

export function productCase(input: BusinessCaseInput, id: ServiceId): ProductCase {
  const service = SERVICES.find((row) => row.id === id) ?? SERVICES[0];
  const exposure = modeledExposure(input);
  const share = serviceShares(input.profile)[id];
  const value = exposure.total * share;
  const facts = utilityFacts(input);
  const focus = dispatchFocus(input.profile);
  const lead = PERIL_LABEL[topPeril(input.profile)];

  const why: Record<ServiceId, string> = {
    met:
      facts +
      ' Storm Room needs a live meteorologist on the ' +
      focus +
      ' desk for mutual-aid timing, crew call, and the T-72h to T-24h briefings those numbers drive.',
    lightning:
      facts +
      ' Lightning NRI is ' +
      input.profile.lightning +
      '. Field crews working restoration after ' +
      lead.toLowerCase() +
      ' damage need strike-based stand-downs before they re-enter the right-of-way.',
    gis:
      facts +
      ' Control Room / OMS needs radar, gust, ice, fire, and lightning layers on the same feeders that carry ' +
      formatCustomers(input.customers) +
      ' customers through a ' +
      input.reliability.saidiHours.toFixed(1) +
      'h SAIDI year.',
    skyguard:
      facts +
      ' Site warnings have to land on substations and yards before ' +
      focus +
      ' dispatch, not after a county-level watch covers the whole territory.',
    load:
      facts +
      ' Heat NRI ' +
      input.profile.heat +
      ' and cold NRI ' +
      input.profile.cold +
      ' set the peak-load error Power Supply carries into restoration and the next operating day.',
  };

  const breaks: Record<ServiceId, string> = {
    met: 'T-72h pre-staging goes blind: mutual-aid and crew call lose the meteorologist desk, and the T-24h ' + focus + ' briefing has no live storm call.',
    lightning: 'T-0h crew safety goes blind: lightning stand-downs stop, and restoration crews re-enter feeders without a strike radius.',
    gis: 'T+24h restoration goes blind in OMS: radar and feeder sequencing drop off the control-room map while outages are still being closed.',
    skyguard: 'T-24h dispatch and T-0h site warnings go blind: substations and yards lose territory-specific alerts for ' + focus + '.',
    load: 'T+24h load recovery goes blind: Power Supply loses the peak-load forecast that sizes generation and interchange after the storm.',
  };

  const math =
    'Annual modeled exposure ' +
    formatUsd(exposure.total) +
    ' = restoration ' +
    formatUsd(exposure.restoration) +
    ' + staging ' +
    formatUsd(exposure.staging) +
    ' + load-forecast error ' +
    formatUsd(exposure.load) +
    '. ' +
    service.name +
    ' is assigned ' +
    (share * 100).toFixed(1) +
    '% of that exposure from this utility’s peril weights, or ' +
    formatUsd(value) +
    ' at stake.';

  return {
    buyer: service.buyer,
    why: why[id],
    math,
    breaks: breaks[id],
    value,
  };
}

export function defaultEnabled(): Set<ServiceId> {
  return new Set(SERVICES.map((service) => service.id));
}
