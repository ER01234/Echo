import { describe, expect, it } from 'vitest';
import { biomeOrder } from '../../src/data/biomes';
import { stagingConfig } from '../../src/data/staging';
import {
  biomeIdForRoom,
  biomeIndexForRoom,
  canRest,
  clampBossesDefeated,
  createStagingState,
  firstRoomOfBiome,
  isBiomeComplete,
  isBossRoom,
  isRunComplete,
  restAtStaging,
  roomIndexInBiome,
  runStructure,
  stagingHealAmount,
} from '../../src/sim/run';

describe('run structure', () => {
  it('places three wave rooms and a boss in each of three biomes', () => {
    expect(runStructure.waveRoomsPerBiome).toBe(3);
    expect(runStructure.bossRoomIndex).toBe(3);
    expect(runStructure.roomsPerBiome).toBe(4);
    expect(runStructure.biomesPerRun).toBe(3);
    expect(runStructure.totalRooms).toBe(12);

    expect(isBossRoom(0)).toBe(false);
    expect(isBossRoom(2)).toBe(false);
    expect(isBossRoom(3)).toBe(true);
    expect(isBossRoom(4)).toBe(false);
    expect(isBossRoom(6)).toBe(false);
    expect(isBossRoom(7)).toBe(true);
    expect(isBossRoom(8)).toBe(false);
    expect(isBossRoom(11)).toBe(true);
    expect(isBiomeComplete(2)).toBe(false);
    expect(isBiomeComplete(3)).toBe(true);
    expect(isBiomeComplete(11)).toBe(true);
  });

  it('maps a global room index to its biome', () => {
    expect(biomeIndexForRoom(0)).toBe(0);
    expect(biomeIndexForRoom(3)).toBe(0);
    expect(biomeIndexForRoom(4)).toBe(1);
    expect(biomeIndexForRoom(7)).toBe(1);
    expect(biomeIndexForRoom(8)).toBe(2);
    expect(biomeIndexForRoom(11)).toBe(2);

    expect(roomIndexInBiome(4)).toBe(0);
    expect(roomIndexInBiome(6)).toBe(2);
    expect(roomIndexInBiome(9)).toBe(1);

    expect(biomeIdForRoom(0)).toBe('ruins');
    expect(biomeIdForRoom(3)).toBe('ruins');
    expect(biomeIdForRoom(4)).toBe('mires');
    expect(biomeIdForRoom(7)).toBe('mires');
    expect(biomeIdForRoom(8)).toBe('spire');
    expect(biomeIdForRoom(11)).toBe('spire');
    expect(firstRoomOfBiome(0)).toBe(0);
    expect(firstRoomOfBiome(1)).toBe(4);
    expect(firstRoomOfBiome(2)).toBe(8);

    expect(biomeOrder).toHaveLength(runStructure.biomesPerRun);
  });

  it('treats the third biome as the end of the run', () => {
    expect(isRunComplete(0)).toBe(false);
    expect(isRunComplete(1)).toBe(false);
    expect(isRunComplete(2)).toBe(true);
  });

  it('clamps the carried boss counter', () => {
    expect(clampBossesDefeated(0)).toBe(0);
    expect(clampBossesDefeated(1)).toBe(1);
    expect(clampBossesDefeated(2)).toBe(2);
    expect(clampBossesDefeated(3)).toBe(3);
    expect(clampBossesDefeated(5)).toBe(runStructure.biomesPerRun);
    expect(clampBossesDefeated(-3)).toBe(0);
    expect(clampBossesDefeated(1.8)).toBe(1);
    expect(clampBossesDefeated(Number.NaN)).toBe(0);
  });

  it('rejects invalid indexes instead of guessing', () => {
    expect(() => biomeIndexForRoom(-1)).toThrow(/room index/i);
    expect(() => roomIndexInBiome(1.5)).toThrow(/room index/i);
    expect(() => firstRoomOfBiome(-1)).toThrow(/biome index/i);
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
