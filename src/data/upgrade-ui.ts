import type { Rarity } from './rarity';

/**
 * Copy and layout for the post-room upgrade choice (task 2.2).
 *
 * Sizes are game pixels at the 1280x720 design resolution. Colours come from
 * `palette.ts` via `rarityPaletteKeys`, so the cards follow the global palette.
 */
export const upgradeUi = {
  title: 'ВЫБЕРИ УЛУЧШЕНИЕ',
  hint: '1 / 2 / 3 ИЛИ КЛИК',
  hintFour: '1 / 2 / 3 / 4 ИЛИ КЛИК',
  mutationTitle: 'ВЫБЕРИ МУТАЦИЮ',
  mutationHint: 'МУТАЦИЯ · 1 / 2 / 3 ИЛИ КЛИК',
  mutationLabel: 'МУТАЦИЯ',
  card: {
    width: 340,
    height: 320,
    gap: 28,
    padding: 24,
  },
  rarityLabels: {
    common: 'ОБЫЧНОЕ',
    rare: 'РЕДКОЕ',
    epic: 'ЭПИЧЕСКОЕ',
    legendary: 'ЛЕГЕНДАРНОЕ',
  } satisfies Record<Rarity, string>,
  weaponLabel: 'ОРУЖИЕ',
  sizes: {
    title: 26,
    rarity: 10,
    name: 16,
    body: 13,
    hint: 12,
  },
} as const;

export type UpgradeUi = typeof upgradeUi;
