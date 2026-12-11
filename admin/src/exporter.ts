import { strToU8, zipSync } from 'fflate';
import { Dataset, ExportFilters, PERIODS, fetchExport } from './api';
import { CARDS, CARD_BY_ID } from './cards';
import { todayStamp } from './format';
import { LANGUAGE_LABELS, ROLE_LABELS } from './labels';

/** What the Export page can produce. 'cards' is computed here from the votes. */
export type ExportItem = Dataset | 'cards';
export type ExportFormat = 'csv' | 'xlsx' | 'json';

type Row = Record<string, unknown>;

export const ITEMS: { id: ExportItem; label: string; file: string; personal?: boolean }[] = [
  { id: 'votes', label: 'Votes', file: 'votes' },
  { id: 'participants', label: 'Participants', file: 'participants' },
  { id: 'cards', label: 'Synthèse par carte', file: 'synthese_cartes' },
  { id: 'events', label: 'Journal complet des événements', file: 'evenements' },
  { id: 'messages', label: 'Messages', file: 'messages', personal: true },
];

/** Column order of each file (also documents them in the README). */
const COLUMNS: Record<ExportItem, string[]> = {
  votes: ['user_id', 'run', 'card_id', 'card_name', 'value', 'study_score', 'voted_at', 'roles', 'territory_link', 'source', 'language'],
  participants: ['user_id', 'created_at', 'onboarded_at', 'roles', 'territory_link', 'source', 'source_other', 'language', 'runs', 'finished_runs'],
  cards: ['card_id', 'card_name', 'votes', 'n_minus2', 'n_minus1', 'n_0', 'n_plus1', 'n_plus2', 'mean', 'study_score', 'gap'],
  events: ['user_id', 'idx', 'run', 'type', 'card_id', 'value', 'other_id', 'at'],
  messages: ['id', 'created_at', 'name', 'email', 'language', 'message', 'user_id'],
};

function enrichVotes(rows: Row[]): Row[] {
  return rows.map((r) => {
    const card = CARD_BY_ID.get(r.card_id as number);
    return { ...r, card_name: card?.name ?? '', study_score: card?.study ?? '' };
  });
}

function cardSummary(votes: Row[]): Row[] {
  return CARDS.map((c) => {
    const values = votes.filter((v) => v.card_id === c.id).map((v) => v.value as number);
    const n = values.length;
    const count = (x: number) => values.filter((v) => v === x).length;
    const mean = n ? values.reduce((a, b) => a + b, 0) / n : null;
    return {
      card_id: c.id,
      card_name: c.name,
      votes: n,
      n_minus2: count(-2),
      n_minus1: count(-1),
      n_0: count(0),
      n_plus1: count(1),
      n_plus2: count(2),
      mean: mean === null ? '' : Number(mean.toFixed(3)),
      study_score: c.study,
      gap: mean === null ? '' : Number(Math.abs(mean - c.study).toFixed(3)),
    };
  });
}

/** Fetches every selected dataset (votes once, even when the summary needs it too). */
export async function loadData(items: ExportItem[], filters: ExportFilters): Promise<Map<ExportItem, Row[]>> {
  const out = new Map<ExportItem, Row[]>();
  const needVotes = items.includes('votes') || items.includes('cards');
  const datasets = items.filter((i): i is Dataset => i !== 'cards' && i !== 'votes');
  const [votes, ...rest] = await Promise.all([
    needVotes ? fetchExport('votes', filters).then(enrichVotes) : Promise.resolve([]),
    ...datasets.map((d) => fetchExport(d, filters)),
  ]);
  if (items.includes('votes')) out.set('votes', votes);
  datasets.forEach((d, i) => out.set(d, rest[i]));
  if (items.includes('cards')) out.set('cards', cardSummary(votes));
  // Keep the page's order.
  return new Map(ITEMS.filter((i) => out.has(i.id)).map((i) => [i.id, out.get(i.id)!]));
}

function csvCell(v: unknown): string {
  if (v === null || v === undefined) return '';
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** RFC 4180, comma-separated, UTF-8 with BOM so Excel reads the accents. */
function toCsv(item: ExportItem, rows: Row[]): string {
  const cols = COLUMNS[item];
  const lines = [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))];
  return '﻿' + lines.join('\r\n') + '\r\n';
}

function ordered(item: ExportItem, rows: Row[]): Row[] {
  const cols = COLUMNS[item];
  return rows.map((r) => Object.fromEntries(cols.map((c) => [c, r[c] ?? null])));
}

function readme(data: Map<ExportItem, Row[]>, filters: ExportFilters): string {
  const period = PERIODS.find((p) => p.value === filters.period)?.label ?? filters.period;
  const lines = [
    'Terrcatt : export de données',
    `Date de l'export : ${new Date().toISOString()}`,
    '',
    'Filtres',
    `  Période : ${period}`,
    `  Profil : ${filters.role ? ROLE_LABELS[filters.role] ?? filters.role : 'tous'}`,
    `  Langue : ${filters.language ? LANGUAGE_LABELS[filters.language] ?? filters.language : 'toutes'}`,
    `  Uniquement les parties terminées : ${filters.finishedOnly ? 'oui' : 'non'}`,
    '',
    'Définitions',
    '  vote : la dernière note (de -2 à +2) donnée à une carte dans une partie (run).',
    '         Le bouton retour permet de changer une note : seule la dernière compte.',
    '  partie terminée : une partie où les 18 cartes ont une note.',
    "  user_id : identifiant anonyme du participant (un par appareil).",
    "  roles : profils choisis à l'accueil, séparés par | (choix multiple).",
    '  study_score : note de référence de l\'étude (M. Cohen).',
    '  gap : |moyenne - study_score|.',
    '  Les dates sont en UTC (ISO 8601).',
    '',
    'Fichiers',
    ...[...data.entries()].map(([item, rows]) => {
      const meta = ITEMS.find((i) => i.id === item)!;
      return `  ${meta.file} (${rows.length} lignes) : ${COLUMNS[item].join(', ')}`;
    }),
  ];
  if (data.has('messages')) {
    lines.push('', 'ATTENTION : messages contient des données personnelles (noms, e-mails). Ne pas diffuser.');
  }
  return lines.join('\n') + '\n';
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Builds the file(s) and triggers the browser download. Returns the file name. */
export async function exportData(items: ExportItem[], filters: ExportFilters, format: ExportFormat): Promise<string> {
  const data = await loadData(items, filters);
  const base = `terrcatt_${todayStamp()}`;
  const fileOf = (item: ExportItem) => ITEMS.find((i) => i.id === item)!.file;

  if (format === 'json') {
    const payload: Record<string, unknown> = { exported_at: new Date().toISOString(), filters };
    data.forEach((rows, item) => (payload[fileOf(item)] = ordered(item, rows)));
    const name = `${base}.json`;
    download(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }), name);
    return name;
  }

  if (format === 'xlsx') {
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    data.forEach((rows, item) => {
      const sheet = XLSX.utils.json_to_sheet(ordered(item, rows), { header: COLUMNS[item] });
      XLSX.utils.book_append_sheet(wb, sheet, fileOf(item).slice(0, 31));
    });
    const lisez = XLSX.utils.aoa_to_sheet(readme(data, filters).split('\n').map((l) => [l]));
    XLSX.utils.book_append_sheet(wb, lisez, 'LISEZ-MOI');
    const name = `${base}.xlsx`;
    const bytes = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
    download(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name);
    return name;
  }

  // CSV: one file alone is downloaded as is; several go into a zip with a README.
  if (data.size === 1) {
    const [[item, rows]] = [...data.entries()];
    const name = `${base}_${fileOf(item)}.csv`;
    download(new Blob([toCsv(item, rows)], { type: 'text/csv;charset=utf-8' }), name);
    return name;
  }
  const files: Record<string, Uint8Array> = { 'LISEZ-MOI.txt': strToU8(readme(data, filters)) };
  data.forEach((rows, item) => (files[`${fileOf(item)}.csv`] = strToU8(toCsv(item, rows))));
  const name = `${base}.zip`;
  const zipped = zipSync(files, { level: 6 });
  download(new Blob([zipped as BlobPart], { type: 'application/zip' }), name);
  return name;
}
