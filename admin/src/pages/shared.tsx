import { ForbiddenError } from '../api';

export function ErrorBanner({ error }: { error: Error }) {
  const text =
    error instanceof ForbiddenError
      ? "Accès refusé : cette adresse n'est pas autorisée."
      : `Impossible de charger les données (${error.message}).`;
  return <div className="banner">{text}</div>;
}

export function Loading() {
  return <div className="empty">Chargement…</div>;
}
