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
