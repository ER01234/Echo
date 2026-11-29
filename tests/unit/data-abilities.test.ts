import { describe, expect, it } from 'vitest';
import { abilityDefinitions, abilityIds, isAbilityId } from '../../src/data/abilities';
import type { AbilityDefinition } from '../../src/data/abilities';
import {
  characterBaseStats,
  characterDefinitions,
  characterRoster,
  defaultCharacterId,
} from '../../src/data/characters';
import type { CharacterDefinition } from '../../src/data/characters';
import { playerStats } from '../../src/data/player';
import { contentDatabase, findContentIssues } from '../../src/data/validation';
import { weaponDefinitions } from '../../src/data/weapons';

describe('ability definitions', () => {
  it('ships the four signature abilities of docs/02 section 8', () => {
    expect(abilityIds).toEqual(['pause', 'flash', 'raise', 'bastion']);
    expect(Object.keys(abilityDefinitions).sort()).toEqual([...abilityIds].sort());
  });

  it('keys every definition by its own id and keeps the 12-20 s cooldown', () => {
    for (const id of abilityIds) {
      const ability = abilityDefinitions[id];

      expect(ability.id).toBe(id);
      expect(ability.cooldown).toBeGreaterThanOrEqual(12);
      expect(ability.cooldown).toBeLessThanOrEqual(20);
      expect(ability.name.trim().length).toBeGreaterThan(0);
      expect(ability.description.trim().length).toBeGreaterThan(0);
    }
  });

  it('recognises only registry ids', () => {
    expect(isAbilityId('pause')).toBe(true);
    expect(isAbilityId('flash')).toBe(true);
    expect(isAbilityId('meteor')).toBe(false);
    expect(isAbilityId(null)).toBe(false);
  });

  it('keeps every kind-specific number positive', () => {
    const positive = (value: number): boolean => Number.isFinite(value) && value > 0;

    for (const ability of Object.values(abilityDefinitions) as AbilityDefinition[]) {
      switch (ability.kind) {
        case 'pause':
          expect(positive(ability.duration)).toBe(true);
          expect(ability.timeScale).toBeGreaterThan(0);
          expect(ability.timeScale).toBeLessThan(1);
          break;
        case 'flash':
          expect(positive(ability.radius)).toBe(true);
          expect(positive(ability.damageMultiplier)).toBe(true);
          break;
        case 'raise':
          expect(positive(ability.count)).toBe(true);
          expect(positive(ability.duration)).toBe(true);
          expect(positive(ability.fireInterval)).toBe(true);
          expect(positive(ability.damageMultiplier)).toBe(true);
          break;
        case 'bastion':
          expect(positive(ability.shield)).toBe(true);
          expect(positive(ability.duration)).toBe(true);
          break;
      }
    }
  });
});

describe('character kits', () => {
  it('points every character at a real ability', () => {
    for (const definition of characterRoster) {
      expect(abilityDefinitions[definition.abilityId]).toBeDefined();
    }
  });

  it('gives every character a real starting weapon', () => {
    for (const definition of characterRoster) {
      expect(weaponDefinitions[definition.startingWeaponId]).toBeDefined();
    }
  });

  it('applies overrides on top of the Chronicker base block', () => {
    expect(characterBaseStats(defaultCharacterId)).toEqual(playerStats);
    expect(characterBaseStats('pyromancer').maxHp).toBe(85);
    expect(characterBaseStats('pyromancer').damage).toBe(12);
    expect(characterBaseStats('warden').maxHp).toBe(130);
    expect(characterBaseStats('necromancer').maxHp).toBe(90);
  });

  it('makes the four kits mechanically different', () => {
    expect(characterBaseStats('pyromancer').damage).toBeGreaterThan(
      characterBaseStats('chronicler').damage,
    );
    expect(characterBaseStats('warden').maxHp).toBeGreaterThan(
      characterBaseStats('chronicler').maxHp,
    );
    expect(characterBaseStats('warden').moveSpeed).toBeLessThan(
      characterBaseStats('chronicler').moveSpeed,
    );

    const abilities = characterRoster.map((definition) => definition.abilityId);

    expect(new Set(abilities).size).toBe(abilities.length);
  });

  it('gives each hero its own dominant tag through the starting weapon', () => {
    const tags = characterRoster.map(
      (definition) => weaponDefinitions[definition.startingWeaponId].tag,
    );

    expect(new Set(tags).size).toBe(tags.length);
  });
});

describe('ability validation', () => {
  it('rejects a cooldown outside the documented 12-20 second range', () => {
    const broken = {
      ...abilityDefinitions.flash,
      id: 'tooFast',
      cooldown: 5,
    } as unknown as AbilityDefinition;
    const database = {
      ...contentDatabase,
      abilities: { ...contentDatabase.abilities, tooFast: broken },
    };

    expect(findContentIssues(database)).toContainEqual({
      path: 'abilities.tooFast.cooldown',
      message: 'must be >= 12, got 5',
    });
  });

  it('rejects a character whose ability does not exist', () => {
    const broken = {
      ...characterDefinitions.warden,
      abilityId: 'meteor',
    } as unknown as CharacterDefinition;
    const database = {
      ...contentDatabase,
      characters: { ...contentDatabase.characters, warden: broken },
    };

    expect(findContentIssues(database)).toContainEqual({
      path: 'characters.warden.abilityId',
      message: 'unknown ability "meteor"',
    });
  });

  it('rejects a character whose boss unlock points at a minion', () => {
    const broken = {
      ...characterDefinitions.warden,
      unlock: { kind: 'boss', bossId: 'crawler' },
    } as unknown as CharacterDefinition;
    const database = {
      ...contentDatabase,
      characters: { ...contentDatabase.characters, warden: broken },
    };

    expect(findContentIssues(database)).toContainEqual({
      path: 'characters.warden.unlock.bossId',
      message: 'enemy "crawler" must have role "boss"',
    });
  });
});
