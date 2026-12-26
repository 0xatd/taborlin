import { formatCustomers } from './utilityIdentity';
import { topPerils, type PerilKey, type ReliabilityStat, type RiskProfile } from './utilityRisk';

export type ServiceId = 'met' | 'lightning' | 'gis' | 'skyguard' | 'load';

export type DepartmentId = 'storm' | 'control' | 'power';

export type StageId = 'outlook' | 'staging' | 'tactical' | 'restore';

export type DecisionId =
  | 'outlook-watch'
  | 'resource-plan'
  | 'mutual-aid'
  | 'day-ahead-load'
  | 'site-warning'
  | 'lightning-stand-down'
  | 'oms-radar'
  | 'feeder-sequence';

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
  perils: PerilKey[];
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

export type ServiceLever = {
  id: ServiceId;
  value: number;
  formula: string;
  driver: string;
};

export type ProductCase = {
  buyer: string;
  perils: { key: PerilKey; label: string; score: number }[];
  lever: string;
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

export type RoiContext = {
  mitigated: number;
  stackCost: number;
  payback: number;
  mitigatedDisplay: string;
  stackDisplay: string;
  paybackDisplay: string;
};

export const SERVICES: ServiceDef[] = [
  {
    id: 'met',
    name: '24/7 Meteorologist Access',
    summary: 'Reactive storm calls · proactive outreach and briefings',
    buyer: 'Storm Room & VP of Grid Ops',
    department: 'storm',
    perils: ['wind', 'tornado', 'ice', 'hurricane', 'fire', 'flood'],
  },
  {
    id: 'lightning',
    name: 'Real-Time Lightning Alerting & Crew Safety',
    summary: 'Fault attribution · strike dispatch · crew stand-downs',
    buyer: 'Field Ops, Safety & Crew Superintendents',
    department: 'storm',
    perils: ['lightning', 'fire', 'wind'],
  },
  {
    id: 'gis',
    name: 'Weather API & GIS Layers',
    summary: 'OMS/ADMS radar, gust, ice, fire, and lightning layers',
    buyer: 'Control Room / OMS & ADMS',
    department: 'control',
    perils: ['wind', 'ice', 'lightning', 'fire', 'tornado', 'hurricane'],
  },
  {
    id: 'skyguard',
    name: 'SkyGuard Site-Specific Warnings',
    summary: 'Substation, yard, and territory warnings',
    buyer: 'Storm Room & Emergency Management',
    department: 'storm',
    perils: ['tornado', 'wind', 'ice', 'hurricane', 'flood'],
  },
  {
    id: 'load',
    name: 'Energy & Load Forecast Data',
    summary: 'Temperature, degree-day, and peak-load forecast',
    buyer: 'Power Supply & Load Forecasting',
    department: 'power',
    perils: ['heat', 'cold'],
  },
];

export const DEPARTMENTS: DepartmentDef[] = [
  { id: 'storm', name: 'Storm Room / Grid Ops', services: ['met', 'lightning', 'skyguard'] },
  { id: 'control', name: 'Control Room / OMS', services: ['gis'] },
  { id: 'power', name: 'Power Supply & Load', services: ['load'] },
];

export const DECISIONS: DecisionDef[] = [
  { id: 'outlook-watch', label: 'Long-range storm watch', department: 'storm', services: ['met'], mode: 'all' },
  { id: 'resource-plan', label: 'Early resource planning', department: 'storm', services: ['met'], mode: 'all' },
  { id: 'mutual-aid', label: 'Mutual-aid and crew call', department: 'storm', services: ['met'], mode: 'all' },
  { id: 'day-ahead-load', label: 'Day-ahead load forecast', department: 'power', services: ['load'], mode: 'all' },
  { id: 'site-warning', label: 'Site-specific warning issuance', department: 'storm', services: ['skyguard'], mode: 'all' },
  { id: 'lightning-stand-down', label: 'Lightning crew stand-down', department: 'storm', services: ['lightning'], mode: 'all' },
  { id: 'oms-radar', label: 'OMS radar overlay', department: 'control', services: ['gis'], mode: 'all' },
  { id: 'feeder-sequence', label: 'Feeder restoration sequencing', department: 'control', services: ['gis'], mode: 'all' },
];

export const STAGES: StageDef[] = [
  { id: 'outlook', kicker: 'Day 5–7', title: 'Strategic Outlook', services: ['met'], mode: 'all' },
  { id: 'staging', kicker: 'T-72h to T-24h', title: 'Staging & Load', services: ['met', 'load'], mode: 'all' },
  { id: 'tactical', kicker: 'T-6h to T-0h', title: 'Tactical Impact', services: ['skyguard', 'lightning'], mode: 'all' },
  { id: 'restore', kicker: 'T+0h to T+48h', title: 'Restoration', services: ['gis'], mode: 'all' },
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

export const FORMULA_NOTE =
  'Modeled estimate, not a quote. Each service is valued from its own operational lever using this utility’s customers, SAIDI, and FEMA NRI scores. Residual exposure is the weather risk that remains after the stack is on.';

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function clamp01(value: number) {
  return clamp(value, 0, 1);
}

function covered(enabled: ReadonlySet<ServiceId>, services: ServiceId[], mode: 'all' | 'any') {
  return mode === 'any' ? services.some((id) => enabled.has(id)) : services.every((id) => enabled.has(id));
}

function peak(profile: RiskProfile, keys: PerilKey[]) {
  return Math.max(...keys.map((key) => profile[key])) / 100;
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
  if (stage.id === 'outlook') return 'Long-range storm watch and early resource planning';
  if (stage.id === 'staging') return 'Mutual-aid call, ' + dispatchFocus(profile) + ' prep, day-ahead load';
  if (stage.id === 'tactical') return 'SkyGuard site warnings, fault attribution, and crew stand-downs';
  return 'OMS/ADMS radar and feeder sequencing';
}

export function stageServicesLabel(stage: StageDef) {
  return stage.services.map((id) => SERVICES.find((service) => service.id === id)?.name ?? id).join(' · ');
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

function utilityScale(input: BusinessCaseInput) {
  const customers = Math.max(input.customers, 1);
  const saidi = Math.max(input.reliability.saidiHours, 0.1);
  const peril = perilIndex(input.profile);
  const fema = Math.max(0, input.femaCount);
  return { customers, saidi, peril, fema };
}

export function residualExposure(input: BusinessCaseInput) {
  const { customers, saidi, peril } = utilityScale(input);
  return customers * saidi * 0.42 * (0.55 + 0.45 * peril);
}

export function serviceLevers(input: BusinessCaseInput): Record<ServiceId, ServiceLever> {
  const { customers, saidi, fema } = utilityScale(input);
  const storm = peak(input.profile, ['wind', 'tornado', 'ice', 'hurricane', 'fire', 'flood']);
  const restore = peak(input.profile, ['wind', 'ice', 'lightning', 'fire', 'tornado', 'hurricane']);
  const sites = peak(input.profile, ['tornado', 'wind', 'ice', 'hurricane', 'flood']);
  const loadPeril = peak(input.profile, ['heat', 'cold']);

  const metEvents = 0.5 + 1.4 * storm + Math.min(fema, 24) / 48;
  const metCost = clamp(customers * 0.55, 25_000, 6_500_000) * (0.78 + 0.4 * storm);
  const metValue = metEvents * metCost;

  const reduction = 0.05 + 0.05 * restore;
  const weatherShare = 0.45 + 0.55 * storm;
  const otRate = 1.7 + 1.3 * restore;
  const gisValue = customers * saidi * weatherShare * reduction * otRate;

  const peakMw = customers * 0.0032;
  const peakDays = 8 + 22 * loadPeril;
  const errorCut = 0.003 + 0.002 * loadPeril;
  const loadValue = peakMw * 5 * peakDays * errorCut * 160 + peakMw * errorCut * 38_000;

  const lightningScore = peak(input.profile, ['lightning', 'fire']);
  const fireScore = input.profile.fire / 100;
  const saidiFactor = clamp(saidi / 6, 0.45, 1.6);
  const faultEvents = (customers / 11_000) * (0.28 + 0.72 * lightningScore) * saidiFactor;
  const patrolHoursPerFault = 1.8 + 2.4 * lightningScore;
  const standbyHoursPerFault = 0.7 + 1.1 * lightningScore;
  const ignitionPatrolHours = faultEvents * (0.35 + 0.9 * fireScore);
  const crewHourCost = 172;
  const patrolHours = faultEvents * patrolHoursPerFault;
  const safetyHours = faultEvents * standbyHoursPerFault + ignitionPatrolHours;
  const lightningValue = (patrolHours + safetyHours) * crewHourCost;

  const siteEvents = 0.5 + 2.0 * sites;
  const siteCost = clamp(customers * 0.28, 18_000, 3_400_000) * (0.72 + 0.45 * sites);
  const skyguardValue = siteEvents * siteCost;

  return {
    met: {
      id: 'met',
      value: metValue,
      driver: 'false-alarm / late mutual-aid staging',
      formula:
        metEvents.toFixed(1) +
        ' avoided mobilizations/yr × ' +
        formatUsd(metCost) +
        ' · ' +
        formatCustomers(customers) +
        ' customers, storm NRI ' +
        Math.round(storm * 100),
    },
    gis: {
      id: 'gis',
      value: gisValue,
      driver: 'OMS/ADMS restoration-time reduction',
      formula:
        (reduction * 100).toFixed(1) +
        '% of ' +
        (saidi * weatherShare).toFixed(1) +
        ' weather SAIDI hours × ' +
        formatCustomers(customers) +
        ' customers × $' +
        otRate.toFixed(2) +
        ' crew OT',
    },
    load: {
      id: 'load',
      value: loadValue,
      driver: 'peak-day load-forecast error',
      formula:
        (errorCut * 100).toFixed(2) +
        '% error cut × ' +
        peakMw.toFixed(0) +
        ' MW peak × ' +
        peakDays.toFixed(0) +
        ' heat/cold days × $160/MWh spread + capacity',
    },
    lightning: {
      id: 'lightning',
      value: lightningValue,
      driver: 'fault patrol and crew-safety downtime',
      formula:
        (faultEvents >= 10 ? faultEvents.toFixed(0) : faultEvents.toFixed(1)) +
        ' lightning faults/yr × ' +
        patrolHoursPerFault.toFixed(1) +
        ' patrol hours saved × $' +
        crewHourCost +
        '/crew-hour + ' +
        standbyHoursPerFault.toFixed(1) +
        ' standby hours avoided · ' +
        saidi.toFixed(1) +
        'h SAIDI, lightning/fire NRI ' +
        Math.round(lightningScore * 100),
    },
    skyguard: {
      id: 'skyguard',
      value: skyguardValue,
      driver: 'missed site-specific warnings',
      formula:
        siteEvents.toFixed(1) +
        ' avoided yard/substation events/yr × ' +
        formatUsd(siteCost) +
        ' · site-peril NRI ' +
        Math.round(sites * 100),
    },
  };
}

export function serviceValue(input: BusinessCaseInput, id: ServiceId) {
  return serviceLevers(input)[id].value;
}

export function mitigatedExposure(input: BusinessCaseInput, enabled: ReadonlySet<ServiceId>) {
  const levers = serviceLevers(input);
  return SERVICES.reduce((sum, service) => sum + (enabled.has(service.id) ? levers[service.id].value : 0), 0);
}

export function remainingUnmitigated(input: BusinessCaseInput, enabled: ReadonlySet<ServiceId>) {
  const levers = serviceLevers(input);
  const dropped = SERVICES.reduce((sum, service) => sum + (enabled.has(service.id) ? 0 : levers[service.id].value), 0);
  return residualExposure(input) + dropped;
}

export function stackCost(input: BusinessCaseInput) {
  return clamp(32_000 + Math.max(input.customers, 1) * 0.22, 22_000, 1_550_000);
}

export function roiContext(input: BusinessCaseInput, enabled: ReadonlySet<ServiceId>): RoiContext {
  const mitigated = mitigatedExposure(input, enabled);
  const cost = stackCost(input);
  const payback = cost > 0 ? mitigated / cost : 0;
  return {
    mitigated,
    stackCost: cost,
    payback,
    mitigatedDisplay: formatUsd(mitigated),
    stackDisplay: formatUsd(cost),
    paybackDisplay: payback >= 10 ? payback.toFixed(0) + 'x' : payback.toFixed(1) + 'x',
  };
}

export function exposureShare(input: BusinessCaseInput, enabled: ReadonlySet<ServiceId>) {
  const residual = residualExposure(input);
  const levers = serviceLevers(input);
  const protectedValue = SERVICES.reduce((sum, service) => sum + (enabled.has(service.id) ? levers[service.id].value : 0), 0);
  const exposed = residual + SERVICES.reduce((sum, service) => sum + (enabled.has(service.id) ? 0 : levers[service.id].value), 0);
  const total = protectedValue + exposed;
  return {
    protectedValue,
    exposed,
    total,
    protectedPct: total > 0 ? (protectedValue / total) * 100 : 0,
    exposedPct: total > 0 ? (exposed / total) * 100 : 0,
  };
}

export function exposureLedger(input: BusinessCaseInput, enabled: ReadonlySet<ServiceId>): ExposureLedger {
  const { customers, saidi, peril } = utilityScale(input);
  const levers = serviceLevers(input);
  const residualAmount = residualExposure(input);
  const droppedServices = SERVICES.filter((service) => !enabled.has(service.id));
  const droppedAmounts = droppedServices.map((service) => levers[service.id].value);
  const total = residualAmount + droppedAmounts.reduce((sum, amount) => sum + amount, 0);
  const displays = formatUsdParts([residualAmount, ...droppedAmounts], total);
  return {
    residual: {
      id: 'residual',
      label: 'Baseline residual weather risk',
      note:
        formatCustomers(customers) +
        ' customers × ' +
        saidi.toFixed(1) +
        'h SAIDI × $0.42 × peril weight ' +
        Math.round(peril * 100),
      amount: residualAmount,
      display: displays.parts[0] ?? formatUsd(residualAmount),
    },
    dropped: droppedServices.map((service, index) => ({
      id: service.id,
      label: service.name + ' dropped — ' + levers[service.id].driver,
      note: levers[service.id].formula,
      amount: droppedAmounts[index] ?? 0,
      display: '+' + (displays.parts[index + 1] ?? formatUsd(droppedAmounts[index] ?? 0)),
    })),
    allActive: droppedServices.length === 0,
    total,
    totalDisplay: displays.total,
  };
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

export function triggerPerils(input: BusinessCaseInput, id: ServiceId) {
  const service = SERVICES.find((row) => row.id === id) ?? SERVICES[0];
  return [...service.perils]
    .sort((a, b) => input.profile[b] - input.profile[a])
    .slice(0, 3)
    .map((key) => ({ key, label: PERIL_LABEL[key], score: input.profile[key] }));
}

export function productCase(input: BusinessCaseInput, id: ServiceId): ProductCase {
  const service = SERVICES.find((row) => row.id === id) ?? SERVICES[0];
  const lever = serviceLevers(input)[id];
  const focus = dispatchFocus(input.profile);
  const breaks: Record<ServiceId, string> = {
    met: 'Day 5–7 outlook and T-72h staging go blind: mutual-aid and the ' + focus + ' briefing lose the meteorologist desk.',
    lightning:
      'T-6h to T-0h goes blind: crews lose strike-to-feeder attribution, direct dispatch to strike coordinates, and strike-radius stand-down rules.',
    gis: 'T+0h to T+48h restoration goes blind: OMS radar and feeder sequencing drop off the control-room map.',
    skyguard: 'T-6h to T-0h goes blind: substations and yards lose site-specific warnings for ' + focus + '.',
    load: 'T-72h to T-24h staging goes blind on load: Power Supply loses the day-ahead peak forecast.',
  };
  return {
    buyer: service.buyer,
    perils: triggerPerils(input, id),
    lever: lever.formula + ' → ' + formatUsd(lever.value) + '/yr',
    breaks: breaks[id],
    value: lever.value,
  };
}

export function defaultEnabled(): Set<ServiceId> {
  return new Set(SERVICES.map((service) => service.id));
}
