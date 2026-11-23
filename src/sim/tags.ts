import { combatTags } from '../data/tags';
import type { ContentTag } from '../data/tags';

/** Counts for every combat tag; absent tags are zero rather than missing. */
export type TagCounts = Readonly<Record<ContentTag, number>>;

/** A mutable record with every tag present and zeroed. */
export function emptyTagCounts(): Record<ContentTag, number> {
  const counts = {} as Record<ContentTag, number>;

  for (const tag of combatTags) {
    counts[tag] = 0;
  }

  return counts;
}

/**
 * The most frequent tag, or `null` when nothing is tagged.
 *
 * Ties break by the fixed `combatTags` order (fire, poison, lightning, summon,
 * guard), so two builds with equal counts always resolve the same way. That
 * matters for Echo resonance, which compares dominant tags.
 */
export function dominantTag(counts: TagCounts): ContentTag | null {
  let best: ContentTag | null = null;
  let bestCount = 0;

  for (const tag of combatTags) {
    const count = counts[tag];

    if (count > bestCount) {
      best = tag;
      bestCount = count;
    }
  }

  return best;
}

/** Count tags across a build: one occurrence per entry in every source. */
export function countTags(sources: readonly { readonly tags: readonly ContentTag[] }[]): TagCounts {
  const counts = emptyTagCounts();

  for (const source of sources) {
    for (const tag of source.tags) {
      counts[tag] += 1;
    }
  }

  return Object.freeze(counts);
}

/**
 * Incremental tag counts for one run.
 *
 * Upgrades add their tags when picked; a future weapon slot will do the same.
 * The counter can be carried through a scene restart and snapshotted for the
 * Echo save in task 3.3.
 */
export class TagCounter {
  private readonly counts = emptyTagCounts();

  constructor(initial: readonly ContentTag[] = []) {
    this.add(initial);
  }

  add(tags: readonly ContentTag[]): void {
    for (const tag of tags) {
      this.counts[tag] += 1;
    }
  }

  /** Remove one occurrence per tag; counts never drop below zero. */
  remove(tags: readonly ContentTag[]): void {
    for (const tag of tags) {
      if (this.counts[tag] > 0) {
        this.counts[tag] -= 1;
      }
    }
  }

  get(tag: ContentTag): number {
    return this.counts[tag];
  }

  get total(): number {
    let total = 0;

    for (const tag of combatTags) {
      total += this.counts[tag];
    }

    return total;
  }

  /** A frozen copy, safe to store in a save or Echo snapshot. */
  snapshot(): TagCounts {
    return Object.freeze({ ...this.counts });
  }

  dominant(): ContentTag | null {
    return dominantTag(this.counts);
  }

  clear(): void {
    for (const tag of combatTags) {
      this.counts[tag] = 0;
    }
  }
}
