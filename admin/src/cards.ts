/**
 * The 18 cards and the study's reference score for each.
 * Copy of CARDS (context/CardContext.tsx) and GROUND_TRUTH_SCORES
 * (components/results/resultsData.ts): keep the three in sync.
 */
export const CARDS: { id: number; name: string; study: number }[] = [
  { id: 1, name: 'Abandon agricole', study: -1 },
  { id: 2, name: "Accumulation d'eau au-dessus de la murette", study: -1 },
  { id: 3, name: 'Apiculture', study: 2 },
  { id: 4, name: "Drainage de l'eau", study: 1 },
  { id: 5, name: 'Moyenne montagne', study: 1 },
  { id: 6, name: 'Murs non entretenus', study: -1 },
  { id: 7, name: 'Oliveraie fleurie', study: 2 },
  { id: 8, name: "Olivier planté au bord d'une murette", study: 0 },
  { id: 9, name: 'Passé agricole', study: 1 },
  { id: 10, name: 'Patrimoine paysager', study: 2 },
  { id: 11, name: 'Pente très forte', study: -1 },
  { id: 12, name: 'Pluies très abondantes', study: -2 },
  { id: 13, name: "Proximité d'une route", study: -1 },
  { id: 14, name: "Rôle de la faune sauvage et de l'abandon agricole", study: -1 },
  { id: 15, name: 'Rôle de la faune sauvage', study: 0 },
  { id: 16, name: "Stockage de l'eau", study: 1 },
  { id: 17, name: 'Substrat géologique fragile (éboulis)', study: -2 },
  { id: 18, name: 'Terrasse fleurie', study: 2 },
];

export const CARD_BY_ID = new Map(CARDS.map((c) => [c.id, c]));

/** Same colours as the app (SCORE_COLORS in resultsData.ts), from -2 to +2. */
export const SCORE_SCALE = [
  { value: -2, color: '#D9534F', label: 'Très défavorable' },
  { value: -1, color: '#E8943A', label: 'Défavorable' },
  { value: 0, color: '#A0A0A0', label: 'Neutre' },
  { value: 1, color: '#8BC34A', label: 'Favorable' },
  { value: 2, color: '#4CAF50', label: 'Très favorable' },
];
