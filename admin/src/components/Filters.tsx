import { PERIODS, Period } from '../api';
import { ROLE_LABELS } from '../labels';

export function PeriodSelect({ value, onChange, tall }: { value: Period; onChange: (p: Period) => void; tall?: boolean }) {
  return (
    <select
      className={`select${tall ? ' tall' : ''}`}
      value={value}
      onChange={(e) => onChange(e.target.value as Period)}
      aria-label="Période"
    >
      {PERIODS.map((p) => (
        <option key={p.value} value={p.value}>
          {p.label}
        </option>
      ))}
    </select>
  );
}

export function RoleSelect({
  value,
  onChange,
  tall,
  allLabel = 'Tous les profils',
}: {
  value: string | null;
  onChange: (r: string | null) => void;
  tall?: boolean;
  allLabel?: string;
}) {
  return (
    <select
      className={`select${tall ? ' tall' : ''}`}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value || null)}
      aria-label="Profil"
    >
      <option value="">{allLabel}</option>
      {Object.entries(ROLE_LABELS).map(([code, name]) => (
        <option key={code} value={code}>
          {name}
        </option>
      ))}
    </select>
  );
}

export function DownloadIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
      <path d="M7 2v7M4 6.5L7 9.5L10 6.5M2.5 12h9" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
