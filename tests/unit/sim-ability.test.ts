import { describe, expect, it } from 'vitest';
import { abilityDefinitions } from '../../src/data/abilities';
import type { AbilityId } from '../../src/data/abilities';
import { playerStats } from '../../src/data/player';
import { activateAbility } from '../../src/sim/ability';
import type { PlayerState } from '../../src/sim/player';
import { createPlayer, damagePlayer } from '../../src/sim/player';
import { spawnEnemy } from '../../src/sim/enemy';
import { StatBlock } from '../../src/sim/stat-block';
import { noInput } from '../../src/sim/input';
import type { World } from '../../src/sim/world';
import { World as SimWorld } from '../../src/sim/world';

const ABILITY_INPUT = { moveX: 0, moveY: 0, dash: false, ability: true };

function makeWorld(seed = 11): World {
  return new SimWorld({ seed });
}

function makePlayer(world: World, abilityId: AbilityId): PlayerState {
  const stats = new StatBlock({ ...playerStats, critChance: 0 });
  const player = createPlayer(world, { stats, abilityId, weapons: [] });

  if (player === null) {
    throw new Error('test world could not spawn a player');
  }

  return player;
}

function spawnAt(world: World, x: number, y: number, hp = 100) {
  const enemy = spawnEnemy(world, 'crawler', x, y);

  if (enemy === null) {
    throw new Error('test world could not spawn an enemy');
  }

  enemy.entity.hp = hp;
  enemy.entity.maxHp = hp;

  return enemy;
}

describe('Pause', () => {
  it('slows enemy movement and attack timers for three seconds', () => {
    const world = makeWorld();
    const player = makePlayer(world, 'pause');
    const enemy = spawnAt(world, player.entity.x + 300, player.entity.y, 1_000);

    world.step(noInput);

    const before = enemy.entity.x;

    world.step(ABILITY_INPUT);

    const after = enemy.entity.x;

    expect(world.enemyTimeScale).toBe(abilityDefinitions.pause.timeScale);
    expect(world.enemySlowRemaining).toBeGreaterThan(2.9);
    expect(before - after).toBeLessThan(1);
    expect(before - after).toBeGreaterThan(0);
    expect(player.abilityCooldownFor).toBe(abilityDefinitions.pause.cooldown);
  });

  it('restores normal speed when the duration ends', () => {
    const world = makeWorld();
    makePlayer(world, 'pause');

    expect(activateAbility(world, world.player as PlayerState)).toBe(true);

    for (let step = 0; step < 200; step += 1) {
      world.step(noInput);
    }

    expect(world.enemySlowRemaining).toBe(0);
    expect(world.enemyTimeScale).toBe(1);
  });
});

describe('Flash', () => {
  it('damages and burns enemies inside the blast only', () => {
    const world = makeWorld();
    const player = makePlayer(world, 'flash');
    const near = spawnAt(world, player.entity.x + 60, player.entity.y);
    const far = spawnAt(world, player.entity.x + 400, player.entity.y);

    expect(activateAbility(world, player)).toBe(true);

    expect(near.entity.hp).toBe(75);
    expect(near.statuses.some((status) => status.id === 'burning')).toBe(true);
    expect(far.entity.hp).toBe(100);
    expect(player.abilityCooldownFor).toBe(abilityDefinitions.flash.cooldown);
    expect(world.effects.some((effect) => effect.radius === abilityDefinitions.flash.radius)).toBe(
      true,
    );
  });

  it('refuses a second cast while the cooldown runs', () => {
    const world = makeWorld();
    const player = makePlayer(world, 'flash');
    const near = spawnAt(world, player.entity.x + 60, player.entity.y);

    expect(activateAbility(world, player)).toBe(true);
    expect(activateAbility(world, player)).toBe(false);
    expect(near.entity.hp).toBe(75);
  });
});

describe('Raise', () => {
  it('spawns three temporary spirits around the player', () => {
    const world = makeWorld();
    const player = makePlayer(world, 'raise');

    expect(activateAbility(world, player)).toBe(true);

    const raise = abilityDefinitions.raise;

    expect(world.summons).toHaveLength(raise.count);

    for (const summon of world.summons) {
      expect(summon.weaponId).toBeNull();
      expect(summon.remaining).toBeCloseTo(raise.duration, 10);
      expect(summon.profile.color).toBe(raise.color);
      expect(summon.entity.team).toBe(0);
    }
  });

  it('lets the spirits expire after their duration', () => {
    const world = makeWorld();
    const player = makePlayer(world, 'raise');

    activateAbility(world, player);

    for (let step = 0; step < 60 * 8 + 5; step += 1) {
      world.step(noInput);
    }

    expect(world.summons).toHaveLength(0);
  });
});

describe('Bastion', () => {
  it('absorbs damage before HP and slows nearby enemies', () => {
    const world = makeWorld();
    const player = makePlayer(world, 'bastion');
    const enemy = spawnAt(world, player.entity.x + 60, player.entity.y);

    expect(activateAbility(world, player)).toBe(true);
    expect(player.shieldHp).toBe(abilityDefinitions.bastion.shield);
    expect(enemy.statuses.some((status) => status.id === 'slow')).toBe(true);

    expect(damagePlayer(player, 25)).toBe(0);
    expect(player.entity.hp).toBe(playerStats.maxHp);
    expect(player.shieldHp).toBe(abilityDefinitions.bastion.shield - 25);

    expect(damagePlayer(player, 100)).toBe(65);
    expect(player.entity.hp).toBe(35);
    expect(player.shieldHp).toBe(0);
    expect(player.shieldFor).toBe(0);
  });

  it('drops the shield when its timer expires', () => {
    const world = makeWorld();
    const player = makePlayer(world, 'bastion');

    activateAbility(world, player);

    for (let step = 0; step < 60 * 5 + 5; step += 1) {
      world.step(noInput);
    }

    expect(player.shieldFor).toBe(0);
    expect(player.shieldHp).toBe(0);
  });
});
