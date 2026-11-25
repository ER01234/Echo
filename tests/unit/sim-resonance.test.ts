import { describe, expect, it } from 'vitest';
import { playerStats } from '../../src/data/player';
import { resonanceDefinitions, resonanceUi } from '../../src/data/resonance';
import { statusDefinitions } from '../../src/data/statuses';
import { combatTags } from '../../src/data/tags';
import type { ContentTag } from '../../src/data/tags';
import { weaponDefinitions } from '../../src/data/weapons';
import type { WeaponId } from '../../src/data/weapons';
import { damageEnemy, spawnEnemy } from '../../src/sim/enemy';
import { createPlayer } from '../../src/sim/player';
import type { PlayerState } from '../../src/sim/player';
import {
  activateResonance,
  resonanceBurningDamageMultiplier,
  resonanceContactDamageMultiplier,
  resonancePoisonExtraStacks,
  resonanceShockExtraTargets,
  resonanceSummonFireIntervalMultiplier,
} from '../../src/sim/resonance';
import type { ResonanceState } from '../../src/sim/resonance';
import { applyStatus } from '../../src/sim/status';
import { emptyTagCounts } from '../../src/sim/tags';
import type { TagCounts } from '../../src/sim/tags';
import { World } from '../../src/sim/world';

function tags(partial: Partial<Record<ContentTag, number>> = {}): TagCounts {
  const result = emptyTagCounts();

  for (const tag of combatTags) {
    const value = partial[tag];

    if (value !== undefined) {
      result[tag] = value;
    }
  }

  return result;
}

function resonanceFor(tag: ContentTag): ResonanceState | null {
  return activateResonance(tags({ [tag]: 2 }), tags({ [tag]: 1 }));
}

function makeWorld(seed = 5): World {
  return new World({ seed });
}

function makePlayer(world: World, weapons: readonly WeaponId[] = []): PlayerState {
  const player = createPlayer(world, { weapons });

  if (player === null) {
    throw new Error('expected a spawnable player');
  }

  return player;
}

function spawnEnemyAt(world: World, x: number, y: number, hp = 1_000) {
  const enemy = spawnEnemy(world, 'crawler', x, y);

  if (enemy === null) {
    throw new Error('expected a spawnable enemy');
  }

  enemy.entity.hp = hp;
  enemy.entity.maxHp = hp;

  return enemy;
}

describe('resonance data', () => {
  it('defines one named bonus for every combat tag', () => {
    for (const tag of combatTags) {
      const definition = resonanceDefinitions[tag];

      expect(definition.tag).toBe(tag);
      expect(definition.name.length).toBeGreaterThan(0);
      expect(definition.description.length).toBeGreaterThan(0);
    }

    expect(Object.keys(resonanceDefinitions).sort()).toEqual([...combatTags].sort());
    expect(resonanceUi.label.length).toBeGreaterThan(0);
  });
});

describe('activateResonance', () => {
  it.each(combatTags)('activates the %s bonus when both dominant tags match', (tag) => {
    const state = activateResonance(tags({ [tag]: 2 }), tags({ [tag]: 1 }));

    expect(state?.tag).toBe(tag);
    expect(state?.definition).toBe(resonanceDefinitions[tag]);
  });

  it('does nothing when the dominant tags differ', () => {
    expect(activateResonance(tags({ fire: 3 }), tags({ poison: 1 }))).toBeNull();
  });

  it('does nothing without a tagged build on either side', () => {
    expect(activateResonance(tags(), tags({ fire: 2 }))).toBeNull();
    expect(activateResonance(tags({ fire: 2 }), tags())).toBeNull();
    expect(activateResonance(tags(), tags())).toBeNull();
  });

  it('resolves ties through the fixed tag order', () => {
    const state = activateResonance(tags({ fire: 1, poison: 1 }), tags({ poison: 1, fire: 1 }));

    expect(state?.tag).toBe('fire');
  });
});

describe('bonus values', () => {
  it('returns neutral values without resonance', () => {
    expect(resonanceBurningDamageMultiplier(null)).toBe(1);
    expect(resonancePoisonExtraStacks(null)).toBe(0);
    expect(resonanceShockExtraTargets(null)).toBe(0);
    expect(resonanceSummonFireIntervalMultiplier(null)).toBe(1);
    expect(resonanceContactDamageMultiplier(null)).toBe(1);
  });

  it('only exposes the bonus of the active tag', () => {
    const fire = resonanceFor('fire');

    expect(resonanceBurningDamageMultiplier(fire)).toBeCloseTo(1.3, 10);
    expect(resonancePoisonExtraStacks(fire)).toBe(0);
    expect(resonanceShockExtraTargets(fire)).toBe(0);
    expect(resonanceContactDamageMultiplier(fire)).toBe(1);

    const guard = resonanceFor('guard');

    expect(resonanceContactDamageMultiplier(guard)).toBeCloseTo(0.7, 10);
    expect(resonanceBurningDamageMultiplier(guard)).toBe(1);
  });
});

describe('fire resonance in combat', () => {
  function damageAgainst(tag: ContentTag | null, burning: boolean): number {
    const world = makeWorld();
    makePlayer(world);
    const enemy = spawnEnemyAt(world, 500, 500);

    if (burning) {
      applyStatus(world, enemy, 'burning');
    }

    world.resonance = tag === null ? null : resonanceFor(tag);

    const before = enemy.entity.hp;
    damageEnemy(world, enemy.entity, 100);

    return before - enemy.entity.hp;
  }

  it('adds 30% damage against burning enemies', () => {
    expect(damageAgainst(null, false)).toBeCloseTo(100, 10);
    expect(damageAgainst('fire', false)).toBeCloseTo(100, 10);
    expect(damageAgainst('fire', true)).toBeCloseTo(130, 10);
  });

  it('leaves burning enemies alone under another resonance', () => {
    expect(damageAgainst('poison', true)).toBeCloseTo(100, 10);
  });
});

describe('poison resonance in combat', () => {
  function poisonStacks(tag: ContentTag | null, applications: number): number {
    const world = makeWorld();
    makePlayer(world);
    const enemy = spawnEnemyAt(world, 500, 500);
    world.resonance = tag === null ? null : resonanceFor(tag);

    for (let index = 0; index < applications; index += 1) {
      applyStatus(world, enemy, 'poison');
    }

    return enemy.statuses.find((status) => status.id === 'poison')?.stacks ?? 0;
  }

  it('adds one extra stack per application', () => {
    expect(poisonStacks(null, 1)).toBe(1);
    expect(poisonStacks('poison', 1)).toBe(2);
    expect(poisonStacks('poison', 2)).toBe(4);
  });

  it('still respects the stack cap', () => {
    expect(poisonStacks('poison', 20)).toBe(statusDefinitions.poison.maxStacks);
  });
});

describe('lightning resonance in combat', () => {
  function shockedCount(tag: ContentTag | null): number {
    const world = makeWorld();
    makePlayer(world);
    const center = spawnEnemyAt(world, 500, 500);

    for (const [x, y] of [
      [600, 500],
      [500, 600],
      [400, 500],
      [500, 400],
    ]) {
      spawnEnemyAt(world, x, y);
    }

    world.resonance = tag === null ? null : resonanceFor(tag);
    applyStatus(world, center, 'shock');

    return world.enemies.filter((enemy) => enemy.statuses.some((status) => status.id === 'shock'))
      .length;
  }

  it('chains Shock to one extra target', () => {
    expect(shockedCount(null)).toBe(1 + statusDefinitions.shock.maxChainTargets);
    expect(shockedCount('lightning')).toBe(1 + statusDefinitions.shock.maxChainTargets + 1);
  });

  it('does not extend the chain under another resonance', () => {
    expect(shockedCount('fire')).toBe(1 + statusDefinitions.shock.maxChainTargets);
  });
});

describe('summon resonance in combat', () => {
  function summonCooldown(tag: ContentTag | null): number {
    const world = makeWorld();
    const player = makePlayer(world, ['spiritSummon']);
    spawnEnemyAt(world, player.entity.x + 200, player.entity.y);
    world.resonance = tag === null ? null : resonanceFor(tag);

    world.step();

    return world.summons[0]?.cooldown ?? Number.NaN;
  }

  it('makes spirits fire 25% faster', () => {
    const base =
      weaponDefinitions.spiritSummon.summon.fireInterval / Math.max(0.01, playerStats.attackSpeed);

    expect(summonCooldown(null)).toBeCloseTo(base, 10);
    expect(summonCooldown('summon')).toBeCloseTo(base * 0.8, 10);
  });
});

describe('guard resonance in combat', () => {
  function contactDamage(tag: ContentTag | null): number {
    const world = makeWorld();
    const player = makePlayer(world);
    spawnEnemyAt(world, player.entity.x, player.entity.y);
    world.resonance = tag === null ? null : resonanceFor(tag);

    const before = player.entity.hp;
    world.step();

    return before - player.entity.hp;
  }

  it('reduces contact damage by 30%', () => {
    const base = contactDamage(null);

    expect(base).toBeGreaterThan(0);
    expect(contactDamage('guard')).toBeCloseTo(base * 0.7, 10);
    expect(contactDamage('fire')).toBeCloseTo(base, 10);
  });
});
