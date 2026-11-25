import type { PaletteColor } from './palette';

/**
 * Combat tags (docs/02-game-design.md, section 5).
 *
 * Weapons, upgrades and Echo resonance all point at these five tags. The string
 * values are stable identifiers: they end up in saves and Echo snapshots, so
 * renaming one would invalidate old data.
 */
export const combatTags = ['fire', 'poison', 'lightning', 'summon', 'guard'] as const;

export type ContentTag = (typeof combatTags)[number];

export function isContentTag(value: unknown): value is ContentTag {
  return typeof value === 'string' && (combatTags as readonly string[]).includes(value);
}

/** Display names for the five tags (docs/02 section 5). */
export const tagLabels = {
  fire: 'ОГОНЬ',
  poison: 'ЯД',
  lightning: 'МОЛНИЯ',
  summon: 'ПРИЗЫВ',
  guard: 'СТРАЖ',
} as const satisfies Record<ContentTag, string>;

/**
 * Palette colour per tag, shared by the Echo preview and the future resonance
 * HUD (task 3.5). Fire, poison and lightning reuse their status colours; summon
 * takes the resonance violet, guard the armour steel.
 */
export const tagPaletteKeys = {
  fire: 'fire',
  poison: 'poison',
  lightning: 'shock',
  summon: 'resonance',
  guard: 'steel',
} as const satisfies Record<ContentTag, PaletteColor>;
