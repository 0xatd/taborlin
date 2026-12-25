'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { formatCustomers, type UtilityRecord } from '../../utilityIdentity';
import type { ReliabilityStat, RiskProfile } from '../../utilityRisk';
import {
  DECISIONS,
  DEPARTMENTS,
  FORMULA_NOTE,
  SERVICES,
  STAGES,
  decisionsCovered,
  defaultEnabled,
  departmentsProtected,
  formatUsd,
  exposureLedger,
  productCase,
  stageCovered,
  stageDetail,
  stageImpact,
  type BusinessCaseInput,
  type ServiceId,
} from '../../businessCase';

type BriefPayload = {
  utility: UtilityRecord & { segment: string; controlArea: string };
  risk: { profile: RiskProfile; counties: number; source: string };
  reliability: ReliabilityStat;
  disturbances: { count: number; window: string; source: string; events: string[] };
};

export function BusinessCase({ slug }: { slug: string }) {
  const [brief, setBrief] = useState<BriefPayload | null>(null);
  const [error, setError] = useState('');
  const [enabled, setEnabled] = useState<Set<ServiceId>>(defaultEnabled);
  const [selected, setSelected] = useState<ServiceId>('met');

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/grid/utility-brief?slug=' + encodeURIComponent(slug), { signal: controller.signal })
      .then(async (response) => {
        if (response.status === 404) throw new Error('missing');
        if (!response.ok) throw new Error('unavailable');
        return (await response.json()) as BriefPayload;
      })
      .then((payload) => {
        if (!controller.signal.aborted) setBrief(payload);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error && reason.message === 'missing' ? 'Utility not found' : 'Business case unavailable');
      });
    return () => controller.abort();
  }, [slug]);

  const input = useMemo<BusinessCaseInput | null>(() => {
    if (!brief) return null;
    return {
      name: brief.utility.name,
      customers: brief.utility.customers,
      reliability: brief.reliability,
      femaCount: brief.disturbances.count,
      femaWindow: brief.disturbances.window,
      profile: brief.risk.profile,
    };
  }, [brief]);

  const toggle = (id: ServiceId) => {
    setEnabled((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (error) {
    return (
      <div className="case-empty">
        <p>
          {error} · <Link href={'/maps/us-grid/' + slug}>/maps/us-grid/{slug}</Link>
        </p>
      </div>
    );
  }

  const ledger = input ? exposureLedger(input, enabled) : null;
  const decisions = decisionsCovered(enabled);
  const departments = departmentsProtected(enabled);
  const detail = input ? productCase(input, selected) : null;
  const selectedService = SERVICES.find((service) => service.id === selected) ?? SERVICES[0];

  return (
    <div className="case-shell">
      <header className="case-header">
        <Link href={'/maps/us-grid/' + slug} className="case-back">
          ← /maps/us-grid/{slug}
        </Link>
        <div className="case-id">
          <h1>{brief?.utility.name ?? '…'}</h1>
          {brief && <span className="case-badge">{brief.utility.segment}</span>}
          {brief && <span className="case-customers">{formatCustomers(brief.utility.customers)}</span>}
          <span className="case-label">Business case</span>
        </div>
      </header>
      <div className="case-body">
        <aside className="case-services" aria-label="AccuWeather services">
          <p className="case-kicker">AccuWeather services</p>
          <ul>
            {SERVICES.map((service) => {
              const on = enabled.has(service.id);
              const active = selected === service.id;
              return (
                <li key={service.id}>
                  <div
                    className={'case-card' + (active ? ' is-selected' : '') + (on ? '' : ' is-off')}
                    onClick={() => setSelected(service.id)}
                  >
                    <button
                      type="button"
                      className="case-inspect"
                      aria-pressed={active}
                      onClick={() => setSelected(service.id)}
                    >
                      <b>{service.name}</b>
                      <span>{service.summary}</span>
                    </button>
                    <button
                      type="button"
                      className={'case-switch' + (on ? ' is-on' : '')}
                      role="switch"
                      aria-checked={on}
                      aria-label={service.name}
                      onClick={() => toggle(service.id)}
                    >
                      <i />
                      <span>{on ? 'On' : 'Off'}</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </aside>
        <div className="case-main">
          {!input || !detail || !ledger ? (
            <p className="case-kicker">Loading</p>
          ) : (
            <>
              <section className="case-block" aria-live="polite">
                <p className="case-kicker">Exposure summary</p>
                <div className="case-metrics">
                  <article title={FORMULA_NOTE}>
                    <b>{ledger.totalDisplay}</b>
                    <span>Est. annual unmitigated risk</span>
                    <small>{FORMULA_NOTE}</small>
                  </article>
                  <article>
                    <b>
                      {decisions} / {DECISIONS.length}
                    </b>
                    <span>Storm decisions covered</span>
                  </article>
                  <article>
                    <b>
                      {departments} / {DEPARTMENTS.length}
                    </b>
                    <span>Departments protected</span>
                    <em>{DEPARTMENTS.map((department) => department.name).join(' · ')}</em>
                  </article>
                </div>
                <div className="case-ledger" aria-label="Exposure breakdown">
                  <p className="case-kicker">Exposure breakdown</p>
                  <ul>
                    <li>
                      <div>
                        <b>{ledger.residual.label}</b>
                        <span>{ledger.residual.note}</span>
                      </div>
                      <em>{ledger.residual.display}</em>
                    </li>
                    {ledger.dropped.map((line) => (
                      <li key={line.id}>
                        <div>
                          <b>{line.label}</b>
                          <span>{line.note}</span>
                        </div>
                        <em>{line.display}</em>
                      </li>
                    ))}
                    {ledger.allActive && <li className="case-ledger-note">All 5 mitigations active · zero added blind-spot exposure</li>}
                    <li className="case-ledger-total">
                      <div>
                        <b>Total</b>
                      </div>
                      <em>{ledger.totalDisplay}</em>
                    </li>
                  </ul>
                </div>
              </section>

              <section className="case-block">
                <p className="case-kicker">72-hour storm timeline</p>
                <div className="case-stages">
                  {STAGES.map((stage) => {
                    const covered = stageCovered(stage, enabled);
                    const impact = stageImpact(input, stage, enabled);
                    return (
                      <article key={stage.id} className={'case-stage' + (covered ? ' is-covered' : ' is-blind')}>
                        <p className="case-stage-kicker">{stage.kicker}</p>
                        <b>{stage.title}</b>
                        <span>{stageDetail(stage, input.profile)}</span>
                        {covered ? <em className="case-covered">Covered</em> : <em className="case-blind">Blind spot · {formatUsd(impact)}</em>}
                      </article>
                    );
                  })}
                </div>
              </section>

              <section className="case-block">
                <p className="case-kicker">Product business case</p>
                <article className="case-product">
                  <header>
                    <b>{selectedService.name}</b>
                    <em>{enabled.has(selected) ? 'On' : 'Off'}</em>
                  </header>
                  <dl>
                    <div>
                      <dt>Buyer & department</dt>
                      <dd>{detail.buyer}</dd>
                    </div>
                    <div>
                      <dt>Why {brief?.utility.name} needs it</dt>
                      <dd>{detail.why}</dd>
                    </div>
                    <div>
                      <dt>The dollar math</dt>
                      <dd>{detail.math}</dd>
                    </div>
                    <div>
                      <dt>What breaks if dropped</dt>
                      <dd>{detail.breaks}</dd>
                    </div>
                  </dl>
                </article>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
