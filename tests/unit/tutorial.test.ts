import { describe, expect, it } from 'vitest';
import { saveKeys } from '../../src/data/save';
import type { SaveData } from '../../src/data/save';
import {
  createDefaultTutorialProgress,
  isTutorialHintId,
  tutorialConfig,
  tutorialHintById,
  tutorialHintIds,
  tutorialHints,
} from '../../src/data/tutorial';
import type { TutorialHintId } from '../../src/data/tutorial';
import {
  markTutorialSeen,
  persistTutorialHint,
  sanitizeTutorialProgress,
} from '../../src/meta/tutorial';
import type { SaveStorage } from '../../src/meta/save';
import { createDefaultSave, writeSave } from '../../src/meta/save';
import { createTutorialState, updateTutorial } from '../../src/ui/tutorial';
import type { TutorialSnapshot, TutorialState, TutorialUpdate } from '../../src/ui/tutorial';

const frame = 1 / 60;

interface MemoryStorage extends SaveStorage {
  readonly values: Map<string, string>;
  /** Number of `write` calls, including the backup slot. */
  writes: number;
}

function createMemoryStorage(): MemoryStorage {
  const values = new Map<string, string>();
  const storage: MemoryStorage = {
    values,
    writes: 0,
    read: (key) => values.get(key) ?? null,
    write: (key, value) => {
      storage.writes += 1;
      values.set(key, value);
    },
  };

  return storage;
}

/**
 * Advance the scheduler `seconds` with a fixed frame step.
 *
 * The simulation clock is emulated as `index * frame`, so the delay checks use
 * the same numbers the game feeds in. Returns every hint that started during
 * the run, which is what the scene persists.
 */
function runSeconds(
  state: TutorialState,
  seconds: number,
  overrides: (elapsed: number) => Partial<TutorialSnapshot> = () => ({}),
  startElapsed = 0,
): { readonly last: TutorialUpdate; readonly started: TutorialHintId[] } {
  const frames = Math.max(1, Math.round(seconds / frame));
  const started: TutorialHintId[] = [];
  let last: TutorialUpdate = { id: state.activeId, started: null };

  for (let index = 1; index <= frames; index += 1) {
    const elapsed = startElapsed + index * frame;
    const snapshot: TutorialSnapshot = {
      elapsed,
      dashing: false,
      telegraph: false,
      hasEcho: false,
      ...overrides(elapsed),
    };

    last = updateTutorial(state, snapshot, frame);

    if (last.started !== null) {
      started.push(last.started);
    }
  }

  return { last, started };
}

describe('tutorial data', () => {
  it('ships exactly three hints in presentation order', () => {
    expect(tutorialHintIds).toEqual(['controls', 'danger', 'echo']);
    expect(tutorialHints.map((hint) => hint.id)).toEqual([...tutorialHintIds]);
  });

  it('gives every hint a non-empty text and sane timings', () => {
    for (const hint of tutorialHints) {
      expect(hint.text.trim().length).toBeGreaterThan(0);
      expect(hint.delay).toBeGreaterThanOrEqual(0);
      expect(hint.hold).toBeGreaterThan(0);
      expect(tutorialHintById[hint.id]).toBe(hint);
    }
  });

  it('keeps the hint line inside the design resolution', () => {
    expect(tutorialConfig.hintY).toBeGreaterThan(360);
    expect(tutorialConfig.hintY).toBeLessThan(720);
    expect(tutorialConfig.fontSize).toBeGreaterThan(0);
    expect(tutorialConfig.gapSeconds).toBeGreaterThan(0);
    expect(tutorialConfig.fadeInSeconds).toBeGreaterThan(0);
    expect(tutorialConfig.fadeOutSeconds).toBeGreaterThan(0);
  });

  it('recognises only known hint ids', () => {
    expect(isTutorialHintId('controls')).toBe(true);
    expect(isTutorialHintId('danger')).toBe(true);
    expect(isTutorialHintId('echo')).toBe(true);
    expect(isTutorialHintId('unknown')).toBe(false);
    expect(isTutorialHintId('')).toBe(false);
    expect(isTutorialHintId(42)).toBe(false);
    expect(isTutorialHintId(null)).toBe(false);
    expect(isTutorialHintId('__proto__')).toBe(false);
  });

  it('starts a fresh profile with no hints seen', () => {
    const progress = createDefaultTutorialProgress();

    expect(progress).toEqual({ seen: [] });
    expect(createDefaultTutorialProgress()).not.toBe(progress);
  });
});

describe('tutorial progress in the save', () => {
  it('keeps only known ids, in order, without duplicates', () => {
    const progress = sanitizeTutorialProgress({
      seen: ['danger', 'hacker', 'controls', 'danger', 7, null, 'echo'],
    });

    expect(progress).toEqual({ seen: ['danger', 'controls', 'echo'] });
  });

  it('demotes duplicates and keeps only known ids in the seen order', () => {
    const progress = sanitizeTutorialProgress({ seen: ['danger', 'controls', 'danger', 'echo'] });

    expect(progress).toEqual({ seen: ['danger', 'controls', 'echo'] });
  });

  it('repairs non-object and non-array payloads', () => {
    expect(sanitizeTutorialProgress(null)).toEqual({ seen: [] });
    expect(sanitizeTutorialProgress('controls')).toEqual({ seen: [] });
    expect(sanitizeTutorialProgress({ seen: 'controls' })).toEqual({ seen: [] });
    expect(sanitizeTutorialProgress({ seen: [1, 2, 3] })).toEqual({ seen: [] });
  });

  it('ignores inherited fields', () => {
    const raw = Object.assign(Object.create({ seen: ['controls'] }), { other: true });

    expect(sanitizeTutorialProgress(raw)).toEqual({ seen: [] });
  });

  it('marks a hint as seen without mutating the input save', () => {
    const save = createDefaultSave();
    const next = markTutorialSeen(save, 'controls');

    expect(next.tutorial.seen).toEqual(['controls']);
    expect(save.tutorial.seen).toEqual([]);
    expect(next).not.toBe(save);
  });

  it('is idempotent and returns the same object for a known hint', () => {
    const save = markTutorialSeen(createDefaultSave(), 'controls');

    expect(markTutorialSeen(save, 'controls')).toBe(save);
    expect(markTutorialSeen(save, 'unknown' as TutorialHintId)).toBe(save);
  });

  it('records every hint once through the storage', () => {
    const storage = createMemoryStorage();
    let save: SaveData = createDefaultSave();

    for (const id of tutorialHintIds) {
      const result = persistTutorialHint(storage, save, id);

      expect(result.written).toBe(true);
      save = result.save;
    }

    expect(save.tutorial.seen).toEqual(['controls', 'danger', 'echo']);
    expect(JSON.parse(storage.values.get(saveKeys.primary) ?? 'null')).toMatchObject({
      tutorial: { seen: ['controls', 'danger', 'echo'] },
    });
  });

  it('does not write again when the hint is already stored', () => {
    const storage = createMemoryStorage();
    const first = persistTutorialHint(storage, createDefaultSave(), 'danger');
    const writes = storage.writes;
    const second = persistTutorialHint(storage, first.save, 'danger');

    expect(second.written).toBe(true);
    expect(storage.writes).toBe(writes);
  });

  it('reports a failed write without losing the in-memory update', () => {
    const storage: SaveStorage = {
      read: () => null,
      write: () => {
        throw new Error('quota exceeded');
      },
    };
    const result = persistTutorialHint(storage, createDefaultSave(), 'echo');

    expect(result.written).toBe(false);
    expect(result.save.tutorial.seen).toEqual(['echo']);
  });

  it('round-trips the seen list through the save layer', () => {
    const storage = createMemoryStorage();
    const save = markTutorialSeen(createDefaultSave(), 'echo');

    expect(writeSave(storage, save)).toBe(true);
    expect(JSON.parse(storage.values.get(saveKeys.primary) ?? 'null')).toMatchObject({
      tutorial: { seen: ['echo'] },
    });
  });
});

describe('tutorial scheduler', () => {
  it('waits for the hint delay before the controls hint', () => {
    const state = createTutorialState();

    const early = runSeconds(state, 0.7);

    expect(early.last.id).toBeNull();
    expect(early.started).toEqual([]);

    const later = runSeconds(state, 0.3, () => ({}), 0.7);

    expect(later.started).toEqual(['controls']);
    expect(later.last.id).toBe('controls');
  });

  it('keeps a hint on screen for its hold time and then clears it', () => {
    const state = createTutorialState();

    runSeconds(state, 1);
    const holding = runSeconds(state, tutorialHintById.controls.hold - 1);

    expect(holding.last.id).toBe('controls');

    const expired = runSeconds(state, 1.5);

    expect(expired.last.id).toBeNull();
    expect(state.activeId).toBeNull();
    expect(state.seen).toEqual(['controls']);
  });

  it('dismisses the controls hint as soon as the player dashes', () => {
    const state = createTutorialState();

    runSeconds(state, 1);
    const dashed = runSeconds(state, frame * 2, () => ({ dashing: true }));

    expect(dashed.last.id).toBeNull();
    expect(state.activeId).toBeNull();
  });

  it('shows at most one hint at a time and leaves a gap between them', () => {
    const state = createTutorialState();
    const controls = tutorialHintById.controls;

    runSeconds(state, 1);
    const mid = runSeconds(state, controls.hold - 0.5, () => ({ telegraph: true }));

    expect(mid.last.id).toBe('controls');
    expect(mid.started).toEqual([]);

    const after = runSeconds(state, 4, () => ({ telegraph: true }));

    expect(after.last.id).toBe('danger');
    expect(after.started).toEqual(['danger']);
    expect(state.seen).toEqual(['controls', 'danger']);
  });

  it('waits for a hostile telegraph before showing the danger hint', () => {
    const seen: TutorialHintId[] = ['controls'];
    const state = createTutorialState(seen);

    const quiet = runSeconds(state, 5);
    const started = quiet.started;

    expect(started).toEqual([]);
    expect(state.activeId).toBeNull();

    const armed = runSeconds(state, 0.5, () => ({ telegraph: true }));

    expect(armed.started).toEqual(['danger']);
  });

  it('does not show the echo hint without an Echo in the run', () => {
    const state = createTutorialState(['controls', 'danger']);

    const without = runSeconds(state, 10);

    expect(without.started).toEqual([]);
    expect(state.activeId).toBeNull();
  });

  it('shows the echo hint first in a run that starts with an Echo', () => {
    const state = createTutorialState(['controls', 'danger']);

    const run = runSeconds(state, 1, () => ({ hasEcho: true }));

    expect(run.started).toEqual(['echo']);
    expect(run.last.id).toBe('echo');
  });

  it('never repeats a hint the profile has already seen', () => {
    const state = createTutorialState(['controls', 'danger', 'echo']);
    const run = runSeconds(state, 30, () => ({ telegraph: true, hasEcho: true }));

    expect(run.started).toEqual([]);
    expect(run.last.id).toBeNull();
    expect(state.seen).toEqual(['controls', 'danger', 'echo']);
  });

  it('drops unknown ids from the initial seen list', () => {
    const state = createTutorialState(['hacker' as TutorialHintId, 'controls', 'controls']);

    expect(state.seen).toEqual(['controls']);
  });

  it('ignores a negative or broken frame delta', () => {
    const state = createTutorialState();
    const update = updateTutorial(
      state,
      { elapsed: 1, dashing: false, telegraph: false, hasEcho: false },
      Number.NaN,
    );

    expect(update.started).toBe('controls');
    expect(state.activeFor).toBe(0);
  });

  it('clamps a long frame delta so a hint cannot expire in one step', () => {
    const state = createTutorialState();
    const snapshot = { elapsed: 1, dashing: false, telegraph: false, hasEcho: false };

    updateTutorial(state, snapshot, 0);
    updateTutorial(state, snapshot, 100);

    expect(state.activeId).toBe('controls');
    expect(state.activeFor).toBe(1);
  });

  it('marks a hint as seen on the frame it starts', () => {
    const state = createTutorialState();
    const run = runSeconds(state, 1);

    expect(run.started).toEqual(['controls']);
    expect(state.seen).toEqual(['controls']);
  });
});
