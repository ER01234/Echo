import { describe, expect, it } from 'vitest';
import type { ContentTag } from '../../src/data/tags';
import { damageEnemy, spawnEnemy } from '../../src/sim/enemy';
import type { EnemyState } from '../../src/sim/enemy';
import { createPlayer } from '../../src/sim/player';
import { spawnProjectile } from '../../src/sim/projectile';
import { triggerEventTypes } from '../../src/sim/triggers';
import type { HitEvent, StatusEvent, TriggerEvent } from '../../src/sim/triggers';
import { World } from '../../src/sim/world';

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

function hitEvent(tags: readonly ContentTag[] = [], targetId = 1): HitEvent {
  return {
    type: 'onHit',
    sourceId: 99,
    targetId,
    amount: 4,
    tags,
    x: 0,
    y: 0,
  };
}

function statusEvent(targetId: number, tags: readonly ContentTag[] = []): StatusEvent {
  return {
    type: 'onStatus',
    targetId,
    status: 'burning',
    tags,
    sourceId: null,
    x: 0,
    y: 0,
  };
}

describe('trigger vocabulary', () => {
  it('exposes the four events from the roadmap', () => {
    expect([...triggerEventTypes]).toEqual(['onHit', 'onKill', 'onStatus', 'onDash']);
  });
});

describe('TriggerSystem subscriptions', () => {
  it('calls a matching handler with the event', () => {
    const world = makeWorld();
    const seen: TriggerEvent[] = [];
    const unsubscribe = world.triggers.subscribe('onHit', (event) => {
      seen.push(event);
      return [];
    });

    world.emit(hitEvent(['lightning']));

    expect(seen).toHaveLength(1);
    expect(seen[0]).toEqual(hitEvent(['lightning']));
    expect(world.triggers.size).toBe(1);

    unsubscribe();
    world.emit(hitEvent(['lightning']));

    expect(seen).toHaveLength(1);
    expect(world.triggers.size).toBe(0);
  });

  it('runs handlers in subscription order', () => {
    const world = makeWorld();
    const order: string[] = [];

    world.triggers.subscribe('onHit', () => {
      order.push('first');
      return [];
    });
    world.triggers.subscribe('onHit', () => {
      order.push('second');
      return [];
    });

    world.emit(hitEvent());

    expect(order).toEqual(['first', 'second']);
  });

  it('filters subscriptions by event tag', () => {
    const world = makeWorld();
    const seen: TriggerEvent[] = [];

    world.triggers.subscribe(
      'onHit',
      (event) => {
        seen.push(event);
        return [];
      },
      { tag: 'fire' },
    );

    world.emit(hitEvent(['lightning']));
    world.emit(hitEvent(['fire']));

    expect(seen).toHaveLength(1);
    expect(seen[0].tags).toEqual(['fire']);
  });

  it('ignores other event types and can be cleared', () => {
    const world = makeWorld();
    let hits = 0;

    world.triggers.subscribe('onHit', () => {
      hits += 1;
      return [];
    });
    world.triggers.subscribe('onKill', () => {
      hits += 100;
      return [];
    });

    world.emit(statusEvent(1));
    expect(hits).toBe(0);

    world.triggers.clear();
    world.emit(hitEvent());

    expect(hits).toBe(0);
    expect(world.triggers.size).toBe(0);
  });
});

describe('trigger actions', () => {
  it('applies damage actions to an enemy', () => {
    const world = makeWorld();
    const enemy = requireEnemy(world);

    world.triggers.subscribe('onStatus', (event) => {
      if (event.type !== 'onStatus') {
        return [];
      }

      return [{ kind: 'damage', targetId: event.targetId, amount: 4 }];
    });
    world.emit(statusEvent(enemy.entity.id, ['fire']));

    expect(enemy.entity.hp).toBe(6);
  });

  it('applies heal actions to the player', () => {
    const world = makeWorld();
    const player = createPlayer(world);

    if (player === null) {
      throw new Error('test world could not spawn a player');
    }

    player.entity.hp = 50;
    world.triggers.subscribe('onDash', () => [
      { kind: 'heal', targetId: player.entity.id, amount: 20 },
    ]);

    world.step({ moveX: 1, moveY: 0, dash: true });

    expect(player.entity.hp).toBe(70);
  });

  it('chains a damage action from an on-kill trigger', () => {
    const world = makeWorld();
    const first = requireEnemy(world, 100, 100);
    const second = requireEnemy(world, 300, 300);
    const firstId = first.entity.id;
    const secondId = second.entity.id;

    first.entity.hp = 1;
    world.triggers.subscribe('onKill', (event) => {
      if (event.type !== 'onKill' || event.enemyId !== firstId) {
        return [];
      }

      return [{ kind: 'damage', targetId: secondId, amount: 3 }];
    });

    damageEnemy(world, first.entity, 5);

    // The killed body is recycled by the dropped shard, so check by id.
    expect(world.getEntity(firstId)).toBeUndefined();
    expect(world.getEntity(secondId)?.hp).toBe(7);
  });

  it('rejects negative action amounts', () => {
    const world = makeWorld();

    world.triggers.subscribe('onStatus', () => [{ kind: 'damage', targetId: 1, amount: -1 }]);

    expect(() => world.emit(statusEvent(1))).toThrow(/non-negative/);
  });
});

describe('combat events', () => {
  it('emits onHit from a projectile hit with the weapon tag', () => {
    const world = makeWorld();
    const enemy = requireEnemy(world);
    const enemyId = enemy.entity.id;
    const projectile = spawnProjectile(world, {
      x: 100,
      y: 100,
      dirX: 1,
      dirY: 0,
      speed: 1,
      radius: 5,
      damage: 4,
      lifetime: 1,
      pierce: 0,
      tags: ['lightning'],
    });

    if (projectile === null) {
      throw new Error('test world could not spawn a projectile');
    }

    const sourceId = projectile.entity.id;
    const seen: HitEvent[] = [];

    world.triggers.subscribe('onHit', (event) => {
      if (event.type === 'onHit') {
        seen.push(event);
      }

      return [];
    });

    world.step();

    expect(seen).toHaveLength(1);
    expect(seen[0]).toEqual({
      type: 'onHit',
      sourceId,
      targetId: enemyId,
      amount: 4,
      tags: ['lightning'],
      x: 100,
      y: 100,
    });
    expect(enemy.entity.hp).toBe(6);
  });

  it('emits onKill with a snapshot after the enemy is despawned', () => {
    const world = makeWorld();
    const enemy = requireEnemy(world);
    const enemyId = enemy.entity.id;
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
    });

    if (projectile === null) {
      throw new Error('test world could not spawn a projectile');
    }

    const sourceId = projectile.entity.id;
    const kills: TriggerEvent[] = [];

    world.triggers.subscribe('onKill', (event) => {
      kills.push(event);
      return [];
    });

    enemy.entity.hp = 1;
    world.step();

    expect(kills).toHaveLength(1);
    expect(kills[0]).toEqual({
      type: 'onKill',
      enemyId,
      kind: 'crawler',
      amount: 1,
      tags: ['lightning'],
      sourceId,
      statuses: [],
      x: 100,
      y: 100,
    });
    expect(world.getEntity(enemyId)).toBeUndefined();
    expect(world.enemies).toHaveLength(0);
    expect(world.shards).toHaveLength(1);
  });

  it('emits onDash when a dash starts', () => {
    const world = makeWorld();
    const player = createPlayer(world);

    if (player === null) {
      throw new Error('test world could not spawn a player');
    }

    const seen: TriggerEvent[] = [];

    world.triggers.subscribe('onDash', (event) => {
      seen.push(event);
      return [];
    });

    world.step({ moveX: 1, moveY: 0, dash: true });

    expect(seen).toHaveLength(1);
    expect(seen[0]).toEqual({
      type: 'onDash',
      playerId: player.entity.id,
      dirX: 1,
      dirY: 0,
      tags: [],
    });
    expect(player.dashTimeLeft).toBeGreaterThan(0);
  });

  it('accepts a manually emitted onStatus until statuses land in 2.4', () => {
    const world = makeWorld();
    const enemy = requireEnemy(world);
    const seen: StatusEvent[] = [];

    world.triggers.subscribe('onStatus', (event) => {
      if (event.type === 'onStatus') {
        seen.push(event);
      }

      return [];
    });

    const event = statusEvent(enemy.entity.id, ['fire']);
    world.emit(event);

    expect(seen).toEqual([event]);
  });
});
