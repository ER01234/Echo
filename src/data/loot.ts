/**
 * Loot numbers.
 *
 * Task 1.5 only drops shards; collection, magnets and the HUD are task 1.6,
 * and shop prices arrive with the Staging Ground in task 2.9.
 */
export const shardDrop = {
  /** Value of one shard picked up by the player. */
  value: 1,
  /** Shard body radius in pixels. */
  radius: 6,
  /** Pull speed toward the player once inside `pickupRadius`, pixels/second. */
  pullSpeed: 420,
} as const;

export type ShardDrop = typeof shardDrop;
