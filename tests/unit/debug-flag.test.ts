import { describe, expect, it } from 'vitest';
import { debugOverlay } from '../../src/data/debug';
import { isDebugEnabled } from '../../src/ui/debug-flag';

describe('isDebugEnabled', () => {
  it('accepts the explicit on values', () => {
    expect(isDebugEnabled('?debug=1')).toBe(true);
    expect(isDebugEnabled('?debug=true')).toBe(true);
    expect(isDebugEnabled('?debug=TRUE')).toBe(true);
    expect(isDebugEnabled('?debug')).toBe(true);
    expect(isDebugEnabled('?foo=1&debug=1')).toBe(true);
  });

  it('treats an explicit off value or a missing flag as disabled', () => {
    expect(isDebugEnabled('')).toBe(false);
    expect(isDebugEnabled('?')).toBe(false);
    expect(isDebugEnabled('?foo=1')).toBe(false);
    expect(isDebugEnabled('?debug=0')).toBe(false);
    expect(isDebugEnabled('?debug=false')).toBe(false);
    expect(isDebugEnabled('?debug=FALSE')).toBe(false);
  });

  it('ignores surrounding whitespace', () => {
    expect(isDebugEnabled('?debug=%20true%20')).toBe(true);
    expect(isDebugEnabled('?debug=%200%20')).toBe(false);
  });
});

describe('debug overlay data', () => {
  it('defines labels and layout values for the overlay', () => {
    expect(debugOverlay.fpsLabel.length).toBeGreaterThan(0);
    expect(debugOverlay.entitiesLabel.length).toBeGreaterThan(0);
    expect(debugOverlay.enemiesLabel.length).toBeGreaterThan(0);
    expect(debugOverlay.projectilesLabel.length).toBeGreaterThan(0);
    expect(debugOverlay.shardsLabel.length).toBeGreaterThan(0);
    expect(debugOverlay.seedLabel.length).toBeGreaterThan(0);
    expect(debugOverlay.refreshMs).toBeGreaterThan(0);
    expect(debugOverlay.margin).toBeGreaterThan(0);
  });
});
