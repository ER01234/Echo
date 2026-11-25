import { playerLimits } from '../data/player';
import { depthNumerals, echoNames } from '../data/run-end';
import type { ContentTag } from '../data/tags';
import type { WeaponId } from '../data/weapons';
import type { TagCounts } from '../sim/tags';
import { dominantTag } from '../sim/tags';

/**
 * Presentation preview of the Echo a run leaves behind.
 *
 * Task 3.2 only shows the Echo: its name, dominant tag and weapons come from
 * the finished run. The persisted snapshot, the three slots and the eviction
 * rule are task 3.3, so nothing here is written to the save.
 */
export interface EchoPreviewInput {
  readonly weaponIds: readonly WeaponId[];
  readonly tags: TagCounts;
  /** Room index the run reached; see docs/02 section 6 for depth 0..9. */
  readonly depthIndex: number;
}

export interface EchoPreview {
  readonly name: string;
  readonly dominantTag: ContentTag | null;
  readonly weaponIds: readonly WeaponId[];
  readonly tags: TagCounts;
  readonly depthIndex: number;
}

function clampDepth(depthIndex: number): number {
  if (!Number.isFinite(depthIndex)) {
    return 0;
  }

  return Math.min(depthNumerals.length - 1, Math.max(0, Math.floor(depthIndex)));
}

/**
 * Build the Echo preview from the run that just ended.
 *
 * The name is the dominant tag's epithet plus a depth numeral, so two runs of
 * different depth never produce the same name. Ties and unknown tags fall back
 * to `dominantTag`'s fixed order (docs/02 section 6, resonance comparison).
 */
export function createEchoPreview(input: EchoPreviewInput): EchoPreview {
  const depthIndex = clampDepth(input.depthIndex);
  const dominant = dominantTag(input.tags);
  const numeral = depthNumerals[depthIndex];
  const name = `${echoNames[dominant ?? 'none']} ${numeral}`;

  return {
    name,
    dominantTag: dominant,
    weaponIds: input.weaponIds.slice(0, playerLimits.maxWeapons),
    tags: input.tags,
    depthIndex,
  };
}
