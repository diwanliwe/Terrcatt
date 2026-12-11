/** French labels for the codes stored in participants (see i18n/fr.ts, onboarding). */

export const ROLE_LABELS: Record<string, string> = {
  resident: 'Habitant·e de la vallée',
  curious: 'Curieux·se',
  owner: 'Propriétaire de terrasses',
  researcher: 'Chercheur·se ou étudiant·e',
  'public-actor': 'Élu·e ou acteur public',
  'agri-professional': 'Pro. agriculture ou paysage',
};

export const SOURCE_LABELS: Record<string, string> = {
  'word-of-mouth': 'Bouche-à-oreille',
  university: 'Université, équipe de recherche',
  event: 'Atelier ou événement',
  'social-media': 'Réseaux sociaux',
  press: 'Presse ou média',
  'online-search': 'Recherche en ligne',
  other: 'Autre',
};

export const TERRITORY_LABELS: Record<string, string> = {
  roya: 'Vallée de la Roya',
  'similar-territory': 'Territoire similaire',
  'no-link': 'Aucun lien',
};

export const LANGUAGE_LABELS: Record<string, string> = {
  fr: 'Français',
  it: 'Italien',
  en: 'Anglais',
};

export const NONE_LABEL = 'Non renseigné';

export function label(map: Record<string, string>, code: string | null | undefined): string {
  if (!code || code === 'none') return NONE_LABEL;
  return map[code] ?? code;
}
