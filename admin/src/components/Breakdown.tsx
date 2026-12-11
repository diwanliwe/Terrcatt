import { fmtInt, fmtPercent } from '../format';
import { label } from '../labels';

interface Props {
  title: string;
  counts: Record<string, number>;
  labels: Record<string, string>;
  /** Denominator for the percentages (participants in the period). Roles are
   *  multi-select, so their shares can add up to more than 100 %. */
  total: number;
}

/** Plausible-style list: label over a light bar, count, share. */
export function Breakdown({ title, counts, labels, total }: Props) {
  const rows = Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const max = Math.max(1, ...rows.map(([, n]) => n));

  return (
    <section className="card breakdown">
      <div className="breakdown-head">
        <h2>{title}</h2>
        <div className="cols">
          <span className="col-n">Part.</span>
          <span className="col-p">%</span>
        </div>
      </div>
      {rows.length === 0 ? (
        <div className="subtle">Aucune donnée sur la période.</div>
      ) : (
        <div className="bd-rows">
          {rows.map(([code, n]) => (
            <div className="bd-row" key={code}>
              <div className="bd-bar">
                <div className="bd-fill" style={{ width: `${(n / max) * 100}%` }} />
                <span className="bd-label" title={label(labels, code)}>
                  {label(labels, code)}
                </span>
              </div>
              <span className="col-n">{fmtInt(n)}</span>
              <span className="col-p">{total ? fmtPercent(n / total) : ''}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
