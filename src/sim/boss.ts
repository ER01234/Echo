import type { BossAction, BossDefinition, BossPhaseDefinition, EnemyId } from '../data/enemies';
import { enemyDefinitions } from '../data/enemies';
import { roomConfig } from '../data/room';
import { spawnEffect } from './effects';
import type { EnemyState } from './enemy';
import { spawnEnemy } from './enemy';
import { spawnEnemyProjectile } from './enemy-projectile';
import { spawnHazard } from './hazard';
import { spawnMirror } from './mirror';
import { damagePlayer } from './player';
import type { World } from './world';

const TWO_PI = Math.PI * 2;
const TIMER_EPSILON = 1e-9;

/** Runtime state of the active boss. */
export interface BossState {
  readonly enemy: EnemyState;
  readonly definition: BossDefinition;
  /** One-based phase number, matching `definition.phases`. */
  phase: number;
  /** Action being wound up, or null while chasing. */
  action: BossAction | null;
  /** Next action in the phase cycle. */
  actionIndex: number;
  /** Seconds until the next action may start. */
  actionCooldownFor: number;
  /** Seconds left in the current telegraph. */
  windupFor: number;
  /** Full telegraph duration, used for the renderer's progress. */
  windupTotal: number;
}

function phaseIndexFor(definition: BossDefinition, ratio: number): number {
  for (let index = definition.phases.length - 1; index >= 0; index -= 1) {
    if (ratio <= definition.phases[index].threshold + TIMER_EPSILON) {
      return index;
    }
  }

  return 0;
}

function telegraphFor(phase: BossPhaseDefinition, action: BossAction): number {
  if (action === 'slam') {
    return phase.slam.telegraph;
  }

  if (action === 'volley') {
    return phase.volley?.telegraph ?? 0;
  }

  if (action === 'mirror') {
    return phase.mirror?.telegraph ?? 0;
  }

  return phase.summon?.telegraph ?? 0;
}

interface BossActionChoice {
  readonly action: BossAction;
  readonly nextIndex: number;
}

function pickAction(
  phase: BossPhaseDefinition,
  distance: number,
  startIndex: number,
): BossActionChoice | null {
  for (let offset = 0; offset < phase.actions.length; offset += 1) {
    const index = (startIndex + offset) % phase.actions.length;
    const action = phase.actions[index];

    if (action === 'slam' && distance > phase.slam.range) {
      continue;
    }

    return { action, nextIndex: (index + 1) % phase.actions.length };
  }

  return null;
}

/**
 * Spawn the boss and register it for the dedicated phase update.
 *
 * The boss is a normal enemy entity, so player projectiles, statuses and
 * contact damage all keep working. Only steering and attacks are special.
 */
export function spawnBoss(
  world: World,
  kind: EnemyId = 'stoneGuardian',
  x: number = world.arenaWidth / 2,
  y: number = roomConfig.bossSpawnY,
): BossState | null {
  if (world.boss !== null) {
    throw new Error('World already has a boss');
  }

  const definition = enemyDefinitions[kind];

  if (definition.role !== 'boss' || definition.boss === undefined) {
    throw new Error(`Enemy "${kind}" is not a boss with a phase script`);
  }

  const enemy = spawnEnemy(world, kind, x, y);

  if (enemy === null) {
    return null;
  }

  const boss: BossState = {
    enemy,
    definition: definition.boss,
    phase: 1,
    action: null,
    actionIndex: 0,
    actionCooldownFor: 0.5,
    windupFor: 0,
    windupTotal: 0,
  };

  world.boss = boss;

  return boss;
}

function beginAction(
  world: World,
  boss: BossState,
  phase: BossPhaseDefinition,
  action: BossAction,
): void {
  const telegraph = telegraphFor(phase, action);

  if (telegraph <= 0) {
    return;
  }

  boss.action = action;
  boss.windupFor = telegraph;
  boss.windupTotal = telegraph;
  boss.enemy.entity.vx = 0;
  boss.enemy.entity.vy = 0;

  if (action === 'summon' || action === 'mirror') {
    spawnEffect(world, {
      x: boss.enemy.entity.x,
      y: boss.enemy.entity.y,
      radius: 90,
      color: 'resonance',
      duration: 0.3,
    });
  }
}

function resolveAction(world: World, boss: BossState): void {
  const phase = boss.definition.phases[boss.phase - 1];
  const action = boss.action;
  const player = world.player;
  const entity = boss.enemy.entity;

  boss.action = null;
  boss.windupFor = 0;
  boss.windupTotal = 0;
  boss.actionCooldownFor = phase.actionInterval;

  if (action === null || player === null || !player.alive) {
    return;
  }

  switch (action) {
    case 'slam': {
      const dx = player.entity.x - entity.x;
      const dy = player.entity.y - entity.y;
      const reach = phase.slam.radius + player.entity.radius;
      const color = phase.slam.color ?? 'danger';

      spawnEffect(world, {
        x: entity.x,
        y: entity.y,
        radius: phase.slam.radius,
        color,
        duration: 0.4,
      });

      if (dx * dx + dy * dy <= reach * reach) {
        damagePlayer(player, phase.slam.damage);
      }

      if (phase.slam.hazard !== undefined) {
        spawnHazard(world, entity.x, entity.y, phase.slam.hazard);
      }
      break;
    }
    case 'volley': {
      const volley = phase.volley;

      if (volley === undefined) {
        return;
      }

      const offset = world.rng.range(0, TWO_PI);
      const spawnRadius = entity.radius + 10;
      const color = volley.color ?? 'danger';

      for (let index = 0; index < volley.count; index += 1) {
        const angle = offset + (TWO_PI * index) / volley.count;

        spawnEnemyProjectile(world, {
          x: entity.x + Math.cos(angle) * spawnRadius,
          y: entity.y + Math.sin(angle) * spawnRadius,
          dirX: Math.cos(angle),
          dirY: Math.sin(angle),
          speed: volley.speed,
          radius: volley.radius,
          damage: volley.damage,
          lifetime: volley.lifetime,
          color,
        });
      }

      spawnEffect(world, {
        x: entity.x,
        y: entity.y,
        radius: entity.radius + 20,
        color,
        duration: 0.35,
      });
      break;
    }
    case 'summon': {
      const summon = phase.summon;

      if (summon === undefined) {
        return;
      }

      let slot = 0;
      const total = summon.summons.reduce((sum, group) => sum + group.count, 0);

      for (const group of summon.summons) {
        for (let index = 0; index < group.count; index += 1) {
          const angle = (TWO_PI * slot) / Math.max(1, total);
          const radius = entity.radius + 70;
          const minion = spawnEnemy(
            world,
            group.kind,
            entity.x + Math.cos(angle) * radius,
            entity.y + Math.sin(angle) * radius,
          );

          if (minion !== null) {
            minion.attackCooldownFor = 0;
          }

          slot += 1;
        }
      }

      spawnEffect(world, {
        x: entity.x,
        y: entity.y,
        radius: entity.radius + 80,
        color: 'resonance',
        duration: 0.5,
      });
      break;
    }
    case 'mirror': {
      const mirror = phase.mirror;

      if (mirror === undefined) {
        return;
      }

      const echo = world.echo;
      const echoWeapons = echo === null ? [] : echo.snapshot.weapons;
      const weapons =
        echoWeapons.length > 0 ? echoWeapons : player.weapons.map((weapon) => weapon.id);
      const angle = world.rng.range(0, TWO_PI);
      const distance = entity.radius + 90;

      spawnMirror(world, {
        weapons,
        name: echo === null ? 'ТЁМНОЕ ЗЕРКАЛО' : echo.snapshot.name,
        power: mirror.power,
        lifetime: mirror.lifetime,
        x: entity.x + Math.cos(angle) * distance,
        y: entity.y + Math.sin(angle) * distance,
      });

      spawnEffect(world, {
        x: entity.x,
        y: entity.y,
        radius: entity.radius + 90,
        color: 'resonance',
        duration: 0.5,
      });
      break;
    }
  }
}

/**
 * Drive the boss phase machine.
 *
 * The phase changes at the authored HP thresholds and cancels the current
 * wind-up, so a transition is always readable instead of hiding an attack.
 * Outside a wind-up the boss slowly closes distance; attacks are chosen from
 * the phase's action cycle, with the slam skipped while the player is far away.
 */
export function updateBoss(world: World): void {
  const boss = world.boss;

  if (boss === null || !boss.enemy.entity.active) {
    return;
  }

  const player = world.player;
  const entity = boss.enemy.entity;

  if (player === null || !player.alive) {
    entity.vx = 0;
    entity.vy = 0;
    return;
  }

  const ratio = entity.maxHp > 0 ? entity.hp / entity.maxHp : 0;
  const phaseIndex = phaseIndexFor(boss.definition, ratio);
  const phase = boss.definition.phases[phaseIndex];

  if (phaseIndex + 1 !== boss.phase) {
    boss.phase = phaseIndex + 1;
    boss.action = null;
    boss.actionIndex = 0;
    boss.actionCooldownFor = 0.6;
    boss.windupFor = 0;
    boss.windupTotal = 0;
    boss.enemy.entity.vx = 0;
    boss.enemy.entity.vy = 0;

    spawnEffect(world, {
      x: entity.x,
      y: entity.y,
      radius: entity.radius + 30,
      color: 'resonance',
      duration: 0.6,
    });

    world.recordEvent({
      type: 'bossPhase',
      x: entity.x,
      y: entity.y,
      phase: boss.phase,
    });
  }

  const dx = player.entity.x - entity.x;
  const dy = player.entity.y - entity.y;
  const distance = Math.hypot(dx, dy);
  const dt = world.fixedStep * world.enemyTimeScale;

  if (boss.windupFor > 0) {
    entity.vx = 0;
    entity.vy = 0;
    boss.windupFor -= dt;

    if (boss.windupFor <= TIMER_EPSILON) {
      resolveAction(world, boss);
    }

    return;
  }

  boss.actionCooldownFor = Math.max(0, boss.actionCooldownFor - dt);

  if (boss.actionCooldownFor <= TIMER_EPSILON && distance > 0) {
    const choice = pickAction(phase, distance, boss.actionIndex);

    if (choice !== null) {
      boss.actionIndex = choice.nextIndex;
      beginAction(world, boss, phase, choice.action);
      return;
    }
  }

  if (distance > 1e-9) {
    entity.vx = (dx / distance) * phase.speed * world.enemyTimeScale;
    entity.vy = (dy / distance) * phase.speed * world.enemyTimeScale;
  } else {
    entity.vx = 0;
    entity.vy = 0;
  }
}
