/**
 * ECHO's 16-colour palette.
 *
 * The art direction is "geometric neon": a few flat, high-contrast colours on a
 * dark background. Scenes and UI must take colours from here instead of
 * hard-coding hex values, so the whole game stays on one palette.
 *
 * Rarity mapping used by upgrades: common = `muted`, rare = `slow`,
 * epic = `resonance`, legendary = `shard`.
 */
export const palette = {
  /** Page background behind the canvas (also the letterbox bars). */
  void: '#05070a',
  /** Arena background. */
  bg: '#0b0e14',
  /** Cards, HUD blocks and menu panels. */
  panel: '#141b28',
  /** Borders, grid lines and dividers. */
  line: '#273349',
  /** Primary text. */
  text: '#e8f1ff',
  /** Secondary text, hints and disabled states. */
  muted: '#8a98b0',
  /** Brand colour, player glow and Echo ghosts. */
  echo: '#7fe7ff',
  /** Resonance, epic rarity and the third biome. */
  resonance: '#b388ff',
  /** Player HP, damage taken and enemy telegraphs. */
  danger: '#ff5c6c',
  /** Healing and safe pickups. */
  heal: '#4fe3a1',
  /** Shards (currency), legendary rarity and rewards. */
  shard: '#f5c451',
  /** Enemy silhouettes, armour and neutral obstacles. */
  steel: '#aeb9cc',
  /** Fire tag and Burning status. */
  fire: '#ff7a3c',
  /** Poison tag, Poison status and the second biome. */
  poison: '#a3e635',
  /** Lightning tag, Shock status and stuns. */
  shock: '#ffe066',
  /** Slow status and rare rarity. */
  slow: '#6fa8ff',
} as const;

export type Palette = typeof palette;
export type PaletteColor = keyof Palette;
