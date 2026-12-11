const nf = new Intl.NumberFormat('fr-FR');
const nf1 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const fmtInt = (n: number) => nf.format(n);

/** +1,3 / −0,4 / 0,0 (true minus sign, French decimal comma). */
export function fmtSigned(n: number): string {
  const s = nf1.format(Math.abs(n));
  if (Math.abs(n) < 0.05) return s;
  return (n > 0 ? '+' : '−') + s;
}

export const fmtOne = (n: number) => nf1.format(n);

export function fmtPercent(ratio: number): string {
  return `${nf.format(Math.round(ratio * 100))} %`;
}

const dateFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'Europe/Paris' });
const dateTimeFmt = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris',
});
const longDateFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Paris' });

/** "2026-11-24" (a Paris calendar day) → "24 nov." */
export function fmtDay(day: string): string {
  return dateFmt.format(new Date(`${day}T12:00:00Z`));
}

export const fmtDateTime = (iso: string) => dateTimeFmt.format(new Date(iso));
export const fmtDate = (iso: string) => longDateFmt.format(new Date(iso));

/** Today in Paris as YYYY-MM-DD, for file names. */
export function todayStamp(): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(new Date());
}
