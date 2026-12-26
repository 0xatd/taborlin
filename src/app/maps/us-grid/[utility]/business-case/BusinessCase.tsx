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
  exposureLedger,
  exposureShare,
  productCase,
  roiContext,
  stageCovered,
  stageDetail,
  stageServicesLabel,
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
  const share = input ? exposureShare(input, enabled) : null;
  const roi = input ? roiContext(input, enabled) : null;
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
          {brief && (
            <div className="case-context">
              <p>
                {brief.reliability.saidiHours.toFixed(1)}h SAIDI · {brief.disturbances.count} FEMA {brief.disturbances.window}
              </p>
              <p>
                Top NRI {Object.entries(brief.risk.profile)
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 3)
                  .map(([key, score]) => key[0].toUpperCase() + key.slice(1) + ' ' + score)
                  .join(' · ')}
              </p>
            </div>
          )}
        </aside>
        <div className="case-main">
          {!input || !detail || !ledger || !share || !roi ? (
            <p className="case-kicker">Loading</p>
          ) : (
            <>
              <section className="case-block" aria-live="polite">
                <p className="case-kicker">Exposure summary</p>
                <div className="case-hero">
                  <div className="case-hero-bar" title={FORMULA_NOTE}>
                    <div className="case-hero-track" role="img" aria-label={'Protected ' + Math.round(share.protectedPct) + ' percent, exposed ' + Math.round(share.exposedPct) + ' percent'}>
                      <b className="is-protected" style={{ width: share.protectedPct + '%' }} />
                      <b className="is-exposed" style={{ width: share.exposedPct + '%' }} />
                    </div>
                    <div className="case-hero-legend">
                      <span>
                        <i className="is-protected" />
                        Protected
                      </span>
                      <span>
                        <i className="is-exposed" />
                        Exposed
                      </span>
                    </div>
                  </div>
                  <div className="case-metrics">
                    <article>
                      <b>{ledger.totalDisplay}</b>
                      <span>Est. annual exposure</span>
                    </article>
                    <article>
                      <b>
                        {decisions} / {DECISIONS.length}
                      </b>
                      <span>Decisions covered</span>
                    </article>
                    <article>
                      <b>
                        {departments} / {DEPARTMENTS.length}
                      </b>
                      <span>Departments protected</span>
                    </article>
                  </div>
                </div>
                <p className="case-roi">
                  Est. mitigated exposure {roi.mitigatedDisplay}/yr vs typical enterprise stack {roi.stackDisplay}/yr · {roi.paybackDisplay} payback
                </p>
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
                <p className="case-kicker">Storm timeline</p>
                <div className="case-track">
                  {STAGES.map((stage) => {
                    const covered = stageCovered(stage, enabled);
                    return (
                      <article key={stage.id} className={'case-stage' + (covered ? ' is-covered' : ' is-blind')}>
                        <i className="case-node" />
                        <p className="case-stage-kicker">{stage.kicker}</p>
                        <b>{stage.title}</b>
                        <span>{stageDetail(stage, input.profile)}</span>
                        <small>{stageServicesLabel(stage)}</small>
                        {covered ? <em className="case-covered">Covered</em> : <em className="case-blind">Blind spot</em>}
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
                      <dt>Buyer</dt>
                      <dd>{detail.buyer}</dd>
                    </div>
                    <div>
                      <dt>Trigger perils</dt>
                      <dd className="case-pills">
                        {detail.perils.map((peril) => (
                          <span key={peril.key}>
                            {peril.label} {peril.score}
                          </span>
                        ))}
                      </dd>
                    </div>
                    <div>
                      <dt>Operational lever</dt>
                      <dd>{detail.lever}</dd>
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
