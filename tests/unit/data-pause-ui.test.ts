import { describe, expect, it } from 'vitest';
import { gameConfig } from '../../src/data/game-config';
import { pauseConfig } from '../../src/data/pause-ui';

describe('pause overlay copy', () => {
  it('has copy for every row, label and hint', () => {
    const texts = [
      pauseConfig.title,
      pauseConfig.subtitle,
      pauseConfig.summaryTemplate,
      pauseConfig.resumeLabel,
      pauseConfig.resumeKey,
      pauseConfig.restartLabel,
      pauseConfig.restartKey,
      pauseConfig.hubLabel,
      pauseConfig.hubKey,
      pauseConfig.hint,
    ];

    for (const text of texts) {
      expect(text.trim().length).toBeGreaterThan(0);
    }
  });

  it('fills every summary token', () => {
    for (const token of ['room', 'total', 'hp', 'maxHp', 'shards']) {
      expect(pauseConfig.summaryTemplate).toContain(`{${token}}`);
    }
  });

  it('keeps the ducking and dimming factors sane', () => {
    expect(pauseConfig.musicDuck).toBeGreaterThan(0);
    expect(pauseConfig.musicDuck).toBeLessThan(1);
    expect(pauseConfig.overlayAlpha).toBeGreaterThan(0);
    expect(pauseConfig.overlayAlpha).toBeLessThan(1);
  });
});

describe('pause overlay layout', () => {
  it('centres the panel inside the 1280x720 canvas', () => {
    const layout = pauseConfig.layout;

    expect(layout.panelX - layout.panelWidth / 2).toBeGreaterThanOrEqual(0);
    expect(layout.panelX + layout.panelWidth / 2).toBeLessThanOrEqual(gameConfig.width);
    expect(layout.panelY - layout.panelHeight / 2).toBeGreaterThanOrEqual(0);
    expect(layout.panelY + layout.panelHeight / 2).toBeLessThanOrEqual(gameConfig.height);
  });

  it('stacks three rows between the summary and the hint', () => {
    const { layout } = pauseConfig;

    expect(layout.rowYs).toHaveLength(3);
    expect(layout.titleY).toBeLessThan(layout.subtitleY);
    expect(layout.subtitleY).toBeLessThan(layout.summaryY);
    expect(layout.summaryY + pauseConfig.sizes.summary).toBeLessThan(layout.rowYs[0] ?? 0);

    for (let index = 0; index < layout.rowYs.length - 1; index += 1) {
      expect((layout.rowYs[index] ?? 0) + layout.rowHeight).toBeLessThan(
        layout.rowYs[index + 1] ?? 0,
      );
    }

    const lastRow = layout.rowYs[layout.rowYs.length - 1] ?? 0;

    expect(lastRow + layout.rowHeight / 2).toBeLessThan(layout.hintY);
    expect(layout.hintY + pauseConfig.sizes.hint).toBeLessThan(
      layout.panelY + layout.panelHeight / 2,
    );
  });

  it('keeps the rows inside the panel width', () => {
    const { layout } = pauseConfig;

    expect(layout.rowWidth).toBeLessThan(layout.panelWidth);
    expect(layout.panelX - layout.rowWidth / 2).toBeGreaterThan(
      layout.panelX - layout.panelWidth / 2,
    );
    expect(layout.panelX + layout.rowWidth / 2).toBeLessThan(layout.panelX + layout.panelWidth / 2);
  });
});
