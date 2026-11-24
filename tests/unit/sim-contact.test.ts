import { describe, expect, it } from 'vitest';
import { enemyDefinitions } from '../../src/data/enemies';
import { playerConfig, playerStats } from '../../src/data/player';
import { simConfig } from '../../src/data/sim';
import { spawnEnemy } from '../../src/sim/enemy';
import { createPlayer, damagePlayer } from '../../src/sim/player';
import { World } from '../../src/sim/world';

function setup() {
  const world = new World({ seed: 5 });
  const player = createPlayer(world);

  if (player === null) {
    throw new Error('expected a player');
  }

  // Keep the weapon quiet so contact damage is the only source of HP loss.
  player.weapons[0].cooldown = 1e9;

  return { world, player };
}

function spawnTouching(world: World, playerX: number, playerY: number) {
  const enemy = spawnEnemy(world, 'crawler', playerX, playerY);

  if (enemy === null) {
    throw new Error('expected an enemy');
  }

  return enemy;
}

describe('enemy contact damage', () => {
  it('damages the player and starts the contact invulnerability window', () => {
    const { world, player } = setup();
    spawnTouching(world, player.entity.x, player.entity.y);

    world.step();

    expect(player.entity.hp).toBe(playerStats.maxHp - enemyDefinitions.crawler.contactDamage);
    expect(player.invulnerableFor).toBeCloseTo(playerConfig.contactInvulnerability, 10);
    expect(player.alive).toBe(true);
  });

  it('applies only one hit per step for a whole crowd', () => {
    const { world, player } = setup();
    spawnTouching(world, player.entity.x, player.entity.y);
    spawnTouching(world, player.entity.x, player.entity.y);
    spawnTouching(world, player.entity.x, player.entity.y);

    world.step();

    expect(player.entity.hp).toBe(playerStats.maxHp - enemyDefinitions.crawler.contactDamage);
  });

  it('cannot be hit again until the invulnerability window ends', () => {
    const { world, player } = setup();
    spawnTouching(world, player.entity.x, player.entity.y);

    world.step();
    expect(player.entity.hp).toBe(95);

    for (let i = 0; i < 53; i += 1) {
      world.step();
    }

    expect(player.entity.hp).toBe(95);

    world.step();

    expect(player.entity.hp).toBe(90);
  });

  it('does not damage through dash invulnerability', () => {
    const { world, player } = setup();
    spawnTouching(world, player.entity.x, player.entity.y);

    world.step({ moveX: 0, moveY: 0, dash: true });

    expect(player.entity.hp).toBe(playerStats.maxHp);
    expect(player.invulnerableFor).toBeCloseTo(playerConfig.invulnerableTime, 10);
  });

  it('ignores enemies that are not touching the player', () => {
    const { world, player } = setup();
    spawnEnemy(world, 'crawler', player.entity.x + 100, player.entity.y);

    world.step();

    expect(player.entity.hp).toBe(playerStats.maxHp);
  });

  it('does nothing after the player is already dead', () => {
    const { world, player } = setup();
    spawnTouching(world, player.entity.x, player.entity.y);
    damagePlayer(player, playerStats.maxHp);

    expect(() => world.step()).not.toThrow();
    expect(player.entity.hp).toBe(0);
    expect(player.alive).toBe(false);
  });

  it('uses the definition value for contact damage', () => {
    expect(enemyDefinitions.crawler.contactDamage).toBeGreaterThan(0);
    expect(enemyDefinitions.crawler.contactDamage).toBe(5);
    expect(simConfig.fixedStep).toBeGreaterThan(0);
  });
});
