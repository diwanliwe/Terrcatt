import { useState } from 'react';
import { Filters, fetchParticipants } from '../api';
import { fmtDate, fmtDateTime, fmtInt } from '../format';
import { LANGUAGE_LABELS, ROLE_LABELS, SOURCE_LABELS, TERRITORY_LABELS, label } from '../labels';
import { useAsync } from '../useAsync';
import { ErrorBanner, Loading } from './shared';

const PAGE = 100;

export function Participants({ filters }: { filters: Filters }) {
  const state = useAsync(() => fetchParticipants(filters), [filters.period, filters.role]);
  const [shown, setShown] = useState(PAGE);

  if (!state.data) {
    return state.status === 'error' ? <ErrorBanner error={state.error} /> : <Loading />;
  }
  const rows = state.data;

  return (
    <div className={`stack${state.status === 'loading' ? ' loading' : ''}`}>
      {state.status === 'error' && <ErrorBanner error={state.error} />}
      <section className="card">
        {rows.length === 0 ? (
          <div className="empty">Aucun participant sur la période.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Arrivée</th>
                  <th>Profils</th>
                  <th>Lien au territoire</th>
                  <th>Découverte</th>
                  <th>Langue</th>
                  <th className="num">Parties terminées</th>
                  <th className="num">Cartes notées</th>
                  <th>Dernier vote</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, shown).map((p) => (
                  <tr key={p.user_id} title={p.user_id}>
                    <td>{fmtDate(p.created_at)}</td>
                    <td>
                      {p.roles?.length ? (
                        <div className="chips">
                          {p.roles.map((r) => (
                            <span className="chip" key={r}>
                              {label(ROLE_LABELS, r)}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="faint">{p.onboarded_at ? label(ROLE_LABELS, null) : 'Accueil non terminé'}</span>
                      )}
                    </td>
                    <td>{p.territory_link ? label(TERRITORY_LABELS, p.territory_link) : ''}</td>
                    <td title={p.source_other ?? undefined}>
                      {p.source ? label(SOURCE_LABELS, p.source) : ''}
                      {p.source_other ? <span className="faint"> ({p.source_other})</span> : null}
                    </td>
                    <td>{p.language ? label(LANGUAGE_LABELS, p.language) : ''}</td>
                    <td className="num">
                      {fmtInt(p.finished_runs)}
                      {p.runs > p.finished_runs ? <span className="faint"> / {fmtInt(p.runs)}</span> : null}
                    </td>
                    <td className="num">{fmtInt(p.best_cards)}&nbsp;/ 18</td>
                    <td className="subtle">{p.last_vote_at ? fmtDateTime(p.last_vote_at) : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="legend">
          <span>
            {fmtInt(rows.length)} participant{rows.length > 1 ? 's' : ''} arrivé{rows.length > 1 ? 's' : ''} sur la période
            {shown < rows.length ? `, ${fmtInt(shown)} affichés` : ''}. Parties terminées / commencées&nbsp;; cartes notées dans la meilleure partie.
          </span>
          {shown < rows.length && (
            <button className="button secondary" onClick={() => setShown(shown + PAGE)}>
              Afficher {fmtInt(Math.min(PAGE, rows.length - shown))} de plus
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
