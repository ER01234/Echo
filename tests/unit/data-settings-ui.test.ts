import { describe, expect, it } from 'vitest';
import { gameConfig } from '../../src/data/game-config';
import { settingsConfig } from '../../src/data/settings-ui';

describe('sound settings layout', () => {
  it('has copy for every row and hint', () => {
    const texts = [
      settingsConfig.title,
      settingsConfig.subtitle,
      settingsConfig.musicLabel,
      settingsConfig.sfxLabel,
      settingsConfig.muteLabel,
      settingsConfig.muteOn,
      settingsConfig.muteOff,
      settingsConfig.shakeLabel,
      settingsConfig.damageNumbersLabel,
      settingsConfig.toggleOn,
      settingsConfig.toggleOff,
      settingsConfig.resetLabel,
      settingsConfig.resetValue,
      settingsConfig.resetConfirm,
      settingsConfig.resetFailedLabel,
      settingsConfig.backLabel,
      settingsConfig.backHint,
      settingsConfig.hint,
      settingsConfig.previewLabel,
      settingsConfig.savedLabel,
      settingsConfig.saveFailedLabel,
      settingsConfig.mutedHint,
    ];

    for (const text of texts) {
      expect(text.trim().length).toBeGreaterThan(0);
    }
  });

  it('fits the panel, rows and footer inside the 1280x720 canvas', () => {
    const layout = settingsConfig.layout;
    const panelRight = layout.panelLeft + layout.panelWidth;
    const panelBottom = layout.panelTop + layout.panelHeight;
    const rowRight = layout.rowLeft + layout.rowWidth;

    expect(layout.panelLeft).toBeGreaterThanOrEqual(0);
    expect(panelRight).toBeLessThanOrEqual(gameConfig.width);
    expect(panelBottom).toBeLessThanOrEqual(gameConfig.height);
    expect(layout.segmentsX + 10 * (layout.segmentWidth + layout.segmentGap)).toBeLessThan(
      rowRight,
    );
    expect(layout.plusX + layout.buttonSize / 2).toBeLessThanOrEqual(rowRight);
    expect(layout.minusX - layout.buttonSize / 2).toBeGreaterThan(layout.percentX);
    expect(layout.noteY).toBeLessThan(gameConfig.height);
  });

  it('stacks the three rows without overlapping', () => {
    const layout = settingsConfig.layout;

    for (let index = 0; index < layout.rowTops.length - 1; index += 1) {
      expect(layout.rowTops[index] + layout.rowHeight).toBeLessThan(layout.rowTops[index + 1]);
    }

    const lastRow = layout.rowTops[layout.rowTops.length - 1];
    const backTop = layout.backY - layout.backHeight / 2;

    expect(lastRow !== undefined ? lastRow + layout.rowHeight : 0).toBeLessThan(backTop);
    expect(backTop + layout.backHeight).toBeLessThan(layout.hintY);
    expect(layout.hintY).toBeLessThan(layout.statusY);
    expect(layout.statusY).toBeLessThan(layout.noteY);
  });
});
