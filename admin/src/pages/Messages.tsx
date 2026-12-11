import { Filters, fetchMessages } from '../api';
import { fmtDateTime, fmtInt } from '../format';
import { LANGUAGE_LABELS, label } from '../labels';
import { useAsync } from '../useAsync';
import { ErrorBanner, Loading } from './shared';

/** Messages sent from the in-app contact page. Personal data: names and emails. */
export function Messages({ filters }: { filters: Filters }) {
  const state = useAsync(() => fetchMessages(filters), [filters.period]);

  if (!state.data) {
    return state.status === 'error' ? <ErrorBanner error={state.error} /> : <Loading />;
  }
  const rows = state.data;

  return (
    <div className={`stack${state.status === 'loading' ? ' loading' : ''}`}>
      {state.status === 'error' && <ErrorBanner error={state.error} />}
      <section className="card">
        {rows.length === 0 ? (
          <div className="empty">Aucun message sur la période.</div>
        ) : (
          <div className="messages">
            {rows.map((m) => (
              <article className="message" key={m.id}>
                <div className="message-head">
                  <span className="medium">{m.name || 'Sans nom'}</span>
                  {m.email && (
                    <a href={`mailto:${m.email}?subject=${encodeURIComponent('Votre message à Terrcatt')}`}>{m.email}</a>
                  )}
                  <span className="subtle">{fmtDateTime(m.created_at)}</span>
                  {m.language && <span className="chip">{label(LANGUAGE_LABELS, m.language)}</span>}
                </div>
                <p className="message-body">{m.message}</p>
              </article>
            ))}
          </div>
        )}
        <div className="legend">
          <span>
            {fmtInt(rows.length)} message{rows.length > 1 ? 's' : ''} sur la période. Ces messages contiennent des
            données personnelles (noms, e-mails)&nbsp;: ne pas les diffuser.
          </span>
        </div>
      </section>
    </div>
  );
}
