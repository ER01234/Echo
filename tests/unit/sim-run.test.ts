import { describe, expect, it } from 'vitest';
import { stagingConfig } from '../../src/data/staging';
import {
  canRest,
  createStagingState,
  isBiomeComplete,
  isBossRoom,
  isRunComplete,
  restAtStaging,
  runStructure,
  stagingHealAmount,
} from '../../src/sim/run';

describe('run structure', () => {
  it('places three wave rooms before the boss arena', () => {
    expect(runStructure.waveRoomsPerBiome).toBe(3);
    expect(runStructure.bossRoomIndex).toBe(3);

    expect(isBossRoom(0)).toBe(false);
    expect(isBossRoom(2)).toBe(false);
    expect(isBossRoom(3)).toBe(true);
    expect(isBiomeComplete(2)).toBe(false);
    expect(isBiomeComplete(3)).toBe(true);
  });

  it('treats the shipped biome as the end of the prototype run', () => {
    expect(runStructure.biomesPerRun).toBe(1);
    expect(isRunComplete(0)).toBe(true);
  });
});

describe('Staging Ground state', () => {
  it('clamps values from the combat scene', () => {
    const state = createStagingState(150, 100, -5);

    expect(state.hp).toBe(100);
    expect(state.maxHp).toBe(100);
    expect(state.shards).toBe(0);
    expect(state.rested).toBe(false);
  });

  it('heals for a fraction of max HP, rounded up', () => {
    expect(stagingHealAmount(100)).toBe(30);
    expect(stagingHealAmount(33)).toBe(10);
    expect(stagingHealAmount(1)).toBe(stagingConfig.minHeal);
  });

  it('spends shards once and caps the heal at max HP', () => {
    const state = createStagingState(70, 100, 25);

    expect(canRest(state)).toBe(true);

    const rested = restAtStaging(state);

    expect(rested.hp).toBe(100);
    expect(rested.shards).toBe(25 - stagingConfig.healCost);
    expect(rested.rested).toBe(true);
    expect(canRest(rested)).toBe(false);
    expect(restAtStaging(rested)).toBe(rested);
  });

  it('rejects rest at full health', () => {
    const state = createStagingState(100, 100, 50);

    expect(canRest(state)).toBe(false);
    expect(restAtStaging(state)).toBe(state);
  });

  it('rejects rest without enough shards', () => {
    const state = createStagingState(40, 100, stagingConfig.healCost - 1);

    expect(canRest(state)).toBe(false);
    expect(restAtStaging(state)).toBe(state);
  });
});
