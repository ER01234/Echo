import { describe, expect, it } from 'vitest';
import { SceneKey, sceneOrder } from '../../src/data/scenes';

describe('sceneOrder', () => {
  it('registers every declared scene key', () => {
    const declared = Object.values(SceneKey);

    expect(sceneOrder).toHaveLength(declared.length);
    for (const key of declared) {
      expect(sceneOrder).toContain(key);
    }
  });

  it('contains no duplicates', () => {
    expect(new Set(sceneOrder).size).toBe(sceneOrder.length);
  });

  it('starts with the boot scene', () => {
    expect(sceneOrder[0]).toBe(SceneKey.Boot);
  });

  it('opens the hub right after boot and before the run', () => {
    expect(sceneOrder.indexOf(SceneKey.Boot)).toBeLessThan(sceneOrder.indexOf(SceneKey.Hub));
    expect(sceneOrder.indexOf(SceneKey.Hub)).toBeLessThan(sceneOrder.indexOf(SceneKey.Game));
  });

  it('keeps the meta tree between the hub and the run', () => {
    expect(sceneOrder.indexOf(SceneKey.Hub)).toBeLessThan(sceneOrder.indexOf(SceneKey.Meta));
    expect(sceneOrder.indexOf(SceneKey.Meta)).toBeLessThan(sceneOrder.indexOf(SceneKey.Game));
  });

  it('keeps the altar between the hub and the run', () => {
    expect(sceneOrder.indexOf(SceneKey.Hub)).toBeLessThan(sceneOrder.indexOf(SceneKey.Altar));
    expect(sceneOrder.indexOf(SceneKey.Meta)).toBeLessThan(sceneOrder.indexOf(SceneKey.Altar));
    expect(sceneOrder.indexOf(SceneKey.Altar)).toBeLessThan(sceneOrder.indexOf(SceneKey.Game));
  });

  it('keeps the sound settings between the hub and the run', () => {
    expect(sceneOrder.indexOf(SceneKey.Hub)).toBeLessThan(sceneOrder.indexOf(SceneKey.Settings));
    expect(sceneOrder.indexOf(SceneKey.Settings)).toBeLessThan(sceneOrder.indexOf(SceneKey.Game));
  });

  it('keeps the credits between the hub and the run', () => {
    expect(sceneOrder.indexOf(SceneKey.Hub)).toBeLessThan(sceneOrder.indexOf(SceneKey.Credits));
    expect(sceneOrder.indexOf(SceneKey.Credits)).toBeLessThan(sceneOrder.indexOf(SceneKey.Game));
  });

  it('leaves the game scene after boot', () => {
    expect(sceneOrder.indexOf(SceneKey.Boot)).toBeLessThan(sceneOrder.indexOf(SceneKey.Game));
  });

  it('declares unique non-empty keys', () => {
    const values = Object.values(SceneKey);

    expect(new Set(values).size).toBe(values.length);
    for (const value of values) {
      expect(value.trim()).toBe(value);
      expect(value.length).toBeGreaterThan(0);
    }
  });
});
