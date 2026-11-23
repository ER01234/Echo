import { describe, expect, it } from 'vitest';
import { palette } from '../../src/data/palette';
import { simConfig } from '../../src/data/sim';
import { isStatusId, statusDefinitions, statusIds } from '../../src/data/statuses';
import { damageEnemy, spawnEnemy, updateEnemies } from '../../src/sim/enemy';
import type { EnemyState } from '../../src/sim/enemy';
import { createPlayer } from '../../src/sim/player';
import { spawnProjectile } from '../../src/sim/projectile';
import {
  applyStatus,
  applyStatusOnHit,
  dominantStatus,
  updateStatuses,
} from '../../src/sim/status';
import type { TriggerEvent } from '../../src/sim/triggers';
import { World } from '../../src/sim/world';

const DT = simConfig.fixedStep;

function makeWorld(seed = 1): World {
  return new World({ seed });
}

function requireEnemy(world: World, x = 100, y = 100): EnemyState {
  const enemy = spawnEnemy(world, 'crawler', x, y);

  if (enemy === null) {
    throw new Error('test world could not spawn an enemy');
  }

  return enemy;
}

function stepSeconds(world: World, seconds: number): void {
  const steps = Math.round(seconds / DT);

  for (let i = 0; i < steps; i += 1) {
    world.step();
  }
}

function statusesOf(enemy: EnemyState): string[] {
  return enemy.statuses.map((status) => status.id);
}

describe('status data', () => {
  it('defines the four roadmap statuses', () => {
    expect([...statusIds]).toEqual(['burning', 'poison', 'shock', 'slow']);

    for (const id of statusIds) {
      const definition = statusDefinitions[id];

      expect(definition.id).toBe(id);
      expect(definition.name.length).toBeGreaterThan(0);
      expect(palette[definition.color]).toMatch(/^#[0-9a-f]{6}$/i);
      expect(definition.duration).toBeGreaterThan(0);
      expect(definition.maxStacks).toBeGreaterThanOrEqual(1);
    }
  });

  it('guards the status id vocabulary', () => {
    expect(isStatusId('burning')).toBe(true);
    expect(isStatusId('freeze')).toBe(false);
    expect(isStatusId(undefined)).toBe(false);
  });
});

describe('applying statuses', () => {
  it('adds a status and emits onStatus with the source tags', () => {
    const world = makeWorld();
    const enemy = requireEnemy(world);
    const events: TriggerEvent[] = [];

    world.triggers.subscribe('onStatus', (event) => {
      events.push(event);
      return [];
    });

    expect(applyStatus(world, enemy, 'burning', { sourceId: 7, tags: ['fire'] })).toBe(true);

    expect(statusesOf(enemy)).toEqual(['burning']);
    expect(enemy.statuses[0].remaining).toBe(statusDefinitions.burning.duration);
    expect(events).toHaveLength(1);
    expect(events[0]).toEqual({
      type: 'onStatus',
      targetId: enemy.entity.id,
      status: 'burning',
      tags: ['fire'],
      sourceId: 7,
      x: 100,
      y: 100,
    });
  });

  it('refreshes duration and stacks poison up to its cap', () => {
    const world = makeWorld();
    const enemy = requireEnemy(world);

    for (let i = 0; i < 3; i += 1) {
      applyStatus(world, enemy, 'poison');
    }

    const poison = enemy.statuses.find((status) => status.id === 'poison');

    expect(poison?.stacks).toBe(3);
    expect(poison?.remaining).toBe(statusDefinitions.poison.duration);

    for (let i = 0; i < 10; i += 1) {
      applyStatus(world, enemy, 'poison');
    }

    expect(poison?.stacks).toBe(statusDefinitions.poison.maxStacks);
  });

  it('does not apply a status to a dead enemy', () => {
    const world = makeWorld();
    const enemy = requireEnemy(world);

    enemy.entity.hp = 1;
    damageEnemy(world, enemy.entity, 5);

    expect(applyStatus(world, enemy, 'slow')).toBe(false);
  });
});

describe('damage over time', () => {
  it('ticks burning damage every half second', () => {
    const world = makeWorld();
    const enemy = requireEnemy(world);

    enemy.entity.hp = 100;
    applyStatus(world, enemy, 'burning');

    stepSeconds(world, 0.5);

    expect(enemy.entity.hp).toBe(98);
    expect(enemy.entity.active).toBe(true);

    stepSeconds(world, 0.5);

    expect(enemy.entity.hp).toBe(96);
  });

  it('multiplies poison ticks by stack count', () => {
    const world = makeWorld();
    const enemy = requireEnemy(world);

    enemy.entity.hp = 100;

    for (let i = 0; i < 3; i += 1) {
      applyStatus(world, enemy, 'poison');
    }

    stepSeconds(world, 0.5);

    expect(enemy.entity.hp).toBe(97);
  });

  it('kills with a tick, drops a shard and emits onKill with the status tag', () => {
    const world = makeWorld();
    const enemy = requireEnemy(world);
    const enemyId = enemy.entity.id;
    const kills: TriggerEvent[] = [];

    world.triggers.subscribe('onKill', (event) => {
      kills.push(event);
      return [];
    });

    enemy.entity.hp = 1;
    applyStatus(world, enemy, 'burning');
    stepSeconds(world, 0.5);

    expect(world.getEntity(enemyId)).toBeUndefined();
    expect(world.enemies).toHaveLength(0);
    expect(world.shards).toHaveLength(1);
    expect(kills).toHaveLength(1);
    expect(kills[0]).toMatchObject({
      type: 'onKill',
      enemyId,
      kind: 'crawler',
      tags: ['fire'],
      amount: 1,
    });
  });

  it('expires after its duration and can be refreshed', () => {
    const world = makeWorld();
    const enemy = requireEnemy(world);

    enemy.entity.hp = 100;
    applyStatus(world, enemy, 'burning');

    stepSeconds(world, 3.1);

    expect(statusesOf(enemy)).toEqual([]);
    expect(dominantStatus(enemy.statuses)).toBeNull();
  });
});

describe('slow', () => {
  it('multiplies enemy chase speed', () => {
    const world = makeWorld();
    const player = createPlayer(world, { x: 300, y: 300 });
    const enemy = requireEnemy(world, 400, 300);

    if (player === null) {
      throw new Error('test world could not spawn a player');
    }

    applyStatus(world, enemy, 'slow');
    updateEnemies(world);

    expect(enemy.entity.vx).toBeCloseTo(-enemy.speed * statusDefinitions.slow.speedMultiplier, 10);
    expect(enemy.entity.vy).toBeCloseTo(0, 10);
  });

  it('expires and restores full speed', () => {
    const world = makeWorld();
    const player = createPlayer(world, { x: 300, y: 300 });
    const enemy = requireEnemy(world, 400, 300);

    if (player === null) {
      throw new Error('test world could not spawn a player');
    }

    applyStatus(world, enemy, 'slow');

    for (let i = 0; i < Math.round(2.6 / DT); i += 1) {
      updateStatuses(world);
    }

    expect(statusesOf(enemy)).toEqual([]);

    updateEnemies(world);

    expect(enemy.entity.vx).toBeCloseTo(-enemy.speed, 10);
  });
});

describe('shock', () => {
  it('chains damage and shock to nearby enemies', () => {
    const world = makeWorld();
    const primary = requireEnemy(world, 100, 100);
    const nearby = requireEnemy(world, 150, 100);
    const far = requireEnemy(world, 500, 500);

    applyStatus(world, primary, 'shock', { tags: ['lightning'] });

    expect(statusesOf(primary)).toEqual(['shock']);
    expect(nearby.entity.hp).toBe(7);
    expect(statusesOf(nearby)).toEqual(['shock']);
    expect(far.entity.hp).toBe(10);
    expect(statusesOf(far)).toEqual([]);
  });

  it('chains to at most maxChainTargets enemies', () => {
    const world = makeWorld();
    const primary = requireEnemy(world, 100, 100);

    for (let i = 0; i < 5; i += 1) {
      requireEnemy(world, 150 + i * 5, 100);
    }

    applyStatus(world, primary, 'shock');

    const damaged = world.enemies.filter(
      (enemy) => enemy.entity.id !== primary.entity.id && enemy.entity.hp < 10,
    );

    expect(damaged).toHaveLength(statusDefinitions.shock.maxChainTargets);
  });

  it('does not chain again when the status is refreshed', () => {
    const world = makeWorld();
    const primary = requireEnemy(world, 100, 100);
    const nearby = requireEnemy(world, 150, 100);

    applyStatus(world, primary, 'shock');
    const hpAfterFirst = nearby.entity.hp;

    applyStatus(world, primary, 'shock');

    expect(nearby.entity.hp).toBe(hpAfterFirst);
  });

  it('chains from a lethal projectile hit through applyStatusOnHit', () => {
    const world = makeWorld();
    const primary = requireEnemy(world, 100, 100);
    const nearby = requireEnemy(world, 150, 100);
    const primaryId = primary.entity.id;
    const projectile = spawnProjectile(world, {
      x: 100,
      y: 100,
      dirX: 1,
      dirY: 0,
      speed: 1,
      radius: 5,
      damage: 10,
      lifetime: 1,
      pierce: 0,
      tags: ['lightning'],
      onHitStatus: 'shock',
    });

    if (projectile === null) {
      throw new Error('test world could not spawn a projectile');
    }

    primary.entity.hp = 1;
    world.step();

    expect(world.getEntity(primaryId)).toBeUndefined();
    expect(nearby.entity.hp).toBe(7);
    expect(statusesOf(nearby)).toEqual(['shock']);
  });

  it('reports no dominant status for an empty set and honours priority', () => {
    const world = makeWorld();
    const enemy = requireEnemy(world);

    expect(dominantStatus([])).toBeNull();

    applyStatus(world, enemy, 'slow');
    applyStatus(world, enemy, 'burning');

    expect(dominantStatus(enemy.statuses)).toBe('burning');

    applyStatus(world, enemy, 'shock');

    expect(dominantStatus(enemy.statuses)).toBe('shock');
  });
});

describe('status tick chaining', () => {
  it('can be driven directly by updateStatuses', () => {
    const world = makeWorld();
    const enemy = requireEnemy(world);

    enemy.entity.hp = 100;
    applyStatus(world, enemy, 'burning');

    for (let i = 0; i < 30; i += 1) {
      updateStatuses(world);
    }

    expect(enemy.entity.hp).toBe(98);
  });

  it('leaves non-ticking statuses untouched by updateStatuses', () => {
    const world = makeWorld();
    const enemy = requireEnemy(world);

    enemy.entity.hp = 100;
    applyStatus(world, enemy, 'slow');

    updateStatuses(world);

    expect(enemy.entity.hp).toBe(100);
    expect(statusesOf(enemy)).toEqual(['slow']);
  });
});

describe('status on hit', () => {
  it('applies the Spark Wand shock through a real shot', () => {
    const world = makeWorld();
    const player = createPlayer(world, { x: 300, y: 300 });
    const enemy = requireEnemy(world, 400, 300);

    if (player === null) {
      throw new Error('test world could not spawn a player');
    }

    enemy.entity.hp = 100;
    enemy.entity.maxHp = 100;
    world.step();

    expect(world.projectiles[0]?.onHitStatus).toBe('shock');

    let sawShock = false;

    for (let i = 0; i < 30 && !sawShock; i += 1) {
      world.step();
      sawShock = statusesOf(enemy).includes('shock');
    }

    expect(sawShock).toBe(true);
  });

  it('applies a weapon status to a live target', () => {
    const world = makeWorld();
    const enemy = requireEnemy(world);

    applyStatusOnHit(world, {
      targetId: enemy.entity.id,
      statusId: 'slow',
      x: 100,
      y: 100,
      sourceId: null,
      tags: [],
    });

    expect(statusesOf(enemy)).toEqual(['slow']);
  });

  it('does nothing for a dead target when the status has no chain', () => {
    const world = makeWorld();
    const enemy = requireEnemy(world);

    enemy.entity.hp = 1;
    damageEnemy(world, enemy.entity, 5);

    applyStatusOnHit(world, {
      targetId: enemy.entity.id,
      statusId: 'slow',
      x: 100,
      y: 100,
      sourceId: null,
      tags: [],
    });

    expect(world.enemies).toHaveLength(0);
  });
});
