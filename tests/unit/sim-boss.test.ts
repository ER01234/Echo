import { describe, expect, it } from 'vitest';
import { enemyDefinitions } from '../../src/data/enemies';
import type { EchoSnapshot } from '../../src/data/echo';
import type { WeaponId } from '../../src/data/weapons';
import { roomConfig } from '../../src/data/room';
import { simConfig } from '../../src/data/sim';
import { updateBoss } from '../../src/sim/boss';
import { spawnEcho } from '../../src/sim/echo';
import { damageEnemy } from '../../src/sim/enemy';
import { createPlayer, damagePlayer } from '../../src/sim/player';
import { createRoom } from '../../src/sim/room';
import { runStructure } from '../../src/sim/run';
import { emptyTagCounts } from '../../src/sim/tags';
import { World } from '../../src/sim/world';

const DT = simConfig.fixedStep;

function makeWorld(): World {
  return new World({ seed: 42 });
}

function makePlayer(world: World) {
  const player = createPlayer(world, { weapons: [] });

  if (player === null) {
    throw new Error('expected a player');
  }

  return player;
}

function advanceUntil(world: World, predicate: () => boolean, maxSteps = 900): void {
  for (let i = 0; i < maxSteps; i += 1) {
    if (predicate()) {
      return;
    }

    world.step();
  }

  throw new Error(`condition was not met within ${maxSteps} steps`);
}

function stepSeconds(world: World, seconds: number): void {
  const steps = Math.round(seconds / DT);

  for (let i = 0; i < steps; i += 1) {
    world.step();
  }
}

function bossRoom() {
  const world = makeWorld();
  const player = makePlayer(world);
  const room = createRoom(world, roomConfig.bossRoomIndex);
  const boss = world.boss;

  if (boss === null) {
    throw new Error('expected a boss');
  }

  player.invulnerableFor = 9999;

  return { world, player, room, boss };
}

function mireBossRoom() {
  const world = makeWorld();
  const player = makePlayer(world);
  const room = createRoom(world, roomConfig.bossRoomIndex, 'mires');
  const boss = world.boss;

  if (boss === null) {
    throw new Error('expected a boss');
  }

  player.invulnerableFor = 9999;

  return { world, player, room, boss };
}

describe('Stone Guardian data', () => {
  it('has a boss role, a phase script and three phases', () => {
    const guardian = enemyDefinitions.stoneGuardian;

    expect(guardian.role).toBe('boss');
    expect(guardian.boss?.title).toBe('КАМЕННЫЙ СТРАЖ');
    expect(guardian.boss?.phases).toHaveLength(3);
    expect(guardian.boss?.phases.map((phase) => phase.threshold)).toEqual([1, 0.66, 0.33]);
    expect(guardian.boss?.phases[0].actions).toEqual(['slam']);
    expect(guardian.boss?.phases[1].actions).toContain('volley');
    expect(guardian.boss?.phases[2].actions).toContain('summon');
  });
});

describe('boss room', () => {
  it('spawns the boss and has no wave timer', () => {
    const world = makeWorld();
    makePlayer(world);

    const room = createRoom(world, roomConfig.bossRoomIndex);

    expect(room.kind).toBe('boss');
    expect(room.bossId).toBe('stoneGuardian');
    expect(room.plan.spawns).toHaveLength(0);
    expect(world.roomTimeLeft).toBe(0);
    expect(world.boss).not.toBeNull();
    expect(world.enemies).toHaveLength(1);
    expect(world.enemies[0]?.kind).toBe('stoneGuardian');
  });

  it('wins when the boss dies', () => {
    const { world, room, boss } = bossRoom();

    damageEnemy(world, boss.enemy.entity, 1000);
    world.step();

    expect(world.boss).toBeNull();
    expect(room.status).toBe('won');
  });

  it('loses when the player dies first', () => {
    const { world, player, room } = bossRoom();

    player.invulnerableFor = 0;
    damagePlayer(player, 1000);
    world.step();

    expect(room.status).toBe('lost');
  });
});

describe('boss phases', () => {
  it('moves through all three phases at the HP thresholds', () => {
    const { world, boss } = bossRoom();

    expect(boss.phase).toBe(1);

    boss.enemy.entity.hp = 300;
    world.step();
    expect(boss.phase).toBe(2);

    boss.enemy.entity.hp = 150;
    world.step();
    expect(boss.phase).toBe(3);
  });

  it('cancels a wind-up when the phase changes', () => {
    const { world, player, boss } = bossRoom();

    player.entity.x = boss.enemy.entity.x;
    player.entity.y = boss.enemy.entity.y + 160;
    boss.actionCooldownFor = 0;
    world.step();

    expect(boss.windupFor).toBeGreaterThan(0);

    boss.enemy.entity.hp = 300;
    world.step();

    expect(boss.phase).toBe(2);
    expect(boss.action).toBeNull();
    expect(boss.windupFor).toBe(0);
  });
});

describe('boss attacks', () => {
  it('slams the ground after its telegraph', () => {
    const { world, player, boss } = bossRoom();

    player.invulnerableFor = 0;
    player.entity.x = boss.enemy.entity.x;
    player.entity.y = boss.enemy.entity.y + 160;
    boss.actionCooldownFor = 0;

    world.step();

    expect(boss.action).toBe('slam');
    expect(boss.windupTotal).toBe(enemyDefinitions.stoneGuardian.boss?.phases[0].slam.telegraph);

    advanceUntil(world, () => player.entity.hp < 100);

    expect(player.entity.hp).toBe(82);
    expect(world.effects.some((effect) => effect.color === 'danger')).toBe(true);
  });

  it('fires a full ring of projectiles in phase two', () => {
    const { world, boss } = bossRoom();

    boss.enemy.entity.hp = 300;
    world.step();
    boss.actionCooldownFor = 0;
    boss.actionIndex = 0;
    world.step();

    expect(boss.phase).toBe(2);
    expect(boss.action).toBe('volley');

    advanceUntil(world, () => world.enemyProjectiles.length >= 10);

    expect(world.enemyProjectiles).toHaveLength(10);
    expect(world.enemyProjectiles.every((projectile) => projectile.damage === 8)).toBe(true);
  });

  it('summons crawlers and an archer in phase three', () => {
    const { world, boss } = bossRoom();

    boss.enemy.entity.hp = 100;
    world.step();
    boss.actionCooldownFor = 0;
    boss.actionIndex = 0;
    world.step();

    expect(boss.phase).toBe(3);
    expect(boss.action).toBe('summon');

    advanceUntil(world, () => world.enemies.some((enemy) => enemy.kind === 'archer'));

    expect(world.enemies.filter((enemy) => enemy.kind === 'crawler')).toHaveLength(2);
    expect(world.enemies.filter((enemy) => enemy.kind === 'archer')).toHaveLength(1);
    expect(world.enemies.length).toBe(4);
  });
});

describe('Mother of Mires', () => {
  it('has a three-phase script with venom, eggs and a toxic slam', () => {
    const mother = enemyDefinitions.mireMother;

    expect(mother.role).toBe('boss');
    expect(mother.boss?.title).toBe('МАТЬ ТОПЕЙ');
    expect(mother.boss?.phases.map((phase) => phase.threshold)).toEqual([1, 0.66, 0.33]);
    expect(mother.boss?.phases[0].actions).toEqual(['slam']);
    expect(mother.boss?.phases[1].actions).toContain('volley');
    expect(mother.boss?.phases[2].actions).toContain('summon');
    expect(mother.boss?.phases[0].slam.hazard?.color).toBe('poison');
    expect(mother.boss?.phases[0].slam.color).toBe('poison');
  });

  it('spawns in the mire boss room and wins by dying', () => {
    const { world, room, boss } = mireBossRoom();

    expect(room.biomeId).toBe('mires');
    expect(room.bossId).toBe('mireMother');
    expect(boss.enemy.kind).toBe('mireMother');

    damageEnemy(world, boss.enemy.entity, 10_000);
    world.step();

    expect(room.status).toBe('won');
  });

  it('leaves a poison pool after the slam', () => {
    const { world, player, boss } = mireBossRoom();

    player.entity.x = boss.enemy.entity.x;
    player.entity.y = boss.enemy.entity.y + 160;
    boss.actionCooldownFor = 0;
    world.step();

    expect(boss.action).toBe('slam');

    advanceUntil(world, () => world.hazards.length > 0);

    const hazard = world.hazards[0];

    expect(hazard?.color).toBe('poison');
    expect(hazard?.radius).toBe(enemyDefinitions.mireMother.boss?.phases[0].slam.hazard?.radius);
    expect(world.effects.some((effect) => effect.color === 'poison')).toBe(true);
  });

  it('fires a poison ring in phase two', () => {
    const { world, boss } = mireBossRoom();

    boss.enemy.entity.hp = 300;
    world.step();
    boss.actionCooldownFor = 0;
    boss.actionIndex = 0;
    world.step();

    expect(boss.phase).toBe(2);
    expect(boss.action).toBe('volley');

    advanceUntil(world, () => world.enemyProjectiles.length >= 10);

    expect(world.enemyProjectiles).toHaveLength(10);
    expect(world.enemyProjectiles.every((projectile) => projectile.color === 'poison')).toBe(true);
  });

  it('summons eggs that hatch into gnats in phase three', () => {
    const { world, boss } = mireBossRoom();

    boss.enemy.entity.hp = 100;
    world.step();
    boss.actionCooldownFor = 0;
    boss.actionIndex = 0;
    world.step();

    expect(boss.phase).toBe(3);
    expect(boss.action).toBe('summon');

    advanceUntil(world, () => world.enemies.some((enemy) => enemy.kind === 'spawnEgg'));

    expect(world.enemies.filter((enemy) => enemy.kind === 'spawnEgg')).toHaveLength(3);

    advanceUntil(world, () => world.enemies.some((enemy) => enemy.kind === 'gnatSwarm'));

    expect(world.enemies.filter((enemy) => enemy.kind === 'gnatSwarm').length).toBeGreaterThan(0);
  });
});

describe('Antichronicler', () => {
  function spireBossRoom(weapons: readonly WeaponId[] = ['sparkWand']) {
    const world = makeWorld();
    const player = createPlayer(world, { weapons });
    const room = createRoom(world, runStructure.totalRooms - 1);
    const boss = world.boss;

    if (player === null || boss === null) {
      throw new Error('expected a player and a boss');
    }

    player.invulnerableFor = 9999;

    return { world, player, room, boss };
  }

  it('spawns in the final spire arena and wins by dying', () => {
    const { world, room, boss } = spireBossRoom();

    expect(room.biomeId).toBe('spire');
    expect(room.bossId).toBe('antichronicler');
    expect(boss.enemy.kind).toBe('antichronicler');
    expect(boss.definition.title).toBe('АНТИХРОНИКЁР');

    damageEnemy(world, boss.enemy.entity, 10_000);
    world.step();

    expect(room.status).toBe('won');
  });

  it('mirrors the player weapons when the run brought no Echo', () => {
    const { world, boss } = spireBossRoom();

    boss.enemy.entity.hp = 500;
    world.step();
    boss.actionCooldownFor = 0;
    boss.actionIndex = 1;
    world.step();

    expect(boss.phase).toBe(2);
    expect(boss.action).toBe('mirror');
    expect(boss.windupTotal).toBe(1);

    advanceUntil(world, () => world.mirror !== null);

    expect(world.mirror?.name).toBe('ТЁМНОЕ ЗЕРКАЛО');
    expect(world.mirror?.weapons.map((weapon) => weapon.id)).toEqual(['sparkWand']);
    expect(world.mirror?.power).toBe(0.75);
  });

  it('mirrors the chosen Echo snapshot, not the current build', () => {
    const { world, boss } = spireBossRoom([]);
    const snapshot: EchoSnapshot = {
      character: 'chronicler',
      weapons: ['fireball'],
      upgrades: [],
      tags: emptyTagCounts(),
      depthReached: 4,
      createdAt: 1,
      name: 'ПЛАМЕННОЕ ЭХО V',
    };

    spawnEcho(world, snapshot);
    boss.enemy.entity.hp = 200;
    world.step();
    boss.actionCooldownFor = 0;
    boss.actionIndex = 0;
    world.step();

    expect(boss.phase).toBe(3);
    expect(boss.action).toBe('mirror');

    advanceUntil(world, () => world.mirror !== null);

    expect(world.mirror?.name).toBe('ПЛАМЕННОЕ ЭХО V');
    expect(world.mirror?.weapons.map((weapon) => weapon.id)).toEqual(['fireball']);
    expect(world.mirror?.power).toBe(1);
  });
});

describe('boss movement', () => {
  it('closes distance while it has no action ready', () => {
    const { world, boss } = bossRoom();

    boss.actionCooldownFor = 999;

    const before = boss.enemy.entity.y;
    stepSeconds(world, 1);

    expect(boss.enemy.entity.y).toBeGreaterThan(before);
    expect(boss.enemy.entity.vx).toBeCloseTo(0, 6);
    expect(boss.enemy.entity.vy).toBeGreaterThan(0);
  });

  it('stops steering while winding up', () => {
    const { world, player, boss } = bossRoom();

    player.entity.x = boss.enemy.entity.x;
    player.entity.y = boss.enemy.entity.y + 160;
    boss.actionCooldownFor = 0;
    world.step();

    expect(boss.action).toBe('slam');
    expect(boss.enemy.entity.vx).toBe(0);
    expect(boss.enemy.entity.vy).toBe(0);

    updateBoss(world);

    expect(boss.enemy.entity.vx).toBe(0);
    expect(boss.enemy.entity.vy).toBe(0);
  });
});
