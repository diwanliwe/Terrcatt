import type { SupabaseClient } from '@supabase/supabase-js';
import { clientFor } from './supabase';

let client: SupabaseClient | null = null;

/** Called after sign-in (and with null on sign-out). */
export function setPassword(password: string | null) {
  client = password ? clientFor(password) : null;
}

/** Period options shared by every page. Rolling windows ending now. */
export type Period = '7d' | '30d' | '90d' | 'all';

export const PERIODS: { value: Period; label: string }[] = [
  { value: '7d', label: '7 derniers jours' },
  { value: '30d', label: '30 derniers jours' },
  { value: '90d', label: '90 derniers jours' },
  { value: 'all', label: 'Depuis le début' },
];

const PERIOD_DAYS: Record<Exclude<Period, 'all'>, number> = { '7d': 7, '30d': 30, '90d': 90 };

/** ISO start of the window, or null for « Depuis le début ». */
export function periodStart(period: Period): string | null {
  if (period === 'all') return null;
  return new Date(Date.now() - PERIOD_DAYS[period] * 86_400_000).toISOString();
}

export interface Filters {
  period: Period;
  /** Role code, null = all profiles. */
  role: string | null;
}

export interface Kpis {
  participants: number;
  finished_runs: number;
  votes: number;
  /** Share of the period's participants with at least one finished run; null when none. */
  completion: number | null;
}

export interface Overview {
  from: string;
  to: string;
  kpis: Kpis;
  previous: Kpis | null;
  series: { day: string; participants: number }[];
  breakdowns: Record<'roles' | 'source' | 'language' | 'territory', Record<string, number>>;
}

export interface CardStats {
  card_id: number;
  votes: number;
  mean: number;
  counts: Record<'-2' | '-1' | '0' | '1' | '2', number>;
}

export interface ParticipantRow {
  user_id: string;
  created_at: string;
  onboarded_at: string | null;
  roles: string[] | null;
  territory_link: string | null;
  source: string | null;
  source_other: string | null;
  language: string | null;
  runs: number;
  finished_runs: number;
  best_cards: number;
  last_vote_at: string | null;
}

export interface MessageRow {
  id: number;
  created_at: string;
  name: string | null;
  email: string | null;
  message: string;
  language: string | null;
  user_id: string;
}

export type Dataset = 'votes' | 'participants' | 'events' | 'messages';

export interface ExportFilters {
  period: Period;
  role: string | null;
  language: string | null;
  finishedOnly: boolean;
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  if (!client) throw new ForbiddenError();
  const { data, error } = await client.rpc(fn, args);
  if (error) {
    if (error.code === '42501' || /forbidden/i.test(error.message)) throw new ForbiddenError();
    throw new Error(error.message);
  }
  return data as T;
}

export class ForbiddenError extends Error {
  constructor() {
    super('forbidden');
  }
}

export const isAdmin = () => rpc<boolean>('is_admin', {});

const windowArgs = (f: Filters) => ({ p_from: periodStart(f.period), p_to: null, p_role: f.role });

export const fetchOverview = (f: Filters) => rpc<Overview>('admin_overview', windowArgs(f));
export const fetchCards = (f: Filters) => rpc<CardStats[]>('admin_cards', windowArgs(f));
export const fetchParticipants = (f: Filters) => rpc<ParticipantRow[]>('admin_participants', windowArgs(f));
export const fetchMessages = (f: Pick<Filters, 'period'>) =>
  rpc<MessageRow[]>('admin_messages', { p_from: periodStart(f.period), p_to: null });

function exportArgs(dataset: Dataset, f: ExportFilters, countOnly: boolean) {
  return {
    p_dataset: dataset,
    p_from: periodStart(f.period),
    p_to: null,
    p_role: f.role,
    p_language: f.language,
    p_finished_only: f.finishedOnly,
    p_count_only: countOnly,
  };
}

export const countExport = (dataset: Dataset, f: ExportFilters) =>
  rpc<number>('admin_export', exportArgs(dataset, f, true));

export const fetchExport = (dataset: Dataset, f: ExportFilters) =>
  rpc<Record<string, unknown>[]>('admin_export', exportArgs(dataset, f, false));
