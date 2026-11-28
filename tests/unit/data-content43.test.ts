import { describe, expect, it } from 'vitest';
import { mutationList } from '../../src/data/mutations';
import { synergyDefinitions } from '../../src/data/synergies';
import { upgradeDefinitions, upgradesOfKind } from '../../src/data/upgrades';
import type { UpgradeDefinition } from '../../src/data/upgrades';
import { contentDatabase, findContentIssues } from '../../src/data/validation';
import type { ContentDatabase } from '../../src/data/validation';
import { weaponDefinitions } from '../../src/data/weapons';
import type { WeaponDefinition } from '../../src/data/weapons';
import { createPlayer } from '../../src/sim/player';
import { applyUpgrade } from '../../src/sim/upgrade';
import { World } from '../../src/sim/world';

function issuesOf(database: ContentDatabase): string {
  return findContentIssues(database)
    .map((issue) => `${issue.path}: ${issue.message}`)
    .join('\n');
}

function withWeapon(id: string, weapon: WeaponDefinition): ContentDatabase {
  return { ...contentDatabase, weapons: { ...contentDatabase.weapons, [id]: weapon } };
}

function withUpgrade(id: string, upgrade: UpgradeDefinition): ContentDatabase {
  return { ...contentDatabase, upgrades: { ...contentDatabase.upgrades, [id]: upgrade } };
}

function makePlayer() {
  const world = new World({ seed: 1 });
  const player = createPlayer(world, { weapons: [] });

  if (player === null) {
    throw new Error('expected a player');
  }

  return player;
}

describe('task 4.3 content', () => {
  it('ships eight weapons, twenty-eight passives, ten mutations and fifteen synergies', () => {
    expect(Object.keys(weaponDefinitions)).toHaveLength(8);
    expect(upgradesOfKind('passive')).toHaveLength(28);
    expect(mutationList()).toHaveLength(10);
    expect(Object.keys(synergyDefinitions)).toHaveLength(15);
  });

  it('covers all six weapon behaviours', () => {
    const kinds = new Set(Object.values(weaponDefinitions).map((weapon) => weapon.kind));

    expect([...kinds].sort()).toEqual(['aura', 'chain', 'orbit', 'projectile', 'summon', 'trail']);
    expect(weaponDefinitions.chainLightning.color).toBe('shock');
    expect(weaponDefinitions.fireTrail.color).toBe('fire');
    expect(weaponDefinitions.poisonCloud.color).toBe('poison');
  });

  it('gives every mutation either modifiers or a signature effect', () => {
    for (const mutation of mutationList()) {
      expect(mutation.modifiers.length + (mutation.effect === undefined ? 0 : 1)).toBeGreaterThan(
        0,
      );
    }

    const effects = mutationList().filter((mutation) => mutation.effect !== undefined);

    expect(effects.map((mutation) => mutation.effect).sort()).toEqual([
      'bloodPact',
      'echoStrike',
      'emberTrail',
      'vampirism',
    ]);
  });

  it('passes validation with the shipped data', () => {
    expect(findContentIssues()).toEqual([]);
  });
});

describe('mutation stat effects', () => {
  it('glass cannon doubles damage and halves max HP', () => {
    const player = makePlayer();
    const damage = player.stats.get('damage');
    const maxHp = player.stats.get('maxHp');

    applyUpgrade(player, upgradeDefinitions.glassCannon);

    expect(player.stats.get('damage')).toBeCloseTo(damage * 2, 6);
    expect(player.stats.get('maxHp')).toBeCloseTo(maxHp * 0.5, 6);
    expect(player.entity.maxHp).toBeCloseTo(maxHp * 0.5, 6);
  });

  it('swarm adds projectiles and cuts damage', () => {
    const player = makePlayer();
    const damage = player.stats.get('damage');

    applyUpgrade(player, upgradeDefinitions.swarm);

    expect(player.stats.get('projectileCount')).toBe(4);
    expect(player.stats.get('damage')).toBeCloseTo(damage * 0.6, 6);
  });

  it('berserk trades max HP for attack speed', () => {
    const player = makePlayer();
    const attackSpeed = player.stats.get('attackSpeed');
    const maxHp = player.stats.get('maxHp');

    applyUpgrade(player, upgradeDefinitions.berserk);

    expect(player.stats.get('attackSpeed')).toBeCloseTo(attackSpeed * 1.5, 6);
    expect(player.stats.get('maxHp')).toBeCloseTo(maxHp * 0.7, 6);
  });
});

describe('task 4.3 validation', () => {
  it('rejects a chain without targets or a broken falloff', () => {
    const noTargets = {
      ...weaponDefinitions.chainLightning,
      chain: { jumpRange: 190, maxTargets: 0, falloff: 0.7 },
    } as unknown as WeaponDefinition;

    expect(issuesOf(withWeapon('chainLightning', noTargets))).toContain(
      'weapons.chainLightning.chain.maxTargets: must be >= 1',
    );
  });

  it('rejects a trail without a tick interval', () => {
    const broken = {
      ...weaponDefinitions.fireTrail,
      trail: { ...weaponDefinitions.fireTrail.trail, tickInterval: 0 },
    } as unknown as WeaponDefinition;

    expect(issuesOf(withWeapon('fireTrail', broken))).toContain(
      'weapons.fireTrail.trail.tickInterval: must be > 0',
    );
  });

  it('rejects an aura with an unknown status', () => {
    const broken = {
      ...weaponDefinitions.poisonCloud,
      aura: { ...weaponDefinitions.poisonCloud.aura, status: 'freeze' },
    } as unknown as WeaponDefinition;

    expect(issuesOf(withWeapon('poisonCloud', broken))).toContain(
      'weapons.poisonCloud.aura.status: unknown status freeze',
    );
  });

  it('rejects an unknown mutation effect', () => {
    const broken = {
      ...upgradeDefinitions.glassCannon,
      effect: 'timeStop',
    } as unknown as UpgradeDefinition;

    expect(issuesOf(withUpgrade('glassCannon', broken))).toContain(
      'upgrades.glassCannon.effect: unknown mutation effect timeStop',
    );
  });

  it('rejects a signature effect on a passive', () => {
    const broken = {
      ...upgradeDefinitions.thickHide,
      effect: 'bloodPact',
    } as unknown as UpgradeDefinition;

    expect(issuesOf(withUpgrade('thickHide', broken))).toContain(
      'upgrades.thickHide.effect: only mutations carry an effect',
    );
  });

  it('rejects a mutation with neither modifiers nor an effect', () => {
    const broken = {
      ...upgradeDefinitions.glassCannon,
      modifiers: [],
    } as unknown as UpgradeDefinition;

    expect(issuesOf(withUpgrade('glassCannon', broken))).toContain(
      'upgrades.glassCannon.modifiers: a mutation needs modifiers or an effect',
    );
  });
});
