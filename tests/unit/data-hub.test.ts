import { describe, expect, it } from 'vitest';
import {
  characterAbilityName,
  characterDefinitions,
  characterIds,
  characterOrStarter,
  characterRoster,
  defaultCharacterId,
  isCharacterId,
} from '../../src/data/characters';
import { echoConfig } from '../../src/data/echo';
import { gameConfig } from '../../src/data/game-config';
import { hubConfig } from '../../src/data/hub';

describe('character roster', () => {
  it('matches the four characters of docs/02 section 8', () => {
    expect(characterIds).toEqual(['chronicler', 'pyromancer', 'necromancer', 'warden']);
    expect(characterRoster).toHaveLength(characterIds.length);
    expect(Object.keys(characterDefinitions)).toEqual([...characterIds]);
  });

  it('keys every definition by its own id', () => {
    for (const id of characterIds) {
      expect(characterDefinitions[id].id).toBe(id);
    }
  });

  it('gives every hero a name, an ability and a description', () => {
    for (const definition of characterRoster) {
      expect(definition.name.trim().length).toBeGreaterThan(0);
      expect(characterAbilityName(definition.id).trim().length).toBeGreaterThan(0);
      expect(definition.description.trim().length).toBeGreaterThan(0);
    }
  });

  it('keeps the names unique', () => {
    const names = characterRoster.map((definition) => definition.name);

    expect(new Set(names).size).toBe(names.length);
  });

  it('gives each character its unlock rule from docs/02 section 8', () => {
    expect(characterDefinitions.chronicler.unlock).toEqual({ kind: 'start' });
    expect(characterDefinitions.pyromancer.unlock).toEqual({ kind: 'memory', cost: 2 });
    expect(characterDefinitions.necromancer.unlock).toEqual({
      kind: 'boss',
      bossId: 'stoneGuardian',
    });
    expect(characterDefinitions.warden.unlock).toEqual({ kind: 'boss', bossId: 'mireMother' });
  });

  it('gives each character its own starting loadout', () => {
    expect(characterDefinitions.chronicler.startingWeaponId).toBe('sparkWand');
    expect(characterDefinitions.pyromancer.startingWeaponId).toBe('fireball');
    expect(characterDefinitions.necromancer.startingWeaponId).toBe('spiritSummon');
    expect(characterDefinitions.warden.startingWeaponId).toBe('orbitBlades');

    const weapons = characterRoster.map((definition) => definition.startingWeaponId);

    expect(new Set(weapons).size).toBe(weapons.length);
  });

  it('starts a fresh save with the Chronicker', () => {
    expect(characterOrStarter(defaultCharacterId)).toBe(defaultCharacterId);
  });

  it('recognises only registry ids', () => {
    expect(isCharacterId('chronicler')).toBe(true);
    expect(isCharacterId('pyromancer')).toBe(true);
    expect(isCharacterId('hacker')).toBe(false);
    expect(isCharacterId('')).toBe(false);
    expect(isCharacterId(42)).toBe(false);
    expect(isCharacterId(null)).toBe(false);
  });

  it('never returns an unknown character', () => {
    expect(characterOrStarter('ghost')).toBe(defaultCharacterId);
    expect(characterOrStarter(undefined)).toBe(defaultCharacterId);
    expect(characterOrStarter('warden')).toBe('warden');
  });
});

describe('hub layout', () => {
  it('offers one cell per Echo slot plus the "no Echo" cell', () => {
    expect(hubConfig.choiceCells).toBe(echoConfig.maxSlots + 1);
  });

  it('has copy for every part of the screen', () => {
    const texts = [
      hubConfig.title,
      hubConfig.subtitle,
      hubConfig.characterLabel,
      hubConfig.echoLabel,
      hubConfig.shardsLabel,
      hubConfig.memoryLabel,
      hubConfig.abilityLabel,
      hubConfig.depthLabel,
      hubConfig.powerLabel,
      hubConfig.lockedLabel,
      hubConfig.selectedLabel,
      hubConfig.unlockMemoryTemplate,
      hubConfig.unlockMemoryPoorTemplate,
      hubConfig.unlockBossTemplate,
      hubConfig.purchaseFailedTemplate,
      hubConfig.purchaseDoneTemplate,
      hubConfig.saveFailedLabel,
      hubConfig.runCharacterLabel,
      hubConfig.emptySlotTitle,
      hubConfig.emptySlotBody,
      hubConfig.noneTitle,
      hubConfig.noneBody,
      hubConfig.noEchoHint,
      hubConfig.firstNodeHint,
      hubConfig.startLabel,
      hubConfig.startKey,
      hubConfig.treeLabel,
      hubConfig.treeKey,
      hubConfig.archiveLabel,
      hubConfig.archiveKey,
      hubConfig.altarLabel,
      hubConfig.altarKey,
      hubConfig.settingsLabel,
      hubConfig.settingsKey,
      hubConfig.creditsLabel,
      hubConfig.creditsKey,
      hubConfig.seedKey,
      hubConfig.seedDailyTemplate,
      hubConfig.seedStandardTemplate,
      hubConfig.seedDailyOn,
      hubConfig.seedStandardOn,
      hubConfig.seedSaveFailed,
      hubConfig.hint,
    ];

    for (const text of texts) {
      expect(text.trim().length).toBeGreaterThan(0);
    }
  });

  it('fits the character row inside the 1280x720 canvas', () => {
    const layout = hubConfig.layout;
    const rowWidth =
      characterIds.length * layout.characterWidth + (characterIds.length - 1) * layout.cardGap;

    expect(layout.cardLeft + rowWidth).toBeLessThanOrEqual(gameConfig.width);
  });

  it('fits the Echo row inside the canvas', () => {
    const layout = hubConfig.layout;
    const rowWidth =
      hubConfig.choiceCells * layout.characterWidth + (hubConfig.choiceCells - 1) * layout.cardGap;

    expect(layout.cardLeft + rowWidth).toBeLessThanOrEqual(gameConfig.width);
  });

  it('stacks the sections without overlapping', () => {
    const layout = hubConfig.layout;
    const characterBottom = layout.characterTop + layout.characterHeight;
    const echoBottom = layout.echoTop + layout.echoHeight;
    const buttonTop = layout.buttonY - layout.buttonHeight / 2;
    const buttonBottom = layout.buttonY + layout.buttonHeight / 2;
    const secondaryTop = layout.secondaryY - layout.secondaryHeight / 2;
    const secondaryBottom = layout.secondaryY + layout.secondaryHeight / 2;

    expect(layout.characterTop).toBeGreaterThan(layout.dividerY);
    expect(characterBottom).toBeLessThan(layout.echoTop);
    expect(echoBottom).toBeLessThan(layout.echoHintY);
    expect(layout.echoHintY).toBeLessThan(layout.firstNodeHintY);
    expect(layout.firstNodeHintY).toBeLessThan(buttonTop);
    expect(layout.echoHintY).toBeLessThan(buttonTop);
    expect(buttonBottom).toBeLessThan(secondaryTop);
    expect(secondaryBottom).toBeLessThan(layout.seedY);
    expect(layout.seedY).toBeLessThan(layout.statusY);
    expect(layout.statusY).toBeLessThan(layout.hintY);
    expect(layout.hintY).toBeLessThan(gameConfig.height);
  });

  it('leaves room for wrapped text inside a card', () => {
    expect(hubConfig.layout.padding * 2).toBeLessThan(hubConfig.layout.characterWidth);
    expect(hubConfig.layout.cardBodyOffset).toBeLessThan(hubConfig.layout.characterHeight);
    expect(hubConfig.layout.cardBodyOffset).toBeLessThan(hubConfig.layout.echoHeight);
  });

  it('places the tree, archive, altar, sound and credits buttons in one clear row', () => {
    const layout = hubConfig.layout;
    const centers = [
      layout.treeButtonX,
      layout.archiveButtonX,
      layout.altarButtonX,
      layout.settingsButtonX,
      layout.creditsButtonX,
    ];
    const left = (center: number): number => center - layout.secondaryWidth / 2;
    const right = (center: number): number => center + layout.secondaryWidth / 2;

    expect(left(centers[0] ?? 0)).toBeGreaterThanOrEqual(layout.dividerLeft);

    for (let index = 0; index < centers.length - 1; index += 1) {
      expect(right(centers[index] ?? 0)).toBeLessThan(left(centers[index + 1] ?? 0));
    }

    expect(right(centers[centers.length - 1] ?? 0)).toBeLessThanOrEqual(layout.dividerRight);
  });
});
