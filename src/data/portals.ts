import type { PaletteColor } from './palette';

/**
 * Post-room portal rewards (docs/02-game-design.md, section 4).
 *
 * One portal is always an upgrade choice, so every wave room still advances the
 * build. The second portal is a trade-off picked from the remaining rewards:
 * healing, shards, or an elite-flavoured next room with a bigger shard payout.
 */
export const portalTypes = ['upgrade', 'heal', 'shards', 'elite'] as const;

export type PortalType = (typeof portalTypes)[number];

export function isPortalType(value: unknown): value is PortalType {
  return typeof value === 'string' && (portalTypes as readonly string[]).includes(value);
}

export interface PortalDefinition {
  readonly type: PortalType;
  readonly name: string;
  /** Short line shown on the portal card. */
  readonly description: string;
  /** Palette key for the card frame and icon. */
  readonly color: PaletteColor;
  /** HP for `heal`, shards for `shards` and `elite`; omitted for upgrade. */
  readonly reward?: number;
}

export const portalDefinitions = {
  upgrade: {
    type: 'upgrade',
    name: 'УЛУЧШЕНИЕ',
    description: 'Выбрать 1 из 3 улучшений',
    color: 'echo',
  },
  heal: {
    type: 'heal',
    name: 'ОТДЫХ',
    description: 'Восстановить 20 HP',
    color: 'heal',
    reward: 20,
  },
  shards: {
    type: 'shards',
    name: 'ОСКОЛКИ',
    description: 'Получить 15 осколков',
    color: 'shard',
    reward: 15,
  },
  elite: {
    type: 'elite',
    name: 'ЭЛИТА',
    description: 'Элита в следующей комнате, +20 осколков',
    color: 'danger',
    reward: 20,
  },
} as const satisfies Record<PortalType, PortalDefinition>;

export type PortalDefinitions = typeof portalDefinitions;
