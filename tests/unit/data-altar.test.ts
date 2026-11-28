import { describe, expect, it } from 'vitest';
import { altarConfig, altarValue } from '../../src/data/altar';
import { echoConfig } from '../../src/data/echo';
import { gameConfig } from '../../src/data/game-config';

describe('altar data', () => {
  it('has copy for every part of the screen', () => {
    const texts = [
      altarConfig.title,
      altarConfig.subtitle,
      altarConfig.slotsLabel,
      altarConfig.shardsLabel,
      altarConfig.depthLabel,
      altarConfig.powerLabel,
      altarConfig.weaponsLabel,
      altarConfig.upgradesLabel,
      altarConfig.tagLabel,
      altarConfig.valueLabel,
      altarConfig.emptyTitle,
      altarConfig.emptyBody,
      altarConfig.meltLabel,
      altarConfig.confirmLabel,
      altarConfig.confirmHint,
      altarConfig.meltedMessage,
      altarConfig.emptySlotMessage,
      altarConfig.missingMessage,
      altarConfig.storageFailedMessage,
      altarConfig.formula,
      altarConfig.warning,
      altarConfig.hint,
      altarConfig.noWeapons,
      altarConfig.noTag,
    ];

    for (const text of texts) {
      expect(text.trim().length).toBeGreaterThan(0);
    }
  });

  it('prices every Echo with positive whole numbers', () => {
    for (const value of Object.values(altarValue)) {
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThan(0);
    }
  });

  it('spells the formula from the same numbers the rule uses', () => {
    expect(altarConfig.formula).toContain(`= ${altarValue.base} +`);
    expect(altarConfig.formula).toContain(`${altarValue.perDepth} × ГЛУБИНА`);
    expect(altarConfig.formula).toContain(`${altarValue.perWeapon} × ОРУЖИЕ`);
    expect(altarConfig.formula).toContain(`${altarValue.perUpgrade} × УЛУЧШЕНИЕ`);
  });

  it('lays out one card per Echo slot', () => {
    const layout = altarConfig.layout;
    const slots = echoConfig.maxSlots;
    const rowWidth = slots * layout.cardWidth + (slots - 1) * layout.cardGap;

    expect(layout.cardLeft + rowWidth).toBeLessThanOrEqual(gameConfig.width);
  });

  it('stacks the sections without overlapping', () => {
    const layout = altarConfig.layout;
    const cardBottom = layout.cardTop + layout.cardHeight;

    expect(layout.cardTop).toBeGreaterThan(layout.dividerY);
    expect(cardBottom).toBeLessThan(layout.formulaY);
    expect(layout.formulaY).toBeLessThan(layout.warningY);
    expect(layout.warningY).toBeLessThan(layout.hintY);
    expect(layout.hintY).toBeLessThan(layout.messageY);
    expect(layout.messageY).toBeLessThan(gameConfig.height);
  });

  it('keeps the card text inside the card', () => {
    const layout = altarConfig.layout;

    expect(layout.cardActionOffset).toBeLessThan(layout.cardHeight);
    expect(layout.cardValueOffset).toBeLessThan(layout.cardActionOffset);
    expect(layout.cardWeaponsOffset).toBeLessThan(layout.cardUpgradesOffset);
    expect(layout.cardUpgradesOffset).toBeLessThan(layout.cardTagOffset);
    expect(layout.cardTagOffset).toBeLessThan(layout.cardValueOffset);
    expect(layout.padding * 2).toBeLessThan(layout.cardWidth);
  });

  it('keeps the second press armed long enough to be deliberate', () => {
    expect(altarConfig.confirmTimeoutMs).toBeGreaterThanOrEqual(1000);
  });
});
