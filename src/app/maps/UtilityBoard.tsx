'use client';

import { useMemo, useState } from 'react';
import { formatMw, formatMwh, type UtilityDemand } from './demand';
import { typeBadge } from './palette';
import { fuelColor, type Fuel } from './plants';

export type BoardRow = UtilityDemand & {
  vsNormal: number;
  dailyMwh: number;
  price: number;
  spark: number[];
  fuelMix: { fuel: Fuel; share: number }[];
};

type SortKey = 'rank' | 'name' | 'demandMw' | 'vsNormal' | 'dailyMwh' | 'tempF' | 'price';

function Sparkline({ values }: { values: number[] }) {
  const width = 88;
  const height = 22;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const span = Math.max(0.001, max - min);
  const points = values
    .map((value, index) => {
      const x = (index / Math.max(1, values.length - 1)) * width;
      const y = height - ((value - min) / span) * (height - 2) - 1;
      return x.toFixed(1) + ',' + y.toFixed(1);
    })
    .join(' ');
  return (
    <svg className="board-spark" viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true">
      <polyline fill="none" stroke="#7dd3fc" strokeWidth="1.4" points={points} />
    </svg>
  );
}

export function UtilityBoard({
  rows,
  stats,
  onSelect,
  onClose,
}: {
  rows: BoardRow[];
  stats: {
    loadGw: number;
    mix: { fuel: Fuel; share: number }[];
    avgPrice: number;
    stressedIso: string;
    hottest: string;
    coldest: string;
  };
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [stateFilter, setStateFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [sortKey, setSortKey] = useState<SortKey>('demandMw');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(0);
  const pageSize = 40;

  const states = useMemo(() => [...new Set(rows.map((row) => row.state).filter(Boolean))].sort(), [rows]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const next = rows.filter((row) => {
      if (stateFilter !== 'all' && row.state !== stateFilter) return false;
      if (typeFilter !== 'all' && typeBadge(row.type) !== typeFilter) return false;
      if (!needle) return true;
      return row.name.toLowerCase().includes(needle) || row.state.toLowerCase().includes(needle);
    });
    next.sort((a, b) => {
      const dir = sortDir === 'asc' ? 1 : -1;
      if (sortKey === 'name') return a.name.localeCompare(b.name) * dir;
      if (sortKey === 'rank') return (b.demandMw - a.demandMw) * dir;
      return ((a[sortKey] as number) - (b[sortKey] as number)) * dir;
    });
    return next;
  }, [query, rows, sortDir, sortKey, stateFilter, typeFilter]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pages - 1);
  const visible = filtered.slice(safePage * pageSize, safePage * pageSize + pageSize);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((value) => (value === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir(key === 'name' ? 'asc' : 'desc');
    }
    setPage(0);
  };

  return (
    <section className="utility-board" aria-label="Utility board">
      <header className="utility-board-head">
        <div>
          <p className="sandbox-kicker">Utility Board</p>
          <h2>US local utilities</h2>
        </div>
        <button type="button" className="utility-board-close" onClick={onClose}>
          Map
        </button>
      </header>
      <div className="utility-board-stats">
        <div>
          <span>Total US Load</span>
          <b>{stats.loadGw.toFixed(1)} GW</b>
        </div>
        <div>
          <span>Live Generation Mix</span>
          <div className="board-mix" aria-hidden="true">
            {stats.mix.map((item) => (
              <i key={item.fuel} style={{ width: item.share * 100 + '%', background: fuelColor[item.fuel] }} />
            ))}
          </div>
        </div>
        <div>
          <span>Avg Wholesale</span>
          <b>${stats.avgPrice.toFixed(0)}/MWh</b>
        </div>
        <div>
          <span>Most Stressed ISO</span>
          <b>{stats.stressedIso}</b>
        </div>
        <div>
          <span>Hottest / Coldest</span>
          <b>
            {stats.hottest} · {stats.coldest}
          </b>
        </div>
      </div>
      <div className="utility-board-filters">
        <input
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(0);
          }}
          placeholder="Search utilities"
          aria-label="Search utilities"
        />
        <select
          value={stateFilter}
          onChange={(event) => {
            setStateFilter(event.target.value);
            setPage(0);
          }}
          aria-label="Filter by state"
        >
          <option value="all">All states</option>
          {states.map((state) => (
            <option key={state} value={state}>
              {state}
            </option>
          ))}
        </select>
        <select
          value={typeFilter}
          onChange={(event) => {
            setTypeFilter(event.target.value);
            setPage(0);
          }}
          aria-label="Filter by utility type"
        >
          <option value="all">All types</option>
          <option value="IOU">IOU</option>
          <option value="Co-op">Co-op</option>
          <option value="Muni">Muni</option>
        </select>
      </div>
      <div className="utility-board-table-wrap">
        <table className="utility-board-table">
          <thead>
            <tr>
              <th>
                <button type="button" onClick={() => toggleSort('rank')}>
                  #
                </button>
              </th>
              <th>
                <button type="button" onClick={() => toggleSort('name')}>
                  Utility
                </button>
              </th>
              <th>
                <button type="button" onClick={() => toggleSort('demandMw')}>
                  Live Demand
                </button>
              </th>
              <th>
                <button type="button" onClick={() => toggleSort('vsNormal')}>
                  vs Normal
                </button>
              </th>
              <th>
                <button type="button" onClick={() => toggleSort('dailyMwh')}>
                  24h MWh
                </button>
              </th>
              <th>
                <button type="button" onClick={() => toggleSort('tempF')}>
                  Temp
                </button>
              </th>
              <th>
                <button type="button" onClick={() => toggleSort('price')}>
                  Est. $/MWh
                </button>
              </th>
              <th>Fuel Mix</th>
              <th>72h Load</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row, index) => (
              <tr key={row.id}>
                <td>{safePage * pageSize + index + 1}</td>
                <td>
                  <button type="button" className="board-name" onClick={() => onSelect(row.id)}>
                    <b>{row.name}</b>
                    <small>
                      {row.state} · {typeBadge(row.type)}
                    </small>
                  </button>
                </td>
                <td>{formatMw(row.demandMw)}</td>
                <td className={row.vsNormal >= 0 ? 'is-up' : 'is-down'}>
                  {row.vsNormal >= 0 ? '+' : ''}
                  {row.vsNormal.toFixed(1)}%
                </td>
                <td>{formatMwh(row.dailyMwh)}</td>
                <td>{Math.round(row.tempF)}°F</td>
                <td>${row.price.toFixed(0)}</td>
                <td>
                  <div className="board-mix" aria-hidden="true">
                    {row.fuelMix.map((item) => (
                      <i key={item.fuel} style={{ width: item.share * 100 + '%', background: fuelColor[item.fuel] }} />
                    ))}
                  </div>
                </td>
                <td>
                  <Sparkline values={row.spark} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <footer className="utility-board-pager">
        <button type="button" disabled={safePage <= 0} onClick={() => setPage((value) => Math.max(0, value - 1))}>
          Previous
        </button>
        <span>
          {filtered.length.toLocaleString()} utilities · page {safePage + 1} / {pages}
        </span>
        <button
          type="button"
          disabled={safePage >= pages - 1}
          onClick={() => setPage((value) => Math.min(pages - 1, value + 1))}
        >
          Next
        </button>
      </footer>
    </section>
  );
}

export function CompactSpark({ values }: { values: number[] }) {
  return <Sparkline values={values} />;
}
