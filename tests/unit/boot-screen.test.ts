import { describe, expect, it } from 'vitest';
import { bootScreen } from '../../src/data/boot-screen';

describe('bootScreen', () => {
  it('shows a title and a start prompt without stray whitespace', () => {
    expect(bootScreen.title.trim()).toBe(bootScreen.title);
    expect(bootScreen.title.length).toBeGreaterThan(0);

    expect(bootScreen.prompt.trim()).toBe(bootScreen.prompt);
    expect(bootScreen.prompt.length).toBeGreaterThan(0);
  });

  it('uses a positive pulse duration in whole milliseconds', () => {
    expect(Number.isInteger(bootScreen.pulseDurationMs)).toBe(true);
    expect(bootScreen.pulseDurationMs).toBeGreaterThan(0);
  });

  it('fades the prompt to a visible but dimmer alpha', () => {
    expect(bootScreen.pulseMinAlpha).toBeGreaterThan(0);
    expect(bootScreen.pulseMinAlpha).toBeLessThan(1);
  });
});
