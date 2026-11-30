import { describe, expect, it } from 'vitest';
import { playerStats } from '../../src/data/player';
import { weaponDefinitions } from '../../src/data/weapons';
import { updateAbility } from '../../src/sim/ability';
import { spawnBoss, updateBoss } from '../../src/sim/boss';
import { damageEnemy, spawnEnemy } from '../../src/sim/enemy';
import {
  countWorldEvents,
  maxWorldEvents,
  pushWorldEvent,
  takeWorldEvents,
} from '../../src/sim/events';
import type { WorldEvent } from '../../src/sim/events';
import { spawnShard } from '../../src/sim/pickup';
import { createPlayer, damagePlayer } from '../../src/sim/player';
import { applyStatus, updateStatuses } from '../../src/sim/status';
import type { StatBlock } from '../../src/sim/stat-block';
import { World } from '../../src/sim/world';

function makeWorld(): World {
  return new World({ seed: 21 });
}

function makePlayer(world: World, stats?: StatBlock) {
  const player = createPlayer(world, stats === undefined ? {} : { stats });

  if (player === null) {
    throw new Error('expected a spawnable player');
  }

  return player;
}

describe('world event queue', () => {
  it('keeps the queue bounded by dropping the oldest events', () => {
    const events: WorldEvent[] = [];

    for (let index = 0; index < maxWorldEvents + 6; index += 1) {
      pushWorldEvent(events, { type: 'hit', x: index, y: 0, amount: 1, showNumber: true });
    }

    expect(events).toHaveLength(maxWorldEvents);
    expect(events[0]?.type === 'hit' ? events[0].x : -1).toBe(6);
  });

  it('drains every queued event and empties the queue', () => {
    const events: WorldEvent[] = [];

    pushWorldEvent(events, { type: 'pickup', x: 1, y: 2, value: 1 });
    pushWorldEvent(events, { type: 'hit', x: 3, y: 4, amount: 2, showNumber: true });

    const taken = takeWorldEvents(events);

    expect(taken).toHaveLength(2);
    expect(events).toHaveLength(0);
  });

  it('counts events of one type', () => {
    const events: WorldEvent[] = [
      { type: 'hit', x: 0, y: 0, amount: 1, showNumber: true },
      { type: 'kill', role: 'normal', x: 0, y: 0, amount: 1, showNumber: true },
      { type: 'hit', x: 1, y: 1, amount: 1, showNumber: true },
    ];

    expect(countWorldEvents(events, 'hit')).toBe(2);
    expect(countWorldEvents(events, 'kill')).toBe(1);
    expect(countWorldEvents(events, 'pickup')).toBe(0);
  });

  it('starts every world with an empty queue', () => {
    const world = makeWorld();

    expect(world.takeEvents()).toEqual([]);
  });
});

describe('combat hooks', () => {
  it('records a shot when the starting weapon fires', () => {
    const world = makeWorld();

    makePlayer(world);
    spawnEnemy(world, 'crawler', 900, 600);

    world.step();

    const shots = world.takeEvents().filter((event) => event.type === 'shot');

    expect(shots).toHaveLength(1);
    expect(shots[0]?.type === 'shot' ? shots[0].weapon : null).toBe('sparkWand');
    expect(weaponDefinitions.sparkWand.kind).toBe('projectile');
  });

  it('records a hit for non-lethal damage and a kill for a lethal one', () => {
    const world = makeWorld();

    makePlayer(world);

    const tough = spawnEnemy(world, 'crawler', 700, 500);

    if (tough === null) {
      throw new Error('expected an enemy');
    }

    damageEnemy(world, tough.entity, 1);

    const afterHit = world.takeEvents();

    expect(countWorldEvents(afterHit, 'hit')).toBe(1);
    expect(countWorldEvents(afterHit, 'kill')).toBe(0);
    expect(afterHit.find((event) => event.type === 'hit')).toMatchObject({
      amount: 1,
      showNumber: true,
    });

    damageEnemy(world, tough.entity, 999);

    const afterKill = world.takeEvents();

    expect(countWorldEvents(afterKill, 'kill')).toBe(1);
    expect(afterKill.find((event) => event.type === 'kill')).toMatchObject({ role: 'normal' });
  });

  it('marks status damage-over-time as not worth a damage number', () => {
    const world = makeWorld();

    makePlayer(world);

    const enemy = spawnEnemy(world, 'crawler', 700, 500);

    if (enemy === null) {
      throw new Error('expected an enemy');
    }

    applyStatus(world, enemy, 'burning', {});

    for (let tick = 0; tick < 40; tick += 1) {
      updateStatuses(world);
    }

    const events = world.takeEvents();
    const dot = events.find((event) => event.type === 'hit');

    expect(dot).toBeDefined();

    if (dot?.type === 'hit') {
      expect(dot.amount).toBeGreaterThan(0);
      expect(dot.showNumber).toBe(false);
    }
  });

  it('reports the role of an elite and a boss kill', () => {
    const world = makeWorld();

    makePlayer(world);

    const elite = spawnEnemy(world, 'ruinWarden', 700, 500);
    const boss = spawnEnemy(world, 'stoneGuardian', 900, 500);

    if (elite === null || boss === null) {
      throw new Error('expected an elite and a boss');
    }

    damageEnemy(world, elite.entity, 9_999);

    expect(world.takeEvents().find((event) => event.type === 'kill')).toMatchObject({
      role: 'elite',
    });

    damageEnemy(world, boss.entity, 9_999);

    expect(world.takeEvents().find((event) => event.type === 'kill')).toMatchObject({
      role: 'boss',
    });
  });

  it('records a pickup when a shard is collected', () => {
    const world = makeWorld();
    const player = makePlayer(world);

    spawnShard(world, player.entity.x, player.entity.y);
    world.step();

    const pickup = world.takeEvents().find((event) => event.type === 'pickup');

    expect(pickup).toBeDefined();
    expect(pickup?.type === 'pickup' ? pickup.value : 0).toBeGreaterThan(0);
  });

  it('records player hurt and player death', () => {
    const hurtWorld = makeWorld();
    const hurtPlayer = makePlayer(hurtWorld);

    damagePlayer(hurtPlayer, 5);

    const hurt = hurtWorld.takeEvents();

    expect(countWorldEvents(hurt, 'playerHurt')).toBe(1);
    expect(countWorldEvents(hurt, 'playerDeath')).toBe(0);

    const deathWorld = makeWorld();
    const deathPlayer = makePlayer(deathWorld);

    damagePlayer(deathPlayer, playerStats.maxHp + 10);

    const death = deathWorld.takeEvents();

    expect(countWorldEvents(death, 'playerDeath')).toBe(1);
    expect(countWorldEvents(death, 'playerHurt')).toBe(0);
  });

  it('records a revive instead of a death when Second Wind is charged', () => {
    const world = makeWorld();
    const player = createPlayer(world, { revives: 1 });

    if (player === null) {
      throw new Error('expected a player');
    }

    damagePlayer(player, playerStats.maxHp + 10);

    const events = world.takeEvents();

    expect(player.alive).toBe(true);
    expect(countWorldEvents(events, 'revive')).toBe(1);
    expect(countWorldEvents(events, 'playerDeath')).toBe(0);
  });

  it('records an ability cast', () => {
    const world = makeWorld();
    const player = makePlayer(world);

    updateAbility(world, true);

    const ability = world.takeEvents().find((event) => event.type === 'ability');

    expect(ability).toMatchObject({ type: 'ability', ability: player.abilityId });
  });

  it('records every boss phase change', () => {
    const world = makeWorld();

    makePlayer(world);

    const boss = spawnBoss(world);

    if (boss === null) {
      throw new Error('expected a boss');
    }

    boss.enemy.entity.hp = boss.enemy.entity.maxHp * 0.6;

    updateBoss(world);

    const phase = world.takeEvents().find((event) => event.type === 'bossPhase');

    expect(phase).toBeDefined();
    expect(phase?.type === 'bossPhase' ? phase.phase : 0).toBeGreaterThan(1);
  });

  it('does not record an event when nothing happens', () => {
    const world = makeWorld();

    makePlayer(world);

    for (let step = 0; step < 5; step += 1) {
      world.step();
    }

    expect(world.takeEvents()).toEqual([]);
  });
});
