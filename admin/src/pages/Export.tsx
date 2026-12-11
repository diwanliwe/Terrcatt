import { useEffect, useState } from 'react';
import { Dataset, ExportFilters, Period, countExport } from '../api';
import { DownloadIcon, PeriodSelect, RoleSelect } from '../components/Filters';
import { ExportFormat, ExportItem, ITEMS, exportData } from '../exporter';
import { fmtInt } from '../format';
import { LANGUAGE_LABELS } from '../labels';
import { ErrorBanner } from './shared';

const FORMATS: { value: ExportFormat; label: string }[] = [
  { value: 'csv', label: 'CSV' },
  { value: 'xlsx', label: 'Excel' },
  { value: 'json', label: 'JSON' },
];

export function Export({ initialPeriod, initialRole }: { initialPeriod: Period; initialRole: string | null }) {
  const [selected, setSelected] = useState<Set<ExportItem>>(new Set(['votes', 'participants']));
  const [filters, setFilters] = useState<ExportFilters>({
    period: initialPeriod,
    role: initialRole,
    language: null,
    finishedOnly: true,
  });
  const [format, setFormat] = useState<ExportFormat>('csv');
  const [counts, setCounts] = useState<Partial<Record<ExportItem, number>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [done, setDone] = useState<string | null>(null);

  // Line counts next to each dataset, refreshed when the filters change.
  useEffect(() => {
    let cancelled = false;
    setCounts({});
    const datasets: Dataset[] = ['votes', 'participants', 'events', 'messages'];
    Promise.all(datasets.map((d) => countExport(d, filters))).then(
      (ns) => {
        if (cancelled) return;
        const next: Partial<Record<ExportItem, number>> = { cards: 18 };
        datasets.forEach((d, i) => (next[d] = ns[i]));
        setCounts(next);
      },
      (e: Error) => !cancelled && setError(e),
    );
    return () => {
      cancelled = true;
    };
  }, [filters]);

  const toggle = (item: ExportItem) => {
    const next = new Set(selected);
    if (next.has(item)) next.delete(item);
    else next.add(item);
    setSelected(next);
    setDone(null);
  };

  const items = ITEMS.filter((i) => selected.has(i.id)).map((i) => i.id);
  const total = items.reduce((sum, i) => sum + (counts[i] ?? 0), 0);
  const countsReady = items.every((i) => counts[i] !== undefined);
  const personal = selected.has('messages');

  const run = async () => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      setDone(await exportData(items, filters, format));
    } catch (e) {
      setError(e as Error);
    } finally {
      setBusy(false);
    }
  };

  const set = (patch: Partial<ExportFilters>) => {
    setFilters({ ...filters, ...patch });
    setDone(null);
  };

  return (
    <div className="stack">
      {error && <ErrorBanner error={error} />}
      <section className="card">
        <div className="form-section">
          <div>
            <h2>Données</h2>
            <p>Un fichier par jeu de données.</p>
          </div>
          <div>
            {ITEMS.map((item) => (
              <label className="check-row" key={item.id}>
                <span className="checkbox">
                  <input type="checkbox" checked={selected.has(item.id)} onChange={() => toggle(item.id)} />
                </span>
                <span className="grow">{item.label}</span>
                {item.personal && <span className="warn">Noms et e-mails</span>}
                <span className="subtle">
                  {counts[item.id] === undefined ? '…' : `${fmtInt(counts[item.id]!)} lignes`}
                </span>
              </label>
            ))}
          </div>
        </div>

        <div className="form-section">
          <h2>Filtres</h2>
          <div className="fields">
            <label className="field">
              <span>Période</span>
              <PeriodSelect tall value={filters.period} onChange={(period) => set({ period })} />
            </label>
            <label className="field">
              <span>Profils</span>
              <RoleSelect tall allLabel="Tous" value={filters.role} onChange={(role) => set({ role })} />
            </label>
            <label className="field">
              <span>Langue</span>
              <select
                className="select tall"
                value={filters.language ?? ''}
                onChange={(e) => set({ language: e.target.value || null })}
              >
                <option value="">Toutes</option>
                {Object.entries(LANGUAGE_LABELS).map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="check-row">
            <span className="checkbox">
              <input
                type="checkbox"
                checked={filters.finishedOnly}
                onChange={(e) => set({ finishedOnly: e.target.checked })}
              />
            </span>
            <span>Uniquement les parties terminées (18 cartes notées)</span>
          </label>
        </div>

        <div className="form-section">
          <h2>Format</h2>
          <div className="segmented" role="radiogroup" aria-label="Format">
            {FORMATS.map((f) => (
              <button
                key={f.value}
                role="radio"
                aria-checked={format === f.value}
                className={format === f.value ? 'on' : ''}
                onClick={() => {
                  setFormat(f.value);
                  setDone(null);
                }}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="form-footer">
          <span className={done ? '' : 'subtle'}>
            {done ? (
              <>Téléchargé&nbsp;: {done}</>
            ) : items.length === 0 ? (
              'Choisissez au moins un jeu de données.'
            ) : (
              <>
                {items.length} fichier{items.length > 1 ? 's' : ''}
                {countsReady ? ` · ${fmtInt(total)} lignes` : ''}
                {personal ? (
                  <span className="warn"> · contient des données personnelles</span>
                ) : (
                  ' · données anonymes'
                )}
              </>
            )}
          </span>
          <button className="button large" disabled={busy || items.length === 0} onClick={run}>
            <DownloadIcon />
            {busy ? 'Préparation…' : format === 'csv' && items.length > 1 ? 'Télécharger (.zip)' : 'Télécharger'}
          </button>
        </div>
      </section>
    </div>
  );
}
