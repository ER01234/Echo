import { describe, expect, it } from 'vitest';
import {
  findSfxIssues,
  maxSfxSeconds,
  sfxDefinitions,
  sfxIds,
  sfxMixConfig,
} from '../../src/data/sfx';
import type { SfxDefinition } from '../../src/data/sfx';

function cloneDefinitions(): Record<string, SfxDefinition> {
  return JSON.parse(JSON.stringify(sfxDefinitions)) as Record<string, SfxDefinition>;
}

describe('sound effect registry', () => {
  it('covers shots, hits, pickups, deaths and the boss', () => {
    const required = ['shot', 'hit', 'pickup', 'enemyDeath', 'bossDeath', 'bossPhase'];

    for (const id of required) {
      expect(sfxIds).toContain(id);
    }
  });

  it('keys every definition by its own id and uses unique ids', () => {
    expect(new Set(sfxIds).size).toBe(sfxIds.length);

    for (const id of sfxIds) {
      expect(sfxDefinitions[id].id).toBe(id);
      expect(sfxDefinitions[id].label.trim().length).toBeGreaterThan(0);
    }
  });

  it('has no validation issues', () => {
    expect(findSfxIssues()).toEqual([]);
  });

  it('keeps the mixer bounded below full scale', () => {
    expect(sfxMixConfig.maxVoices).toBeGreaterThan(0);
    expect(sfxMixConfig.mixGain).toBeGreaterThan(0);

    const worstCase = 0.9 * sfxMixConfig.mixGain * sfxMixConfig.maxVoices;

    expect(worstCase).toBeLessThan(1);
  });

  it('keeps effects short enough for an arena mix', () => {
    expect(maxSfxSeconds).toBeLessThanOrEqual(2);

    for (const id of sfxIds) {
      expect(sfxDefinitions[id].minIntervalMs).toBeLessThanOrEqual(2000);
    }
  });
});

describe('findSfxIssues', () => {
  it('reports a missing effect', () => {
    const issues = findSfxIssues({}, sfxIds);

    expect(issues.length).toBe(sfxIds.length);
    expect(issues[0]).toContain('missing effect');
  });

  it('reports a gain outside the allowed range', () => {
    const definitions = cloneDefinitions();

    definitions.shot = { ...definitions.shot, gain: 2 };

    expect(findSfxIssues(definitions)).toContain('effect "shot" gain must be in (0, 1]');
  });

  it('reports a non-finite parameter', () => {
    const definitions = cloneDefinitions();

    definitions.hit = { ...definitions.hit, params: [1, 0, Number.NaN] };

    expect(findSfxIssues(definitions).join('\n')).toContain('parameter 2 is not a finite number');
  });

  it('reports a wrong id and an unknown entry', () => {
    const definitions = cloneDefinitions();

    definitions.pickup = { ...definitions.pickup, id: 'hit' };
    definitions.extra = {
      ...definitions.uiClick,
      id: 'extra',
    } as unknown as SfxDefinition;

    const issues = findSfxIssues(definitions);

    expect(issues).toContain('effect "pickup" declares id "hit"');
    expect(issues).toContain('unknown effect "extra" is not listed in sfxIds');
  });

  it('reports too many parameters and a bad interval', () => {
    const definitions = cloneDefinitions();

    definitions.ability = {
      ...definitions.ability,
      params: Array.from({ length: 22 }, () => 1),
      minIntervalMs: 5_000,
    };

    const issues = findSfxIssues(definitions);

    expect(issues).toContain('effect "ability" needs 3..21 ZzFX parameters');
    expect(issues).toContain('effect "ability" minIntervalMs must be 0..2000');
  });
});
