import { describe, expect, it } from 'vitest';
import { biomeDefinitions } from '../../src/data/biomes';
import type { BiomeDefinition } from '../../src/data/biomes';
import { enemyDefinitions } from '../../src/data/enemies';
import type { EnemyDefinition } from '../../src/data/enemies';
import { upgradeDefinitions, upgradeModifiers } from '../../src/data/upgrades';
import type { UpgradeDefinition } from '../../src/data/upgrades';
import { statusDefinitions } from '../../src/data/statuses';
import type { StatusDefinition } from '../../src/data/statuses';
import { synergyDefinitions } from '../../src/data/synergies';
import type { SynergyDefinition } from '../../src/data/synergies';
import { assertContentValid, contentDatabase, findContentIssues } from '../../src/data/validation';
import type { ContentDatabase } from '../../src/data/validation';
import { weaponDefinitions } from '../../src/data/weapons';
import type { WeaponDefinition } from '../../src/data/weapons';

function databaseWith(overrides: Partial<ContentDatabase>): ContentDatabase {
  // Character validation needs the full weapon/ability registries; the broken
  // data cases replace one category in isolation, so drop the roster there.
  return { ...contentDatabase, characters: {}, ...overrides };
}

function issuesOf(database: ContentDatabase): string {
  return findContentIssues(database)
    .map((issue) => `${issue.path}: ${issue.message}`)
    .join('\n');
}

const passive: UpgradeDefinition = {
  id: 'testPassive',
  name: 'Тестовая пассивка',
  kind: 'passive',
  rarity: 'common',
  tags: ['fire'],
  description: 'Тестовое описание',
  modifiers: [{ stat: 'damage', kind: 'flat', value: 1 }],
};

const testStatus = {
  ...statusDefinitions.burning,
  id: 'testStatus',
  name: 'Тестовый статус',
} as unknown as StatusDefinition;

function brokenStatus(
  overrides: Partial<Record<keyof StatusDefinition, unknown>>,
): StatusDefinition {
  return { ...testStatus, ...overrides } as unknown as StatusDefinition;
}

function statusDatabase(status: StatusDefinition): ContentDatabase {
  return databaseWith({ statuses: { ...statusDefinitions, testStatus: status } });
}

const testSynergy: SynergyDefinition = {
  id: 'testSynergy',
  name: 'Тестовая синергия',
  description: 'Тестовое описание',
  tags: ['fire', 'poison'],
  trigger: 'onKill',
  requiredStatus: 'burning',
  effect: { kind: 'areaStatus', radius: 90, status: 'poison' },
};

function brokenSynergy(overrides: Partial<Record<string, unknown>>): SynergyDefinition {
  return { ...testSynergy, ...overrides } as unknown as SynergyDefinition;
}

function synergyDatabase(synergy: SynergyDefinition): ContentDatabase {
  return databaseWith({ synergies: { ...synergyDefinitions, testSynergy: synergy } });
}

function brokenUpgrade(
  overrides: Partial<Record<keyof UpgradeDefinition, unknown>>,
): UpgradeDefinition {
  return { ...passive, ...overrides } as unknown as UpgradeDefinition;
}

const testWeapon: WeaponDefinition = {
  ...weaponDefinitions.sparkWand,
  id: 'testWand',
  name: 'Тестовый жезл',
};

function brokenWeapon(overrides: Partial<Record<string, unknown>>): WeaponDefinition {
  return { ...testWeapon, ...overrides } as unknown as WeaponDefinition;
}

const testEnemy: EnemyDefinition = {
  ...enemyDefinitions.crawler,
  id: 'testCrawler',
  name: 'Тестовый ползун',
};

const testBoss: EnemyDefinition = {
  ...testEnemy,
  id: 'testBoss',
  name: 'Тестовый босс',
  role: 'boss',
  boss: enemyDefinitions.stoneGuardian.boss,
};

const testElite: EnemyDefinition = {
  ...testEnemy,
  id: 'testElite',
  name: 'Тестовый элитный',
  role: 'elite',
};

function brokenEnemy(overrides: Partial<Record<keyof EnemyDefinition, unknown>>): EnemyDefinition {
  return { ...testEnemy, ...overrides } as unknown as EnemyDefinition;
}

const testBiome: BiomeDefinition = {
  id: 'testBiome',
  name: 'Тестовый биом',
  theme: 'Тестовая тема',
  enemyIds: ['crawler'],
  eliteIds: [],
  bossId: null,
  arena: {
    floor: 'bg',
    grid: 'line',
    accent: 'steel',
    pattern: 'stone',
  },
};

function brokenBiome(overrides: Partial<Record<keyof BiomeDefinition, unknown>>): BiomeDefinition {
  return { ...testBiome, ...overrides } as unknown as BiomeDefinition;
}

const testEnemies: Readonly<Record<string, EnemyDefinition>> = {
  ...enemyDefinitions,
  testBoss,
  testElite,
};

function biomeDatabase(biome: BiomeDefinition): ContentDatabase {
  return databaseWith({ enemies: testEnemies, biomes: { testBiome: biome } });
}

describe('content database', () => {
  it('registers every content category from its data module', () => {
    expect(contentDatabase.statuses).toBe(statusDefinitions);
    expect(contentDatabase.synergies).toBe(synergyDefinitions);
    expect(contentDatabase.upgrades).toBe(upgradeDefinitions);
    expect(contentDatabase.weapons).toBe(weaponDefinitions);
    expect(contentDatabase.enemies).toBe(enemyDefinitions);
    expect(contentDatabase.biomes).toBe(biomeDefinitions);
    expect(Object.keys(contentDatabase.statuses).length).toBeGreaterThan(0);
    expect(Object.keys(contentDatabase.synergies).length).toBeGreaterThan(0);
    expect(Object.keys(contentDatabase.weapons).length).toBeGreaterThan(0);
    expect(Object.keys(contentDatabase.enemies).length).toBeGreaterThan(0);
    expect(Object.keys(contentDatabase.biomes).length).toBeGreaterThan(0);
  });

  it('ships twenty-eight passives, ten mutations and fifteen synergies', () => {
    const upgrades = Object.values(upgradeDefinitions);
    const passives = upgrades.filter((upgrade) => upgrade.kind === 'passive');
    const mutations = upgrades.filter((upgrade) => upgrade.kind === 'mutation');

    expect(passives).toHaveLength(28);
    expect(mutations).toHaveLength(10);
    expect(Object.keys(synergyDefinitions)).toHaveLength(15);
  });

  it('passes validation with the shipped data', () => {
    expect(findContentIssues()).toEqual([]);
    expect(() => assertContentValid()).not.toThrow();
  });

  it('requires the definition id to match its registry key', () => {
    const issues = findContentIssues(databaseWith({ upgrades: { otherKey: passive } }));

    expect(issues).toContainEqual({
      path: 'upgrades.otherKey.id',
      message: 'must match the registry key "otherKey"',
    });
  });

  it('rejects an id shared by two content categories', () => {
    const duplicate: UpgradeDefinition = { ...passive, id: 'sparkWand' };
    const issues = issuesOf(databaseWith({ upgrades: { sparkWand: duplicate } }));

    expect(issues).toContain('weapons.sparkWand.id: id "sparkWand" is already used in upgrades');
  });

  it('reports every problem with its path when asserting', () => {
    const database = databaseWith({ upgrades: { testPassive: brokenUpgrade({ name: '' }) } });

    expect(() => assertContentValid(database)).toThrow(/upgrades\.testPassive\.name/);
  });
});

describe('status validation', () => {
  it('accepts a well-formed status', () => {
    expect(findContentIssues(statusDatabase(testStatus))).toEqual([]);
  });

  const brokenStatuses: ReadonlyArray<{
    readonly name: string;
    readonly status: StatusDefinition;
    readonly path: string;
    readonly message: string;
  }> = [
    {
      name: 'a blank name',
      status: brokenStatus({ name: ' ' }),
      path: 'statuses.testStatus.name',
      message: 'must be a non-empty string',
    },
    {
      name: 'an unknown palette colour',
      status: brokenStatus({ color: 'neon' }),
      path: 'statuses.testStatus.color',
      message: 'unknown palette colour neon',
    },
    {
      name: 'a negative duration',
      status: brokenStatus({ duration: -1 }),
      path: 'statuses.testStatus.duration',
      message: 'must be >= 0',
    },
    {
      name: 'zero max stacks',
      status: brokenStatus({ maxStacks: 0 }),
      path: 'statuses.testStatus.maxStacks',
      message: 'must be >= 1',
    },
    {
      name: 'a zero speed multiplier',
      status: brokenStatus({ speedMultiplier: 0 }),
      path: 'statuses.testStatus.speedMultiplier',
      message: 'must be > 0',
    },
    {
      name: 'damage without a tick interval',
      status: brokenStatus({ tickDamage: 2, tickInterval: 0 }),
      path: 'statuses.testStatus.tickInterval',
      message: 'must be > 0 when tickDamage is positive',
    },
    {
      name: 'a chain without a radius',
      status: brokenStatus({ chainDamage: 3, chainRadius: 0 }),
      path: 'statuses.testStatus.chainRadius',
      message: 'must be > 0 when chainDamage is positive',
    },
    {
      name: 'a chain without targets',
      status: brokenStatus({ chainDamage: 3, maxChainTargets: 0 }),
      path: 'statuses.testStatus.maxChainTargets',
      message: 'must be > 0 when chainDamage is positive',
    },
    {
      name: 'an unknown tag',
      status: brokenStatus({ tag: 'ice' }),
      path: 'statuses.testStatus.tag',
      message: 'unknown tag ice',
    },
  ];

  for (const testCase of brokenStatuses) {
    it(`rejects ${testCase.name}`, () => {
      const issues = issuesOf(statusDatabase(testCase.status));

      expect(issues).toContain(`${testCase.path}: ${testCase.message}`);
    });
  }
});

describe('synergy validation', () => {
  it('accepts a well-formed synergy', () => {
    expect(findContentIssues(synergyDatabase(testSynergy))).toEqual([]);
  });

  const brokenSynergies: ReadonlyArray<{
    readonly name: string;
    readonly synergy: SynergyDefinition;
    readonly path: string;
    readonly message: string;
  }> = [
    {
      name: 'a blank name',
      synergy: brokenSynergy({ name: ' ' }),
      path: 'synergies.testSynergy.name',
      message: 'must be a non-empty string',
    },
    {
      name: 'an unknown tag',
      synergy: brokenSynergy({ tags: ['fire', 'ice'] }),
      path: 'synergies.testSynergy.tags[1]',
      message: 'unknown tag ice',
    },
    {
      name: 'duplicate tags',
      synergy: brokenSynergy({ tags: ['fire', 'fire'] }),
      path: 'synergies.testSynergy.tags',
      message: 'tags must be distinct',
    },
    {
      name: 'an unknown trigger',
      synergy: brokenSynergy({ trigger: 'onTick' }),
      path: 'synergies.testSynergy.trigger',
      message: 'unknown trigger onTick',
    },
    {
      name: 'a source tag on a non-hit trigger',
      synergy: brokenSynergy({ sourceTag: 'guard' }),
      path: 'synergies.testSynergy.sourceTag',
      message: 'only onHit synergies use sourceTag',
    },
    {
      name: 'a required status on a non-kill trigger',
      synergy: brokenSynergy({ trigger: 'onHit', requiredStatus: 'burning' }),
      path: 'synergies.testSynergy.requiredStatus',
      message: 'only onKill synergies use requiredStatus',
    },
    {
      name: 'a zero area radius',
      synergy: brokenSynergy({
        effect: { kind: 'areaStatus', radius: 0, status: 'poison' },
      }),
      path: 'synergies.testSynergy.effect.radius',
      message: 'must be > 0',
    },
    {
      name: 'an unknown effect status',
      synergy: brokenSynergy({
        effect: { kind: 'applyStatus', status: 'freeze' },
      }),
      path: 'synergies.testSynergy.effect.status',
      message: 'unknown status freeze',
    },
    {
      name: 'a negative area damage multiplier',
      synergy: brokenSynergy({
        effect: { kind: 'areaDamage', radius: 100, damageMultiplier: -1 },
      }),
      path: 'synergies.testSynergy.effect.damageMultiplier',
      message: 'must be >= 0',
    },
    {
      name: 'a puddle with zero duration',
      synergy: brokenSynergy({
        effect: {
          kind: 'spawnPuddle',
          radius: 60,
          duration: 0,
          tickInterval: 0.5,
          status: 'poison',
        },
      }),
      path: 'synergies.testSynergy.effect.duration',
      message: 'must be > 0',
    },
  ];

  for (const testCase of brokenSynergies) {
    it(`rejects ${testCase.name}`, () => {
      const issues = issuesOf(synergyDatabase(testCase.synergy));

      expect(issues).toContain(`${testCase.path}: ${testCase.message}`);
    });
  }
});

describe('upgrade validation', () => {
  it('accepts a well-formed upgrade and stamps its id on modifiers', () => {
    expect(findContentIssues(databaseWith({ upgrades: { testPassive: passive } }))).toEqual([]);
    expect(upgradeModifiers(passive)).toEqual([
      { stat: 'damage', kind: 'flat', value: 1, source: 'testPassive' },
    ]);
  });

  const brokenUpgrades: ReadonlyArray<{
    readonly name: string;
    readonly upgrade: UpgradeDefinition;
    readonly path: string;
    readonly message: string;
  }> = [
    {
      name: 'a blank name',
      upgrade: brokenUpgrade({ name: ' ' }),
      path: 'upgrades.testPassive.name',
      message: 'must be a non-empty string',
    },
    {
      name: 'an unknown kind',
      upgrade: brokenUpgrade({ kind: 'curse' }),
      path: 'upgrades.testPassive.kind',
      message: 'unknown upgrade kind curse',
    },
    {
      name: 'an unknown rarity',
      upgrade: brokenUpgrade({ rarity: 'mythic' }),
      path: 'upgrades.testPassive.rarity',
      message: 'unknown rarity mythic',
    },
    {
      name: 'tags that are not an array',
      upgrade: brokenUpgrade({ tags: 'fire' }),
      path: 'upgrades.testPassive.tags',
      message: 'must be an array of tags',
    },
    {
      name: 'an unknown tag',
      upgrade: brokenUpgrade({ tags: ['ice'] }),
      path: 'upgrades.testPassive.tags[0]',
      message: 'unknown tag ice',
    },
    {
      name: 'a duplicate tag',
      upgrade: brokenUpgrade({ tags: ['fire', 'fire'] }),
      path: 'upgrades.testPassive.tags[1]',
      message: 'duplicate tag "fire"',
    },
    {
      name: 'a blank description',
      upgrade: brokenUpgrade({ description: ' ' }),
      path: 'upgrades.testPassive.description',
      message: 'must be a non-empty string',
    },
    {
      name: 'missing modifiers',
      upgrade: brokenUpgrade({ modifiers: undefined }),
      path: 'upgrades.testPassive.modifiers',
      message: 'must be an array',
    },
    {
      name: 'a non-object modifier',
      upgrade: brokenUpgrade({ modifiers: [null] }),
      path: 'upgrades.testPassive.modifiers[0]',
      message: 'must be an object',
    },
    {
      name: 'an unknown stat',
      upgrade: brokenUpgrade({ modifiers: [{ stat: 'speed', kind: 'flat', value: 1 }] }),
      path: 'upgrades.testPassive.modifiers[0].stat',
      message: 'unknown stat speed',
    },
    {
      name: 'an unknown modifier kind',
      upgrade: brokenUpgrade({ modifiers: [{ stat: 'damage', kind: 'mul', value: 1 }] }),
      path: 'upgrades.testPassive.modifiers[0].kind',
      message: 'unknown modifier kind mul',
    },
    {
      name: 'a non-finite modifier value',
      upgrade: brokenUpgrade({
        modifiers: [{ stat: 'damage', kind: 'flat', value: Number.NaN }],
      }),
      path: 'upgrades.testPassive.modifiers[0].value',
      message: 'must be a finite number',
    },
    {
      name: 'a non-positive multiplier',
      upgrade: brokenUpgrade({ modifiers: [{ stat: 'damage', kind: 'mult', value: 0 }] }),
      path: 'upgrades.testPassive.modifiers[0].value',
      message: 'multiplier must be > 0',
    },
    {
      name: 'an addPct that zeroes the stat',
      upgrade: brokenUpgrade({ modifiers: [{ stat: 'damage', kind: 'addPct', value: -1 }] }),
      path: 'upgrades.testPassive.modifiers[0].value',
      message: 'addPct must be > -1',
    },
    {
      name: 'a fractional flat pierce',
      upgrade: brokenUpgrade({ modifiers: [{ stat: 'pierce', kind: 'flat', value: 1.5 }] }),
      path: 'upgrades.testPassive.modifiers[0].value',
      message: 'flat pierce must be an integer',
    },
  ];

  for (const testCase of brokenUpgrades) {
    it(`rejects ${testCase.name}`, () => {
      const issues = issuesOf(databaseWith({ upgrades: { testPassive: testCase.upgrade } }));

      expect(issues).toContain(`${testCase.path}: ${testCase.message}`);
    });
  }
});

describe('weapon validation', () => {
  it('accepts a well-formed weapon', () => {
    expect(findContentIssues(databaseWith({ weapons: { testWand: testWeapon } }))).toEqual([]);
  });

  const brokenWeapons: ReadonlyArray<{
    readonly name: string;
    readonly weapon: WeaponDefinition;
    readonly path: string;
    readonly message: string;
  }> = [
    {
      name: 'a blank name',
      weapon: brokenWeapon({ name: '' }),
      path: 'weapons.testWand.name',
      message: 'must be a non-empty string',
    },
    {
      name: 'an unknown tag',
      weapon: brokenWeapon({ tag: 'ice' }),
      path: 'weapons.testWand.tag',
      message: 'unknown tag ice',
    },
    {
      name: 'an unknown on-hit status',
      weapon: brokenWeapon({ onHitStatus: 'freeze' }),
      path: 'weapons.testWand.onHitStatus',
      message: 'unknown status freeze',
    },
    {
      name: 'a zero max level',
      weapon: brokenWeapon({ maxLevel: 0 }),
      path: 'weapons.testWand.maxLevel',
      message: 'must be >= 1',
    },
    {
      name: 'a max level above five',
      weapon: brokenWeapon({ maxLevel: 6 }),
      path: 'weapons.testWand.maxLevel',
      message: 'must be <= 5',
    },
    {
      name: 'a fractional max level',
      weapon: brokenWeapon({ maxLevel: 2.5 }),
      path: 'weapons.testWand.maxLevel',
      message: 'must be an integer',
    },
    {
      name: 'a negative damage multiplier',
      weapon: brokenWeapon({ damageMultiplier: -1 }),
      path: 'weapons.testWand.damageMultiplier',
      message: 'must be >= 0',
    },
    {
      name: 'zero projectile speed',
      weapon: brokenWeapon({ projectileSpeed: 0 }),
      path: 'weapons.testWand.projectileSpeed',
      message: 'must be > 0',
    },
    {
      name: 'zero projectile radius',
      weapon: brokenWeapon({ projectileRadius: 0 }),
      path: 'weapons.testWand.projectileRadius',
      message: 'must be > 0',
    },
    {
      name: 'zero projectile lifetime',
      weapon: brokenWeapon({ projectileLifetime: 0 }),
      path: 'weapons.testWand.projectileLifetime',
      message: 'must be > 0',
    },
    {
      name: 'zero aim range',
      weapon: brokenWeapon({ aimRange: 0 }),
      path: 'weapons.testWand.aimRange',
      message: 'must be > 0',
    },
  ];

  for (const testCase of brokenWeapons) {
    it(`rejects ${testCase.name}`, () => {
      const issues = issuesOf(databaseWith({ weapons: { testWand: testCase.weapon } }));

      expect(issues).toContain(`${testCase.path}: ${testCase.message}`);
    });
  }
});

describe('enemy validation', () => {
  it('accepts a well-formed enemy', () => {
    expect(findContentIssues(databaseWith({ enemies: testEnemies }))).toEqual([]);
  });

  const brokenEnemies: ReadonlyArray<{
    readonly name: string;
    readonly enemy: EnemyDefinition;
    readonly path: string;
    readonly message: string;
  }> = [
    {
      name: 'a blank name',
      enemy: brokenEnemy({ name: ' ' }),
      path: 'enemies.testCrawler.name',
      message: 'must be a non-empty string',
    },
    {
      name: 'an unknown role',
      enemy: brokenEnemy({ role: 'ethereal' }),
      path: 'enemies.testCrawler.role',
      message: 'unknown enemy role ethereal',
    },
    {
      name: 'zero hp',
      enemy: brokenEnemy({ hp: 0 }),
      path: 'enemies.testCrawler.hp',
      message: 'must be > 0',
    },
    {
      name: 'a negative speed',
      enemy: brokenEnemy({ speed: -5 }),
      path: 'enemies.testCrawler.speed',
      message: 'must be >= 0',
    },
    {
      name: 'zero radius',
      enemy: brokenEnemy({ radius: 0 }),
      path: 'enemies.testCrawler.radius',
      message: 'must be > 0',
    },
    {
      name: 'negative contact damage',
      enemy: brokenEnemy({ contactDamage: -1 }),
      path: 'enemies.testCrawler.contactDamage',
      message: 'must be >= 0',
    },
    {
      name: 'an unknown palette colour',
      enemy: brokenEnemy({ color: 'neon' }),
      path: 'enemies.testCrawler.color',
      message: 'unknown palette colour neon',
    },
    {
      name: 'a shield reduction above one',
      enemy: brokenEnemy({ shieldReduction: 2 }),
      path: 'enemies.testCrawler.shieldReduction',
      message: 'must be <= 1',
    },
    {
      name: 'an attack without a telegraph',
      enemy: brokenEnemy({
        attack: {
          kind: 'slam',
          range: 100,
          telegraph: 0,
          cooldown: 2,
          radius: 80,
          damage: 10,
        },
      }),
      path: 'enemies.testCrawler.attack.telegraph',
      message: 'must be > 0',
    },
  ];

  for (const testCase of brokenEnemies) {
    it(`rejects ${testCase.name}`, () => {
      const enemies = { ...testEnemies, testCrawler: testCase.enemy };
      const issues = issuesOf(databaseWith({ enemies }));

      expect(issues).toContain(`${testCase.path}: ${testCase.message}`);
    });
  }

  it('rejects a boss role without a phase script', () => {
    const enemies = {
      ...testEnemies,
      testCrawler: brokenEnemy({ role: 'boss', boss: undefined }),
    };

    expect(issuesOf(databaseWith({ enemies }))).toContain(
      'enemies.testCrawler.boss: is required for the boss role',
    );
  });

  it('rejects a phase script on a normal enemy', () => {
    const enemies = {
      ...testEnemies,
      testCrawler: brokenEnemy({ boss: enemyDefinitions.stoneGuardian.boss }),
    };

    expect(issuesOf(databaseWith({ enemies }))).toContain(
      'enemies.testCrawler.boss: is only allowed for the boss role',
    );
  });

  it('rejects a boss action without its attack spec', () => {
    const base = enemyDefinitions.stoneGuardian.boss;

    if (base === undefined) {
      throw new Error('expected the shipped boss script');
    }

    const phase = { ...base.phases[1], actions: ['volley' as const], volley: undefined };
    const enemies = {
      ...testEnemies,
      testCrawler: brokenEnemy({
        role: 'boss',
        boss: { ...base, phases: [base.phases[0], phase, base.phases[2]] },
      }),
    };

    expect(issuesOf(databaseWith({ enemies }))).toContain(
      'enemies.testCrawler.boss.phases[1].volley: is required when the action cycle includes volley',
    );
  });

  it('rejects an unknown enemy in a boss summon', () => {
    const base = enemyDefinitions.stoneGuardian.boss;

    if (base === undefined) {
      throw new Error('expected the shipped boss script');
    }

    const phase = {
      ...base.phases[2],
      summon: {
        ...base.phases[2].summon,
        summons: [{ kind: 'missingMinion', count: 1 }],
      },
    };
    const enemies = {
      ...testEnemies,
      testCrawler: brokenEnemy({
        role: 'boss',
        boss: { ...base, phases: [base.phases[0], base.phases[1], phase] },
      }),
    };

    expect(issuesOf(databaseWith({ enemies }))).toContain(
      'enemies.testCrawler.boss.phases[2].summon.summons[0].kind: unknown enemy "missingMinion"',
    );
  });
});

describe('biome validation', () => {
  it('accepts a well-formed biome', () => {
    expect(findContentIssues(biomeDatabase(testBiome))).toEqual([]);
  });

  it('accepts a boss that exists and has the boss role', () => {
    expect(findContentIssues(biomeDatabase(brokenBiome({ bossId: 'testBoss' })))).toEqual([]);
  });

  it('accepts an elite that exists and has the elite role', () => {
    expect(findContentIssues(biomeDatabase(brokenBiome({ eliteIds: ['testElite'] })))).toEqual([]);
  });

  const brokenBiomes: ReadonlyArray<{
    readonly name: string;
    readonly biome: BiomeDefinition;
    readonly path: string;
    readonly message: string;
  }> = [
    {
      name: 'a blank name',
      biome: brokenBiome({ name: ' ' }),
      path: 'biomes.testBiome.name',
      message: 'must be a non-empty string',
    },
    {
      name: 'a blank theme',
      biome: brokenBiome({ theme: '' }),
      path: 'biomes.testBiome.theme',
      message: 'must be a non-empty string',
    },
    {
      name: 'an empty enemy list',
      biome: brokenBiome({ enemyIds: [] }),
      path: 'biomes.testBiome.enemyIds',
      message: 'must list at least one enemy',
    },
    {
      name: 'an unknown enemy',
      biome: brokenBiome({ enemyIds: ['unknownEnemy'] }),
      path: 'biomes.testBiome.enemyIds[0]',
      message: 'unknown enemy "unknownEnemy"',
    },
    {
      name: 'a duplicate enemy',
      biome: brokenBiome({ enemyIds: ['crawler', 'crawler'] }),
      path: 'biomes.testBiome.enemyIds[1]',
      message: 'duplicate enemy "crawler"',
    },
    {
      name: 'an unknown elite',
      biome: brokenBiome({ eliteIds: ['missingElite'] }),
      path: 'biomes.testBiome.eliteIds[0]',
      message: 'unknown enemy "missingElite"',
    },
    {
      name: 'a duplicate elite',
      biome: brokenBiome({ eliteIds: ['testElite', 'testElite'] }),
      path: 'biomes.testBiome.eliteIds[1]',
      message: 'duplicate elite "testElite"',
    },
    {
      name: 'a normal enemy in the elite list',
      biome: brokenBiome({ eliteIds: ['crawler'] }),
      path: 'biomes.testBiome.eliteIds[0]',
      message: 'enemy "crawler" must have role "elite"',
    },
    {
      name: 'a missing boss',
      biome: brokenBiome({ bossId: 'missingBoss' }),
      path: 'biomes.testBiome.bossId',
      message: 'unknown boss "missingBoss"',
    },
    {
      name: 'a boss without the boss role',
      biome: brokenBiome({ bossId: 'crawler' }),
      path: 'biomes.testBiome.bossId',
      message: 'enemy "crawler" must have role "boss"',
    },
    {
      name: 'a non-string boss id',
      biome: brokenBiome({ bossId: 42 }),
      path: 'biomes.testBiome.bossId',
      message: 'must be null or a non-empty enemy id',
    },
  ];

  for (const testCase of brokenBiomes) {
    it(`rejects ${testCase.name}`, () => {
      const issues = issuesOf(biomeDatabase(testCase.biome));

      expect(issues).toContain(`${testCase.path}: ${testCase.message}`);
    });
  }
});

describe('shipped content links', () => {
  it('keeps every biome enemy, elite and boss resolvable', () => {
    for (const biome of Object.values(biomeDefinitions)) {
      for (const enemyId of biome.enemyIds) {
        expect(enemyDefinitions[enemyId], `${biome.id} references ${enemyId}`).toBeDefined();
      }

      for (const eliteId of biome.eliteIds) {
        expect(enemyDefinitions[eliteId], `${biome.id} references elite ${eliteId}`).toBeDefined();
        expect(enemyDefinitions[eliteId].role).toBe('elite');
      }

      if (biome.bossId !== null) {
        expect(enemyDefinitions[biome.bossId]).toBeDefined();
      }
    }
  });
});
