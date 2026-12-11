import { useState } from 'react';
import { CardStats, Filters, fetchCards } from '../api';
import { CARDS, SCORE_SCALE } from '../cards';
import { fmtInt, fmtOne, fmtSigned } from '../format';
import { useAsync } from '../useAsync';
import { ErrorBanner, Loading } from './shared';

type SortKey = 'id' | 'votes' | 'mean' | 'gap';

interface Row {
  id: number;
  name: string;
  study: number;
  stats: CardStats | undefined;
  gap: number | null;
}

/** Gaps of 1 point or more are shown in bold (same threshold as « Regard différent » in the app). */
const STRONG_GAP = 1;

export function Cards({ filters }: { filters: Filters }) {
  const state = useAsync(() => fetchCards(filters), [filters.period, filters.role]);
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'gap', desc: true });

  if (!state.data) {
    return state.status === 'error' ? <ErrorBanner error={state.error} /> : <Loading />;
  }

  const byId = new Map(state.data.map((c) => [c.card_id, c]));
  const rows: Row[] = CARDS.map((c) => {
    const stats = byId.get(c.id);
    return { ...c, stats, gap: stats ? Math.abs(stats.mean - c.study) : null };
  });

  const value = (r: Row): number => {
    switch (sort.key) {
      case 'id':
        return r.id;
      case 'votes':
        return r.stats?.votes ?? -1;
      case 'mean':
        return r.stats?.mean ?? -99;
      case 'gap':
        return r.gap ?? -1;
    }
  };
  rows.sort((a, b) => (sort.desc ? value(b) - value(a) : value(a) - value(b)) || a.id - b.id);

  const header = (key: SortKey, text: string, className = '') => {
    const active = sort.key === key;
    return (
      <th
        className={`sortable ${className}${active ? ' sorted' : ''}`}
        onClick={() => setSort(active ? { key, desc: !sort.desc } : { key, desc: key !== 'id' })}
        aria-sort={active ? (sort.desc ? 'descending' : 'ascending') : 'none'}
      >
        {text}
        {active ? (sort.desc ? ' ↓' : ' ↑') : ''}
      </th>
    );
  };

  return (
    <div className={`stack${state.status === 'loading' ? ' loading' : ''}`}>
      {state.status === 'error' && <ErrorBanner error={state.error} />}
      <section className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {header('id', 'N°')}
                <th>Carte</th>
                {header('votes', 'Votes', 'num')}
                <th>
                  Répartition <span className="faint">&nbsp;−2 → +2</span>
                </th>
                {header('mean', 'Moyenne', 'num')}
                <th className="num">Étude</th>
                {header('gap', 'Écart', 'num')}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="faint">{r.id}</td>
                  <td>{r.name}</td>
                  <td className="num">{fmtInt(r.stats?.votes ?? 0)}</td>
                  <td>
                    <Distribution stats={r.stats} />
                  </td>
                  <td className="num medium">{r.stats ? fmtSigned(r.stats.mean) : ''}</td>
                  <td className="num subtle">{fmtSigned(r.study).replace(',0', '')}</td>
                  <td className={`num ${r.gap !== null && r.gap >= STRONG_GAP ? 'strong' : 'subtle'}`}>
                    {r.gap !== null ? fmtOne(r.gap) : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="legend">
          <div className="legend-items">
            {SCORE_SCALE.map((s) => (
              <span key={s.value}>
                <span className="swatch" style={{ background: s.color }} />
                {s.label}
              </span>
            ))}
          </div>
          <span>Écart = |moyenne − étude|. En gras&nbsp;: écart ≥ 1. Un vote = la dernière note donnée à la carte dans une partie.</span>
        </div>
      </section>
    </div>
  );
}

function Distribution({ stats }: { stats: CardStats | undefined }) {
  if (!stats || stats.votes === 0) return <div className="dist" />;
  return (
    <div
      className="dist"
      title={SCORE_SCALE.map((s) => `${s.label} : ${stats.counts[String(s.value) as keyof CardStats['counts']]}`).join('\n')}
    >
      {SCORE_SCALE.map((s) => {
        const n = stats.counts[String(s.value) as keyof CardStats['counts']];
        return <div key={s.value} style={{ width: `${(n / stats.votes) * 100}%`, background: s.color }} />;
      })}
    </div>
  );
}
