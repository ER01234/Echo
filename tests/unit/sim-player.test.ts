import { describe, expect, it } from 'vitest';
import { playerConfig, playerStats } from '../../src/data/player';
import { simConfig } from '../../src/data/sim';
import type { InputState } from '../../src/sim/input';
import { noInput } from '../../src/sim/input';
import {
  createPlayer,
  damagePlayer,
  isPlayerDashing,
  isPlayerInvulnerable,
  updatePlayer,
} from '../../src/sim/player';
import { StatBlock } from '../../src/sim/stat-block';
import { Team, World } from '../../src/sim/world';

const DT = simConfig.fixedStep;

function input(overrides: Partial<InputState> = {}): InputState {
  return { ...noInput, ...overrides };
}

function makeWorld(): World {
  return new World({ seed: 1 });
}

function makePlayer(world = makeWorld()) {
  const player = createPlayer(world);

  if (player === null) {
    throw new Error('expected a spawnable player');
  }

  return { world, player };
}

describe('player', () => {
  it('spawns at the arena centre with full HP and the player team', () => {
    const { world, player } = makePlayer();

    expect(player.entity.kind).toBe('player');
    expect(player.entity.team).toBe(Team.Player);
    expect(player.entity.x).toBe(world.arenaWidth / 2);
    expect(player.entity.y).toBe(world.arenaHeight / 2);
    expect(player.entity.radius).toBe(playerConfig.radius);
    expect(player.entity.hp).toBe(playerStats.maxHp);
    expect(player.entity.maxHp).toBe(playerStats.maxHp);
    expect(player.alive).toBe(true);
    expect(world.player).toBe(player);
    expect(world.activeCount).toBe(1);
  });

  it('accepts a custom stat block', () => {
    const world = new World({ seed: 3 });
    const stats = new StatBlock({ maxHp: 40, moveSpeed: 100, dashCooldown: 1 });
    const player = createPlayer(world, { stats });

    if (player === null) {
      throw new Error('expected a spawnable player');
    }

    expect(player.entity.hp).toBe(40);

    world.step(input({ moveX: 1 }));
    expect(player.entity.vx).toBeCloseTo(100, 10);
  });

  it('allows only one player per world', () => {
    const { world } = makePlayer();

    expect(() => createPlayer(world)).toThrow(/already has a player/);
  });

  it('returns null when the entity pool is full', () => {
    const world = new World({ seed: 4, maxEntities: 1 });
    world.spawn('enemy', 10, 10);

    expect(createPlayer(world)).toBeNull();
    expect(world.player).toBeNull();
  });

  it('moves at moveSpeed per second', () => {
    const { world, player } = makePlayer();
    const startX = player.entity.x;
    const startY = player.entity.y;

    for (let i = 0; i < 60; i += 1) {
      world.step(input({ moveX: 1 }));
    }

    expect(player.entity.x - startX).toBeCloseTo(playerStats.moveSpeed, 6);
    expect(player.entity.y).toBe(startY);
  });

  it('does not move faster on diagonals', () => {
    const { world, player } = makePlayer();
    const startX = player.entity.x;
    const startY = player.entity.y;

    for (let i = 0; i < 60; i += 1) {
      world.step(input({ moveX: 1, moveY: 1 }));
    }

    const dx = player.entity.x - startX;
    const dy = player.entity.y - startY;

    expect(Math.hypot(dx, dy)).toBeCloseTo(playerStats.moveSpeed, 6);
    expect(dx).toBeCloseTo(dy, 6);
  });

  it('clamps oversized input and ignores non-finite values', () => {
    const first = makePlayer();
    first.world.step(input({ moveX: 5 }));

    expect(first.player.entity.vx).toBeCloseTo(playerStats.moveSpeed, 10);

    const second = makePlayer();
    second.world.step(input({ moveX: Number.NaN, moveY: Number.POSITIVE_INFINITY }));

    expect(second.player.entity.vx).toBe(0);
    expect(second.player.entity.vy).toBe(0);
  });

  it('stops when the movement key is released', () => {
    const { world, player } = makePlayer();

    world.step(input({ moveX: 1 }));
    expect(player.entity.vx).toBeGreaterThan(0);

    world.step(noInput);

    expect(player.entity.vx).toBe(0);
    expect(player.entity.vy).toBe(0);
  });

  it('dashes at dash speed for the configured duration', () => {
    const { world, player } = makePlayer();
    const startX = player.entity.x;

    world.step(input({ moveX: 1, dash: true }));

    expect(isPlayerDashing(player)).toBe(true);
    expect(player.entity.vx).toBeCloseTo(playerConfig.dashSpeed, 10);
    expect(player.invulnerableFor).toBeCloseTo(playerConfig.invulnerableTime, 10);
    expect(player.dashCooldownFor).toBeCloseTo(playerStats.dashCooldown, 10);

    for (let i = 0; i < 20; i += 1) {
      world.step(noInput);
    }

    expect(isPlayerDashing(player)).toBe(false);
    expect(player.entity.x - startX).toBeCloseTo(
      playerConfig.dashSpeed * playerConfig.dashDuration,
      6,
    );
  });

  it('dashes in the facing direction when there is no movement input', () => {
    const { world, player } = makePlayer();

    world.step(input({ moveY: -1 }));
    expect(player.facingY).toBeCloseTo(-1, 10);

    world.step(input({ dash: true }));

    expect(player.entity.vx).toBe(0);
    expect(player.entity.vy).toBeCloseTo(-playerConfig.dashSpeed, 10);
  });

  it('dashes diagonally at full dash speed', () => {
    const { world, player } = makePlayer();

    world.step(input({ moveX: 1, moveY: 1, dash: true }));

    expect(Math.hypot(player.entity.vx, player.entity.vy)).toBeCloseTo(playerConfig.dashSpeed, 6);
  });

  it('blocks a second dash until the cooldown expires', () => {
    const { world, player } = makePlayer();

    world.step(input({ dash: true }));

    for (let i = 0; i < 20; i += 1) {
      world.step(noInput);
    }

    expect(player.dashCooldownFor).toBeGreaterThan(0);

    world.step(input({ dash: true }));
    expect(isPlayerDashing(player)).toBe(false);

    for (let i = 0; i < 160; i += 1) {
      world.step(noInput);
    }

    expect(player.dashCooldownFor).toBe(0);

    world.step(input({ dash: true }));
    expect(isPlayerDashing(player)).toBe(true);
  });

  it('blocks damage during the invulnerability window', () => {
    const { world, player } = makePlayer();

    world.step(input({ dash: true }));

    expect(isPlayerInvulnerable(player)).toBe(true);
    expect(damagePlayer(player, 30)).toBe(0);
    expect(player.entity.hp).toBe(playerStats.maxHp);

    for (let i = 0; i < 12; i += 1) {
      world.step(noInput);
    }

    expect(isPlayerInvulnerable(player)).toBe(false);
    expect(damagePlayer(player, 30)).toBe(30);
    expect(player.entity.hp).toBe(playerStats.maxHp - 30);
  });

  it('reduces HP and clamps lethal damage to the remaining health', () => {
    const { player } = makePlayer();

    expect(damagePlayer(player, 25)).toBe(25);
    expect(player.entity.hp).toBe(75);

    expect(damagePlayer(player, 1000)).toBe(75);
    expect(player.entity.hp).toBe(0);
  });

  it('kills the player and despawns the body at zero HP', () => {
    const { world, player } = makePlayer();

    world.step(noInput);
    expect(world.grid.count).toBe(1);

    damagePlayer(player, playerStats.maxHp);

    expect(player.alive).toBe(false);
    expect(player.entity.active).toBe(false);
    expect(world.activeCount).toBe(0);
    expect(world.player).toBe(player);

    world.step(noInput);
    expect(world.grid.count).toBe(0);
  });

  it('ignores movement and damage once dead', () => {
    const { world, player } = makePlayer();

    damagePlayer(player, playerStats.maxHp);
    world.step(input({ moveX: 1, dash: true }));

    expect(player.entity.vx).toBe(0);
    expect(player.entity.vy).toBe(0);
    expect(isPlayerDashing(player)).toBe(false);
    expect(damagePlayer(player, 10)).toBe(0);
  });

  it('spends one Second Wind charge instead of dying', () => {
    const world = makeWorld();
    const player = createPlayer(world, { revives: 1 });

    if (player === null) {
      throw new Error('expected a spawnable player');
    }

    expect(damagePlayer(player, playerStats.maxHp * 2)).toBe(playerStats.maxHp);
    expect(player.alive).toBe(true);
    expect(player.entity.active).toBe(true);
    expect(player.entity.hp).toBe(Math.ceil(playerStats.maxHp * 0.5));
    expect(player.revives).toBe(0);
    expect(isPlayerInvulnerable(player)).toBe(true);
    expect(world.effects.some((effect) => effect.color === 'heal')).toBe(true);
  });

  it('dies after the last Second Wind charge is spent', () => {
    const world = makeWorld();
    const player = createPlayer(world, { revives: 1 });

    if (player === null) {
      throw new Error('expected a spawnable player');
    }

    damagePlayer(player, playerStats.maxHp);
    expect(player.alive).toBe(true);

    player.invulnerableFor = 0;
    damagePlayer(player, playerStats.maxHp);

    expect(player.alive).toBe(false);
    expect(player.entity.active).toBe(false);
    expect(player.revives).toBe(0);
  });

  it('does not spawn a revive charge without the meta node', () => {
    const { player } = makePlayer();

    expect(player.revives).toBe(0);
  });

  it('rejects negative or non-finite damage', () => {
    const { player } = makePlayer();

    expect(() => damagePlayer(player, -1)).toThrow(/non-negative/);
    expect(() => damagePlayer(player, Number.NaN)).toThrow(/non-negative/);
    expect(() => damagePlayer(player, Number.POSITIVE_INFINITY)).toThrow(/non-negative/);
  });

  it('keeps the player still without input', () => {
    const { world, player } = makePlayer();
    const startX = player.entity.x;
    const startY = player.entity.y;

    world.step(noInput);

    expect(player.entity.vx).toBe(0);
    expect(player.entity.vy).toBe(0);
    expect(player.entity.x).toBe(startX);
    expect(player.entity.y).toBe(startY);
  });

  it('lets World.advance drive the player through fixed steps', () => {
    const { world, player } = makePlayer();
    const startX = player.entity.x;

    expect(world.advance(1 / 60, input({ moveX: 1 }))).toBe(1);

    expect(player.entity.x - startX).toBeCloseTo(playerStats.moveSpeed / 60, 10);
  });

  it('reports zero timers before the first dash', () => {
    const { player } = makePlayer();

    expect(isPlayerDashing(player)).toBe(false);
    expect(isPlayerInvulnerable(player)).toBe(false);
    expect(player.dashCooldownFor).toBe(0);
  });

  it('decrements dash timers through direct updates', () => {
    const { player } = makePlayer();

    updatePlayer(player, input({ dash: true }), DT);
    expect(player.invulnerableFor).toBeCloseTo(playerConfig.invulnerableTime, 10);

    updatePlayer(player, noInput, DT);
    expect(player.invulnerableFor).toBeCloseTo(playerConfig.invulnerableTime - DT, 10);
    expect(player.dashCooldownFor).toBeCloseTo(playerStats.dashCooldown - DT, 10);
  });
});
