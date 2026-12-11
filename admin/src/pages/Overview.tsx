import { Filters, Kpis, fetchOverview } from '../api';
import { Breakdown } from '../components/Breakdown';
import { LineChart } from '../components/LineChart';
import { fmtInt, fmtPercent } from '../format';
import { LANGUAGE_LABELS, ROLE_LABELS, SOURCE_LABELS, TERRITORY_LABELS } from '../labels';
import { useAsync } from '../useAsync';
import { ErrorBanner, Loading } from './shared';

function Delta({ now, before, kind }: { now: number | null; before: number | null | undefined; kind: 'count' | 'ratio' }) {
  if (now === null || before === null || before === undefined) return null;
  if (kind === 'ratio') {
    const pts = Math.round((now - before) * 100);
    if (pts === 0) return <span className="delta flat">= 0 pt</span>;
    return (
      <span className={`delta ${pts > 0 ? 'up' : 'down'}`}>
        {pts > 0 ? '↑' : '↓'} {Math.abs(pts)}&nbsp;pt{Math.abs(pts) > 1 ? 's' : ''}
      </span>
    );
  }
  if (before === 0) return null;
  const pct = Math.round(((now - before) / before) * 100);
  if (pct === 0) return <span className="delta flat">= 0&nbsp;%</span>;
  return (
    <span className={`delta ${pct > 0 ? 'up' : 'down'}`}>
      {pct > 0 ? '↑' : '↓'} {fmtInt(Math.abs(pct))}&nbsp;%
    </span>
  );
}

const KPI_DEFS: { key: keyof Kpis; label: string; kind: 'count' | 'ratio'; hint: string }[] = [
  { key: 'participants', label: 'Participants', kind: 'count', hint: 'Nouveaux participants sur la période' },
  { key: 'finished_runs', label: 'Parties terminées', kind: 'count', hint: 'Parties où les 18 cartes ont été notées' },
  { key: 'votes', label: 'Votes', kind: 'count', hint: 'Dernière note donnée à chaque carte, par partie' },
  {
    key: 'completion',
    label: 'Taux de complétion',
    kind: 'ratio',
    hint: 'Part des nouveaux participants qui ont terminé au moins une partie',
  },
];

export function Overview({ filters }: { filters: Filters }) {
  const state = useAsync(() => fetchOverview(filters), [filters.period, filters.role]);
  const data = state.data;

  if (!data) {
    return state.status === 'error' ? <ErrorBanner error={state.error} /> : <Loading />;
  }

  const total = data.kpis.participants;
  return (
    <div className={`stack${state.status === 'loading' ? ' loading' : ''}`}>
      {state.status === 'error' && <ErrorBanner error={state.error} />}
      <section className="card">
        <div className="kpis">
          {KPI_DEFS.map((k, i) => {
            const v = data.kpis[k.key];
            return (
              <div key={k.key} className={`kpi${i === 0 ? ' selected' : ''}`} title={k.hint}>
                <span className="kpi-label">{k.label}</span>
                <div className="kpi-value-row">
                  <span className="kpi-value">
                    {v === null ? 'n.d.' : k.kind === 'ratio' ? fmtPercent(v) : fmtInt(v)}
                  </span>
                  <Delta now={v} before={data.previous?.[k.key]} kind={k.kind} />
                </div>
              </div>
            );
          })}
        </div>
        <LineChart series={data.series.map((p) => ({ day: p.day, value: p.participants }))} unit="participants" />
      </section>

      <div className="grid-2">
        <Breakdown title="Profils" counts={data.breakdowns.roles} labels={ROLE_LABELS} total={total} />
        <Breakdown title="Découverte" counts={data.breakdowns.source} labels={SOURCE_LABELS} total={total} />
      </div>
      <div className="grid-2">
        <Breakdown title="Langue" counts={data.breakdowns.language} labels={LANGUAGE_LABELS} total={total} />
        <Breakdown title="Lien au territoire" counts={data.breakdowns.territory} labels={TERRITORY_LABELS} total={total} />
      </div>
    </div>
  );
}
