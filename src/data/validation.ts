import { abilityDefinitions } from './abilities';
import type { AbilityDefinition } from './abilities';
import { biomeDefinitions, isArenaPattern } from './biomes';
import type { BiomeDefinition } from './biomes';
import { characterDefinitions } from './characters';
import type { CharacterDefinition } from './characters';
import { enemyDefinitions, isBossAction, isEnemyRole } from './enemies';
import type { BossDefinition, EnemyDefinition } from './enemies';
import type { HazardSpec } from './hazards';
import { palette } from './palette';
import { isRarity } from './rarity';
import { integerStats, statKeys } from './stats';
import type { StatKey, StatModifierKind, StatModifierSpec } from './stats';
import { isStatusId, statusDefinitions } from './statuses';
import type { StatusDefinition } from './statuses';
import { isSynergyTrigger, synergyDefinitions } from './synergies';
import type { SynergyDefinition } from './synergies';
import { isContentTag } from './tags';
import { isMutationEffect, isUpgradeKind, upgradeDefinitions } from './upgrades';
import type { UpgradeDefinition } from './upgrades';
import { weaponDefinitions, isWeaponKind } from './weapons';
import type {
  AuraSpec,
  ChainSpec,
  ExplosionSpec,
  OrbitSpec,
  ProjectileWeaponDefinition,
  PuddleSpec,
  SummonSpec,
  TrailSpec,
  WeaponDefinition,
} from './weapons';

/**
 * Semantic validation for the content database.
 *
 * TypeScript already guarantees the shape of the registries at compile time.
 * This module catches the mistakes the compiler cannot see: a definition whose
 * id disagrees with its registry key, a duplicate id shared by two categories
 * (ids double as `StatBlock` sources), a biome pointing at an unknown enemy, a
 * negative radius, or a modifier that `StatBlock` would reject at runtime.
 *
 * Everything is pure: no Phaser, no DOM, no RNG. `findContentIssues()` collects
 * every problem so a data test reports all of them at once; `assertContentValid()`
 * turns them into a thrown error for boot-time or tooling checks.
 */
export interface ContentIssue {
  readonly path: string;
  readonly message: string;
}

export interface ContentDatabase {
  readonly statuses: Readonly<Record<string, StatusDefinition>>;
  readonly synergies: Readonly<Record<string, SynergyDefinition>>;
  readonly upgrades: Readonly<Record<string, UpgradeDefinition>>;
  readonly weapons: Readonly<Record<string, WeaponDefinition>>;
  readonly enemies: Readonly<Record<string, EnemyDefinition>>;
  readonly biomes: Readonly<Record<string, BiomeDefinition>>;
  readonly abilities: Readonly<Record<string, AbilityDefinition>>;
  readonly characters: Readonly<Record<string, CharacterDefinition>>;
}

export const contentDatabase: ContentDatabase = {
  statuses: statusDefinitions,
  synergies: synergyDefinitions,
  upgrades: upgradeDefinitions,
  weapons: weaponDefinitions,
  enemies: enemyDefinitions,
  biomes: biomeDefinitions,
  abilities: abilityDefinitions,
  characters: characterDefinitions,
};

const modifierKinds: readonly StatModifierKind[] = ['flat', 'addPct', 'mult'];

interface NumberRule {
  readonly min?: number;
  readonly max?: number;
  /** When true the lower bound itself is rejected. */
  readonly exclusiveMin?: boolean;
  readonly integer?: boolean;
}

function isStatKey(value: unknown): value is StatKey {
  return typeof value === 'string' && (statKeys as readonly string[]).includes(value);
}

function isModifierKind(value: unknown): value is StatModifierKind {
  return typeof value === 'string' && (modifierKinds as readonly string[]).includes(value);
}

function checkText(issues: ContentIssue[], path: string, value: unknown): void {
  if (typeof value !== 'string' || value.trim() === '') {
    issues.push({ path, message: 'must be a non-empty string' });
  }
}

function checkPaletteColor(issues: ContentIssue[], path: string, value: unknown): void {
  if (typeof value !== 'string' || !(value in palette)) {
    issues.push({ path, message: `unknown palette colour ${String(value)}` });
  }
}

function checkNumber(issues: ContentIssue[], path: string, value: unknown, rule: NumberRule): void {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    issues.push({ path, message: `must be a finite number, got ${String(value)}` });
    return;
  }

  if (rule.min !== undefined) {
    const belowBound = rule.exclusiveMin === true ? value <= rule.min : value < rule.min;

    if (belowBound) {
      const comparator = rule.exclusiveMin === true ? '>' : '>=';
      issues.push({ path, message: `must be ${comparator} ${rule.min}, got ${value}` });
    }
  }

  if (rule.max !== undefined && value > rule.max) {
    issues.push({ path, message: `must be <= ${rule.max}, got ${value}` });
  }

  if (rule.integer === true && !Number.isInteger(value)) {
    issues.push({ path, message: `must be an integer, got ${value}` });
  }
}

/**
 * Check that a registry entry's id is present, matches its key and is unique
 * across the whole database. Returns nothing: a missing id cannot be checked
 * further, and the caller still validates the rest of the definition.
 */
function checkIdentity(
  issues: ContentIssue[],
  seenIds: Map<string, string>,
  category: string,
  key: string,
  id: unknown,
): void {
  const path = `${category}.${key}.id`;

  if (typeof id !== 'string' || id.trim() === '') {
    issues.push({ path, message: 'must be a non-empty string' });
    return;
  }

  if (id !== key) {
    issues.push({ path, message: `must match the registry key "${key}"` });
  }

  const owner = seenIds.get(id);

  if (owner !== undefined) {
    issues.push({ path, message: `id "${id}" is already used in ${owner}` });
    return;
  }

  seenIds.set(id, category);
}

function checkTags(issues: ContentIssue[], path: string, tags: unknown): void {
  if (!Array.isArray(tags)) {
    issues.push({ path, message: 'must be an array of tags' });
    return;
  }

  const seen = new Set<string>();
  const list: readonly unknown[] = tags;

  list.forEach((tag, index) => {
    const itemPath = `${path}[${index}]`;

    if (!isContentTag(tag)) {
      issues.push({ path: itemPath, message: `unknown tag ${String(tag)}` });
      return;
    }

    if (seen.has(tag)) {
      issues.push({ path: itemPath, message: `duplicate tag "${tag}"` });
      return;
    }

    seen.add(tag);
  });
}

function checkModifier(issues: ContentIssue[], path: string, modifier: StatModifierSpec): void {
  if (!isStatKey(modifier.stat)) {
    issues.push({ path: `${path}.stat`, message: `unknown stat ${String(modifier.stat)}` });
    return;
  }

  if (!isModifierKind(modifier.kind)) {
    issues.push({
      path: `${path}.kind`,
      message: `unknown modifier kind ${String(modifier.kind)}`,
    });
    return;
  }

  if (!Number.isFinite(modifier.value)) {
    issues.push({ path: `${path}.value`, message: 'must be a finite number' });
    return;
  }

  if (modifier.kind === 'mult' && modifier.value <= 0) {
    issues.push({ path: `${path}.value`, message: 'multiplier must be > 0' });
  }

  if (modifier.kind === 'addPct' && modifier.value <= -1) {
    issues.push({ path: `${path}.value`, message: 'addPct must be > -1' });
  }

  if (
    modifier.kind === 'flat' &&
    integerStats.includes(modifier.stat) &&
    !Number.isInteger(modifier.value)
  ) {
    issues.push({ path: `${path}.value`, message: `flat ${modifier.stat} must be an integer` });
  }
}

function checkStatus(issues: ContentIssue[], path: string, status: StatusDefinition): void {
  checkText(issues, `${path}.name`, status.name);

  if (typeof status.color !== 'string' || !(status.color in palette)) {
    issues.push({
      path: `${path}.color`,
      message: `unknown palette colour ${String(status.color)}`,
    });
  }

  if (status.tag !== null && !isContentTag(status.tag)) {
    issues.push({ path: `${path}.tag`, message: `unknown tag ${String(status.tag)}` });
  }

  checkNumber(issues, `${path}.duration`, status.duration, { min: 0 });
  checkNumber(issues, `${path}.tickInterval`, status.tickInterval, { min: 0 });
  checkNumber(issues, `${path}.tickDamage`, status.tickDamage, { min: 0 });
  checkNumber(issues, `${path}.maxStacks`, status.maxStacks, { min: 1, integer: true });
  checkNumber(issues, `${path}.speedMultiplier`, status.speedMultiplier, {
    min: 0,
    exclusiveMin: true,
    max: 1,
  });
  checkNumber(issues, `${path}.chainRadius`, status.chainRadius, { min: 0 });
  checkNumber(issues, `${path}.chainDamage`, status.chainDamage, { min: 0 });
  checkNumber(issues, `${path}.maxChainTargets`, status.maxChainTargets, {
    min: 0,
    integer: true,
  });

  if (status.tickDamage > 0 && status.tickInterval <= 0) {
    issues.push({
      path: `${path}.tickInterval`,
      message: 'must be > 0 when tickDamage is positive',
    });
  }

  if (status.chainDamage > 0 && status.chainRadius <= 0) {
    issues.push({
      path: `${path}.chainRadius`,
      message: 'must be > 0 when chainDamage is positive',
    });
  }

  if (status.chainDamage > 0 && status.maxChainTargets <= 0) {
    issues.push({
      path: `${path}.maxChainTargets`,
      message: 'must be > 0 when chainDamage is positive',
    });
  }
}

function checkSynergy(issues: ContentIssue[], path: string, synergy: SynergyDefinition): void {
  checkText(issues, `${path}.name`, synergy.name);
  checkText(issues, `${path}.description`, synergy.description);

  if (!Array.isArray(synergy.tags) || synergy.tags.length !== 2) {
    issues.push({ path: `${path}.tags`, message: 'must contain exactly two tags' });
  } else {
    const tags: readonly unknown[] = synergy.tags;

    tags.forEach((tag, index) => {
      if (!isContentTag(tag)) {
        issues.push({ path: `${path}.tags[${index}]`, message: `unknown tag ${String(tag)}` });
      }
    });

    if (tags[0] === tags[1]) {
      issues.push({ path: `${path}.tags`, message: 'tags must be distinct' });
    }
  }

  if (!isSynergyTrigger(synergy.trigger)) {
    issues.push({ path: `${path}.trigger`, message: `unknown trigger ${String(synergy.trigger)}` });
  }

  if (synergy.sourceTag !== undefined) {
    if (!isContentTag(synergy.sourceTag)) {
      issues.push({
        path: `${path}.sourceTag`,
        message: `unknown tag ${String(synergy.sourceTag)}`,
      });
    } else if (synergy.trigger !== 'onHit') {
      issues.push({ path: `${path}.sourceTag`, message: 'only onHit synergies use sourceTag' });
    }
  }

  if (synergy.requiredStatus !== undefined) {
    if (!isStatusId(synergy.requiredStatus)) {
      issues.push({
        path: `${path}.requiredStatus`,
        message: `unknown status ${String(synergy.requiredStatus)}`,
      });
    } else if (synergy.trigger !== 'onKill') {
      issues.push({
        path: `${path}.requiredStatus`,
        message: 'only onKill synergies use requiredStatus',
      });
    }
  }

  const effect = synergy.effect;

  switch (effect.kind) {
    case 'areaStatus':
      checkNumber(issues, `${path}.effect.radius`, effect.radius, { min: 0, exclusiveMin: true });

      if (!isStatusId(effect.status)) {
        issues.push({
          path: `${path}.effect.status`,
          message: `unknown status ${String(effect.status)}`,
        });
      }

      break;
    case 'areaDamage':
      checkNumber(issues, `${path}.effect.radius`, effect.radius, { min: 0, exclusiveMin: true });
      checkNumber(issues, `${path}.effect.damageMultiplier`, effect.damageMultiplier, { min: 0 });

      if (effect.status !== undefined && !isStatusId(effect.status)) {
        issues.push({
          path: `${path}.effect.status`,
          message: `unknown status ${String(effect.status)}`,
        });
      }

      break;
    case 'applyStatus':
      if (!isStatusId(effect.status)) {
        issues.push({
          path: `${path}.effect.status`,
          message: `unknown status ${String(effect.status)}`,
        });
      }

      break;
    case 'spawnPuddle':
      checkNumber(issues, `${path}.effect.radius`, effect.radius, { min: 0, exclusiveMin: true });
      checkNumber(issues, `${path}.effect.duration`, effect.duration, {
        min: 0,
        exclusiveMin: true,
      });
      checkNumber(issues, `${path}.effect.tickInterval`, effect.tickInterval, {
        min: 0,
        exclusiveMin: true,
      });

      if (!isStatusId(effect.status)) {
        issues.push({
          path: `${path}.effect.status`,
          message: `unknown status ${String(effect.status)}`,
        });
      }

      break;
  }
}

function checkUpgrade(issues: ContentIssue[], path: string, upgrade: UpgradeDefinition): void {
  checkText(issues, `${path}.name`, upgrade.name);

  if (!isUpgradeKind(upgrade.kind)) {
    issues.push({ path: `${path}.kind`, message: `unknown upgrade kind ${String(upgrade.kind)}` });
  }

  if (!isRarity(upgrade.rarity)) {
    issues.push({ path: `${path}.rarity`, message: `unknown rarity ${String(upgrade.rarity)}` });
  }

  checkTags(issues, `${path}.tags`, upgrade.tags);
  checkText(issues, `${path}.description`, upgrade.description);

  if (!Array.isArray(upgrade.modifiers)) {
    issues.push({ path: `${path}.modifiers`, message: 'must be an array' });
    return;
  }

  const modifiers: readonly unknown[] = upgrade.modifiers;

  modifiers.forEach((modifier, index) => {
    const itemPath = `${path}.modifiers[${index}]`;

    if (modifier === null || typeof modifier !== 'object') {
      issues.push({ path: itemPath, message: 'must be an object' });
      return;
    }

    checkModifier(issues, itemPath, modifier as StatModifierSpec);
  });

  if (upgrade.effect !== undefined) {
    if (!isMutationEffect(upgrade.effect)) {
      issues.push({
        path: `${path}.effect`,
        message: `unknown mutation effect ${String(upgrade.effect)}`,
      });
    }

    if (upgrade.kind !== 'mutation') {
      issues.push({ path: `${path}.effect`, message: 'only mutations carry an effect' });
    }
  }

  if (upgrade.kind === 'mutation' && upgrade.effect === undefined && modifiers.length === 0) {
    issues.push({
      path: `${path}.modifiers`,
      message: 'a mutation needs modifiers or an effect',
    });
  }
}

function checkExplosion(issues: ContentIssue[], path: string, spec: ExplosionSpec): void {
  checkNumber(issues, `${path}.radius`, spec.radius, { min: 0, exclusiveMin: true });
  checkNumber(issues, `${path}.damageMultiplier`, spec.damageMultiplier, { min: 0 });

  if (spec.status !== undefined && !isStatusId(spec.status)) {
    issues.push({ path: `${path}.status`, message: `unknown status ${String(spec.status)}` });
  }
}

function checkPuddle(issues: ContentIssue[], path: string, spec: PuddleSpec): void {
  checkNumber(issues, `${path}.radius`, spec.radius, { min: 0, exclusiveMin: true });
  checkNumber(issues, `${path}.duration`, spec.duration, { min: 0, exclusiveMin: true });
  checkNumber(issues, `${path}.tickInterval`, spec.tickInterval, {
    min: 0,
    exclusiveMin: true,
  });

  if (!isStatusId(spec.status)) {
    issues.push({ path: `${path}.status`, message: `unknown status ${String(spec.status)}` });
  }
}

/**
 * Check a damaging floor zone (enemy death pools and boss slam hazards).
 *
 * `tickInterval` is validated as positive because a zero interval would make
 * the hazard drain the player in a single frame.
 */
function checkHazard(issues: ContentIssue[], path: string, hazard: HazardSpec): void {
  checkNumber(issues, `${path}.radius`, hazard.radius, { min: 0, exclusiveMin: true });
  checkNumber(issues, `${path}.duration`, hazard.duration, { min: 0, exclusiveMin: true });
  checkNumber(issues, `${path}.tickInterval`, hazard.tickInterval, {
    min: 0,
    exclusiveMin: true,
  });
  checkNumber(issues, `${path}.damage`, hazard.damage, { min: 0 });

  if (typeof hazard.color !== 'string' || !(hazard.color in palette)) {
    issues.push({
      path: `${path}.color`,
      message: `unknown palette colour ${String(hazard.color)}`,
    });
  }
}

function checkOrbit(issues: ContentIssue[], path: string, spec: OrbitSpec): void {
  checkNumber(issues, `${path}.count`, spec.count, { min: 1, integer: true });
  checkNumber(issues, `${path}.radius`, spec.radius, { min: 0, exclusiveMin: true });
  checkNumber(issues, `${path}.angularSpeed`, spec.angularSpeed, { min: 0, exclusiveMin: true });
  checkNumber(issues, `${path}.bladeRadius`, spec.bladeRadius, { min: 0, exclusiveMin: true });
  checkNumber(issues, `${path}.hitInterval`, spec.hitInterval, { min: 0, exclusiveMin: true });
}

function checkSummon(issues: ContentIssue[], path: string, spec: SummonSpec): void {
  checkNumber(issues, `${path}.count`, spec.count, { min: 1, integer: true });
  checkNumber(issues, `${path}.followDistance`, spec.followDistance, { min: 0 });
  checkNumber(issues, `${path}.followSpeed`, spec.followSpeed, { min: 0, exclusiveMin: true });
  checkNumber(issues, `${path}.range`, spec.range, { min: 0, exclusiveMin: true });
  checkNumber(issues, `${path}.fireInterval`, spec.fireInterval, { min: 0, exclusiveMin: true });
  checkNumber(issues, `${path}.projectileSpeed`, spec.projectileSpeed, {
    min: 0,
    exclusiveMin: true,
  });
  checkNumber(issues, `${path}.projectileRadius`, spec.projectileRadius, {
    min: 0,
    exclusiveMin: true,
  });
  checkNumber(issues, `${path}.projectileLifetime`, spec.projectileLifetime, {
    min: 0,
    exclusiveMin: true,
  });
}

function checkProjectileWeapon(
  issues: ContentIssue[],
  path: string,
  weapon: ProjectileWeaponDefinition,
): void {
  checkNumber(issues, `${path}.projectileSpeed`, weapon.projectileSpeed, {
    min: 0,
    exclusiveMin: true,
  });
  checkNumber(issues, `${path}.projectileRadius`, weapon.projectileRadius, {
    min: 0,
    exclusiveMin: true,
  });
  checkNumber(issues, `${path}.projectileLifetime`, weapon.projectileLifetime, {
    min: 0,
    exclusiveMin: true,
  });

  if (weapon.onHitStatus !== undefined && !isStatusId(weapon.onHitStatus)) {
    issues.push({
      path: `${path}.onHitStatus`,
      message: `unknown status ${String(weapon.onHitStatus)}`,
    });
  }

  if (weapon.explosion !== undefined) {
    checkExplosion(issues, `${path}.explosion`, weapon.explosion);
  }

  if (weapon.puddle !== undefined) {
    checkPuddle(issues, `${path}.puddle`, weapon.puddle);
  }
}

function checkChain(issues: ContentIssue[], path: string, spec: ChainSpec): void {
  checkNumber(issues, `${path}.jumpRange`, spec.jumpRange, { min: 0, exclusiveMin: true });
  checkNumber(issues, `${path}.maxTargets`, spec.maxTargets, { min: 1, integer: true });
  checkNumber(issues, `${path}.falloff`, spec.falloff, { min: 0, max: 1 });
}

function checkTrail(issues: ContentIssue[], path: string, spec: TrailSpec): void {
  checkNumber(issues, `${path}.radius`, spec.radius, { min: 0, exclusiveMin: true });
  checkNumber(issues, `${path}.duration`, spec.duration, { min: 0, exclusiveMin: true });
  checkNumber(issues, `${path}.tickInterval`, spec.tickInterval, { min: 0, exclusiveMin: true });
  checkNumber(issues, `${path}.dropInterval`, spec.dropInterval, { min: 0, exclusiveMin: true });
  checkNumber(issues, `${path}.minStepDistance`, spec.minStepDistance, { min: 0 });

  if (!isStatusId(spec.status)) {
    issues.push({ path: `${path}.status`, message: `unknown status ${String(spec.status)}` });
  }
}

function checkAura(issues: ContentIssue[], path: string, spec: AuraSpec): void {
  checkNumber(issues, `${path}.radius`, spec.radius, { min: 0, exclusiveMin: true });
  checkNumber(issues, `${path}.tickInterval`, spec.tickInterval, { min: 0, exclusiveMin: true });

  if (!isStatusId(spec.status)) {
    issues.push({ path: `${path}.status`, message: `unknown status ${String(spec.status)}` });
  }
}

function checkWeapon(issues: ContentIssue[], path: string, weapon: WeaponDefinition): void {
  checkText(issues, `${path}.name`, weapon.name);
  checkText(issues, `${path}.description`, weapon.description);

  if (!isContentTag(weapon.tag)) {
    issues.push({ path: `${path}.tag`, message: `unknown tag ${String(weapon.tag)}` });
  }

  if (typeof weapon.color !== 'string' || !(weapon.color in palette)) {
    issues.push({
      path: `${path}.color`,
      message: `unknown palette colour ${String(weapon.color)}`,
    });
  }

  if (!isWeaponKind(weapon.kind)) {
    issues.push({ path: `${path}.kind`, message: `unknown weapon kind ${String(weapon.kind)}` });
  }

  checkNumber(issues, `${path}.maxLevel`, weapon.maxLevel, { min: 1, max: 5, integer: true });
  checkNumber(issues, `${path}.damageMultiplier`, weapon.damageMultiplier, { min: 0 });
  checkNumber(issues, `${path}.aimRange`, weapon.aimRange, { min: 0, exclusiveMin: true });
  checkNumber(issues, `${path}.cooldownMultiplier`, weapon.cooldownMultiplier, {
    min: 0,
    exclusiveMin: true,
  });

  switch (weapon.kind) {
    case 'projectile':
      checkProjectileWeapon(issues, path, weapon);
      break;
    case 'orbit':
      checkOrbit(issues, `${path}.orbit`, weapon.orbit);
      break;
    case 'summon':
      checkSummon(issues, `${path}.summon`, weapon.summon);
      break;
    case 'chain':
      checkChain(issues, `${path}.chain`, weapon.chain);
      break;
    case 'trail':
      checkTrail(issues, `${path}.trail`, weapon.trail);
      break;
    case 'aura':
      checkAura(issues, `${path}.aura`, weapon.aura);
      break;
  }
}

function checkAttack(
  issues: ContentIssue[],
  path: string,
  attack: EnemyDefinition['attack'],
  enemies: Readonly<Record<string, EnemyDefinition>>,
): void {
  if (attack === undefined) {
    return;
  }

  switch (attack.kind) {
    case 'projectile':
      checkNumber(issues, `${path}.range`, attack.range, { min: 0, exclusiveMin: true });
      checkNumber(issues, `${path}.telegraph`, attack.telegraph, { min: 0, exclusiveMin: true });
      checkNumber(issues, `${path}.cooldown`, attack.cooldown, { min: 0 });
      checkNumber(issues, `${path}.speed`, attack.speed, { min: 0, exclusiveMin: true });
      checkNumber(issues, `${path}.radius`, attack.radius, { min: 0, exclusiveMin: true });
      checkNumber(issues, `${path}.damage`, attack.damage, { min: 0 });
      checkNumber(issues, `${path}.lifetime`, attack.lifetime, { min: 0, exclusiveMin: true });
      break;
    case 'charge':
      checkNumber(issues, `${path}.range`, attack.range, { min: 0, exclusiveMin: true });
      checkNumber(issues, `${path}.telegraph`, attack.telegraph, { min: 0, exclusiveMin: true });
      checkNumber(issues, `${path}.cooldown`, attack.cooldown, { min: 0 });
      checkNumber(issues, `${path}.speed`, attack.speed, { min: 0, exclusiveMin: true });
      checkNumber(issues, `${path}.duration`, attack.duration, { min: 0, exclusiveMin: true });
      break;
    case 'explode':
      checkNumber(issues, `${path}.range`, attack.range, { min: 0, exclusiveMin: true });
      checkNumber(issues, `${path}.telegraph`, attack.telegraph, { min: 0, exclusiveMin: true });
      checkNumber(issues, `${path}.radius`, attack.radius, { min: 0, exclusiveMin: true });
      checkNumber(issues, `${path}.damage`, attack.damage, { min: 0 });
      break;
    case 'blink':
      checkNumber(issues, `${path}.range`, attack.range, { min: 0, exclusiveMin: true });
      checkNumber(issues, `${path}.telegraph`, attack.telegraph, { min: 0, exclusiveMin: true });
      checkNumber(issues, `${path}.cooldown`, attack.cooldown, { min: 0 });
      checkNumber(issues, `${path}.distance`, attack.distance, { min: 0 });
      break;
    case 'slam':
      checkNumber(issues, `${path}.range`, attack.range, { min: 0, exclusiveMin: true });
      checkNumber(issues, `${path}.telegraph`, attack.telegraph, { min: 0, exclusiveMin: true });
      checkNumber(issues, `${path}.cooldown`, attack.cooldown, { min: 0 });
      checkNumber(issues, `${path}.radius`, attack.radius, { min: 0, exclusiveMin: true });
      checkNumber(issues, `${path}.damage`, attack.damage, { min: 0 });
      break;
    case 'hatch':
      checkNumber(issues, `${path}.telegraph`, attack.telegraph, { min: 0, exclusiveMin: true });
      checkNumber(issues, `${path}.count`, attack.count, { min: 1, integer: true });

      if (typeof attack.spawn !== 'string' || enemies[attack.spawn] === undefined) {
        issues.push({
          path: `${path}.spawn`,
          message: `unknown enemy "${String(attack.spawn)}"`,
        });
      } else if (enemies[attack.spawn].role === 'boss') {
        issues.push({ path: `${path}.spawn`, message: 'an egg must not hatch a boss' });
      }
      break;
  }
}

function checkBoss(
  issues: ContentIssue[],
  path: string,
  boss: BossDefinition,
  enemies: Readonly<Record<string, EnemyDefinition>>,
): void {
  checkText(issues, `${path}.title`, boss.title);

  if (!Array.isArray(boss.phases) || boss.phases.length === 0) {
    issues.push({ path: `${path}.phases`, message: 'must list at least one phase' });
    return;
  }

  const phases: readonly unknown[] = boss.phases;
  let previousThreshold = Number.POSITIVE_INFINITY;

  phases.forEach((phase, index) => {
    const itemPath = `${path}.phases[${index}]`;

    if (phase === null || typeof phase !== 'object') {
      issues.push({ path: itemPath, message: 'must be an object' });
      return;
    }

    const phaseDefinition = phase as BossDefinition['phases'][number];

    checkNumber(issues, `${itemPath}.threshold`, phaseDefinition.threshold, {
      min: 0,
      max: 1,
      exclusiveMin: true,
    });
    checkNumber(issues, `${itemPath}.speed`, phaseDefinition.speed, { min: 0 });
    checkNumber(issues, `${itemPath}.actionInterval`, phaseDefinition.actionInterval, {
      min: 0,
      exclusiveMin: true,
    });

    if (phaseDefinition.threshold >= previousThreshold) {
      issues.push({
        path: `${itemPath}.threshold`,
        message: 'phases must be ordered from highest threshold to lowest',
      });
    }

    previousThreshold = phaseDefinition.threshold;

    if (phaseDefinition.slam === null || typeof phaseDefinition.slam !== 'object') {
      issues.push({ path: `${itemPath}.slam`, message: 'must be an object' });
      return;
    }

    if (!Array.isArray(phaseDefinition.actions) || phaseDefinition.actions.length === 0) {
      issues.push({ path: `${itemPath}.actions`, message: 'must list at least one action' });
    } else {
      const actions: readonly unknown[] = phaseDefinition.actions;
      const seen = new Set<string>();

      actions.forEach((action, actionIndex) => {
        if (!isBossAction(action)) {
          issues.push({
            path: `${itemPath}.actions[${actionIndex}]`,
            message: `unknown boss action ${String(action)}`,
          });
          return;
        }

        if (seen.has(action)) {
          issues.push({
            path: `${itemPath}.actions[${actionIndex}]`,
            message: `duplicate action "${action}"`,
          });
        }

        seen.add(action);
      });

      if (seen.has('volley') && phaseDefinition.volley === undefined) {
        issues.push({
          path: `${itemPath}.volley`,
          message: 'is required when the action cycle includes volley',
        });
      }

      if (seen.has('summon') && phaseDefinition.summon === undefined) {
        issues.push({
          path: `${itemPath}.summon`,
          message: 'is required when the action cycle includes summon',
        });
      }

      if (seen.has('mirror') && phaseDefinition.mirror === undefined) {
        issues.push({
          path: `${itemPath}.mirror`,
          message: 'is required when the action cycle includes mirror',
        });
      }
    }

    checkNumber(issues, `${itemPath}.slam.range`, phaseDefinition.slam.range, {
      min: 0,
      exclusiveMin: true,
    });
    checkNumber(issues, `${itemPath}.slam.telegraph`, phaseDefinition.slam.telegraph, {
      min: 0,
      exclusiveMin: true,
    });
    checkNumber(issues, `${itemPath}.slam.radius`, phaseDefinition.slam.radius, {
      min: 0,
      exclusiveMin: true,
    });
    checkNumber(issues, `${itemPath}.slam.damage`, phaseDefinition.slam.damage, { min: 0 });

    if (phaseDefinition.slam.color !== undefined) {
      checkPaletteColor(issues, `${itemPath}.slam.color`, phaseDefinition.slam.color);
    }

    if (phaseDefinition.slam.hazard !== undefined) {
      checkHazard(issues, `${itemPath}.slam.hazard`, phaseDefinition.slam.hazard);
    }

    if (phaseDefinition.volley !== undefined) {
      checkNumber(issues, `${itemPath}.volley.count`, phaseDefinition.volley.count, {
        min: 1,
        integer: true,
      });
      checkNumber(issues, `${itemPath}.volley.speed`, phaseDefinition.volley.speed, {
        min: 0,
        exclusiveMin: true,
      });
      checkNumber(issues, `${itemPath}.volley.radius`, phaseDefinition.volley.radius, {
        min: 0,
        exclusiveMin: true,
      });
      checkNumber(issues, `${itemPath}.volley.damage`, phaseDefinition.volley.damage, { min: 0 });
      checkNumber(issues, `${itemPath}.volley.lifetime`, phaseDefinition.volley.lifetime, {
        min: 0,
        exclusiveMin: true,
      });
      checkNumber(issues, `${itemPath}.volley.telegraph`, phaseDefinition.volley.telegraph, {
        min: 0,
        exclusiveMin: true,
      });

      if (phaseDefinition.volley.color !== undefined) {
        checkPaletteColor(issues, `${itemPath}.volley.color`, phaseDefinition.volley.color);
      }
    }

    if (phaseDefinition.summon !== undefined) {
      checkNumber(issues, `${itemPath}.summon.telegraph`, phaseDefinition.summon.telegraph, {
        min: 0,
        exclusiveMin: true,
      });
      if (
        !Array.isArray(phaseDefinition.summon.summons) ||
        phaseDefinition.summon.summons.length === 0
      ) {
        issues.push({
          path: `${itemPath}.summon.summons`,
          message: 'must list at least one enemy',
        });
      } else {
        const summons: readonly unknown[] = phaseDefinition.summon.summons;

        summons.forEach((summon, summonIndex) => {
          const summonPath = `${itemPath}.summon.summons[${summonIndex}]`;

          if (summon === null || typeof summon !== 'object') {
            issues.push({ path: summonPath, message: 'must be an object' });
            return;
          }

          const summonDefinition = summon as { readonly kind: unknown; readonly count: unknown };

          if (
            typeof summonDefinition.kind !== 'string' ||
            enemies[summonDefinition.kind] === undefined
          ) {
            issues.push({
              path: `${summonPath}.kind`,
              message: `unknown enemy "${String(summonDefinition.kind)}"`,
            });
          }

          checkNumber(issues, `${summonPath}.count`, summonDefinition.count, {
            min: 1,
            integer: true,
          });
        });
      }
    }

    if (phaseDefinition.mirror !== undefined) {
      checkNumber(issues, `${itemPath}.mirror.telegraph`, phaseDefinition.mirror.telegraph, {
        min: 0,
        exclusiveMin: true,
      });
      checkNumber(issues, `${itemPath}.mirror.lifetime`, phaseDefinition.mirror.lifetime, {
        min: 0,
        exclusiveMin: true,
      });
      checkNumber(issues, `${itemPath}.mirror.power`, phaseDefinition.mirror.power, {
        min: 0,
      });
    }
  });
}

function checkEnemy(
  issues: ContentIssue[],
  path: string,
  enemy: EnemyDefinition,
  enemies: Readonly<Record<string, EnemyDefinition>>,
): void {
  checkText(issues, `${path}.name`, enemy.name);

  if (!isEnemyRole(enemy.role)) {
    issues.push({ path: `${path}.role`, message: `unknown enemy role ${String(enemy.role)}` });
  }

  checkNumber(issues, `${path}.hp`, enemy.hp, { min: 0, exclusiveMin: true });
  checkNumber(issues, `${path}.speed`, enemy.speed, { min: 0 });
  checkNumber(issues, `${path}.radius`, enemy.radius, { min: 0, exclusiveMin: true });
  checkNumber(issues, `${path}.contactDamage`, enemy.contactDamage, { min: 0 });

  if (typeof enemy.color !== 'string' || !(enemy.color in palette)) {
    issues.push({
      path: `${path}.color`,
      message: `unknown palette colour ${String(enemy.color)}`,
    });
  }

  if (enemy.shieldReduction !== undefined) {
    checkNumber(issues, `${path}.shieldReduction`, enemy.shieldReduction, {
      min: 0,
      max: 1,
    });
  }

  if (enemy.preferredRange !== undefined) {
    checkNumber(issues, `${path}.preferredRange`, enemy.preferredRange, { min: 0 });
  }

  checkAttack(issues, `${path}.attack`, enemy.attack, enemies);

  if (enemy.deathHazard !== undefined) {
    checkHazard(issues, `${path}.deathHazard`, enemy.deathHazard);
  }

  if (enemy.deathSpawn !== undefined) {
    const spawn = enemy.deathSpawn;

    if (typeof spawn.kind !== 'string' || enemies[spawn.kind] === undefined) {
      issues.push({
        path: `${path}.deathSpawn.kind`,
        message: `unknown enemy "${String(spawn.kind)}"`,
      });
    } else if (enemies[spawn.kind].role === 'boss') {
      issues.push({
        path: `${path}.deathSpawn.kind`,
        message: 'a corpse must not spawn a boss',
      });
    }

    checkNumber(issues, `${path}.deathSpawn.count`, spawn.count, { min: 1, integer: true });
  }

  if (enemy.role === 'boss' && enemy.boss === undefined) {
    issues.push({ path: `${path}.boss`, message: 'is required for the boss role' });
  }

  if (enemy.role !== 'boss' && enemy.boss !== undefined) {
    issues.push({ path: `${path}.boss`, message: 'is only allowed for the boss role' });
  }

  if (enemy.boss !== undefined) {
    checkBoss(issues, `${path}.boss`, enemy.boss, enemies);
  }
}

function checkBiome(
  issues: ContentIssue[],
  path: string,
  biome: BiomeDefinition,
  enemies: Readonly<Record<string, EnemyDefinition>>,
): void {
  checkText(issues, `${path}.name`, biome.name);
  checkText(issues, `${path}.theme`, biome.theme);

  const arena = biome.arena;

  if (arena === null || typeof arena !== 'object') {
    issues.push({ path: `${path}.arena`, message: 'must be an arena style object' });
  } else {
    checkPaletteColor(issues, `${path}.arena.floor`, arena.floor);
    checkPaletteColor(issues, `${path}.arena.grid`, arena.grid);
    checkPaletteColor(issues, `${path}.arena.accent`, arena.accent);

    if (!isArenaPattern(arena.pattern)) {
      issues.push({
        path: `${path}.arena.pattern`,
        message: `unknown arena pattern ${String(arena.pattern)}`,
      });
    }
  }

  if (!Array.isArray(biome.enemyIds)) {
    issues.push({ path: `${path}.enemyIds`, message: 'must be an array of enemy ids' });
  } else {
    const enemyIds: readonly unknown[] = biome.enemyIds;

    if (enemyIds.length === 0) {
      issues.push({ path: `${path}.enemyIds`, message: 'must list at least one enemy' });
    }

    const seen = new Set<string>();

    enemyIds.forEach((enemyId, index) => {
      const itemPath = `${path}.enemyIds[${index}]`;

      if (typeof enemyId !== 'string' || enemyId.trim() === '') {
        issues.push({ path: itemPath, message: 'must be a non-empty enemy id' });
        return;
      }

      if (seen.has(enemyId)) {
        issues.push({ path: itemPath, message: `duplicate enemy "${enemyId}"` });
        return;
      }

      seen.add(enemyId);

      if (enemies[enemyId] === undefined) {
        issues.push({ path: itemPath, message: `unknown enemy "${enemyId}"` });
      }
    });
  }

  if (!Array.isArray(biome.eliteIds)) {
    issues.push({ path: `${path}.eliteIds`, message: 'must be an array of enemy ids' });
  } else {
    const eliteIds: readonly unknown[] = biome.eliteIds;
    const seenElites = new Set<string>();

    eliteIds.forEach((eliteId, index) => {
      const itemPath = `${path}.eliteIds[${index}]`;

      if (typeof eliteId !== 'string' || eliteId.trim() === '') {
        issues.push({ path: itemPath, message: 'must be a non-empty enemy id' });
        return;
      }

      if (seenElites.has(eliteId)) {
        issues.push({ path: itemPath, message: `duplicate elite "${eliteId}"` });
        return;
      }

      seenElites.add(eliteId);

      const elite = enemies[eliteId];

      if (elite === undefined) {
        issues.push({ path: itemPath, message: `unknown enemy "${eliteId}"` });
        return;
      }

      if (elite.role !== 'elite') {
        issues.push({
          path: itemPath,
          message: `enemy "${eliteId}" must have role "elite"`,
        });
      }
    });
  }

  if (biome.bossId === null) {
    return;
  }

  if (typeof biome.bossId !== 'string' || biome.bossId.trim() === '') {
    issues.push({ path: `${path}.bossId`, message: 'must be null or a non-empty enemy id' });
    return;
  }

  const boss = enemies[biome.bossId];

  if (boss === undefined) {
    issues.push({ path: `${path}.bossId`, message: `unknown boss "${biome.bossId}"` });
    return;
  }

  if (boss.role !== 'boss') {
    issues.push({
      path: `${path}.bossId`,
      message: `enemy "${biome.bossId}" must have role "boss"`,
    });
  }
}

/** Signature ability: docs/02 fixes the cooldown range at 12-20 seconds. */
function checkAbility(issues: ContentIssue[], path: string, ability: AbilityDefinition): void {
  checkText(issues, `${path}.name`, ability.name);
  checkText(issues, `${path}.description`, ability.description);
  checkPaletteColor(issues, `${path}.color`, ability.color);
  checkNumber(issues, `${path}.cooldown`, ability.cooldown, { min: 12, max: 20 });

  if (ability.tag !== undefined) {
    if (typeof ability.tag !== 'string' || !isContentTag(ability.tag)) {
      issues.push({ path: `${path}.tag`, message: `unknown tag "${String(ability.tag)}"` });
    }
  }

  switch (ability.kind) {
    case 'pause':
      checkNumber(issues, `${path}.duration`, ability.duration, { min: 0.1 });
      checkNumber(issues, `${path}.timeScale`, ability.timeScale, {
        min: 0.05,
        max: 1,
      });
      return;
    case 'flash':
      checkNumber(issues, `${path}.radius`, ability.radius, { min: 1 });
      checkNumber(issues, `${path}.damageMultiplier`, ability.damageMultiplier, {
        min: 0.01,
      });

      if (typeof ability.status !== 'string' || !isStatusId(ability.status)) {
        issues.push({
          path: `${path}.status`,
          message: `unknown status "${String(ability.status)}"`,
        });
      }

      return;
    case 'raise':
      checkNumber(issues, `${path}.count`, ability.count, { min: 1, max: 8, integer: true });
      checkNumber(issues, `${path}.duration`, ability.duration, { min: 0.1 });
      checkNumber(issues, `${path}.followDistance`, ability.followDistance, { min: 0 });
      checkNumber(issues, `${path}.followSpeed`, ability.followSpeed, { min: 0.01 });
      checkNumber(issues, `${path}.range`, ability.range, { min: 1 });
      checkNumber(issues, `${path}.fireInterval`, ability.fireInterval, { min: 0.01 });
      checkNumber(issues, `${path}.projectileSpeed`, ability.projectileSpeed, { min: 0.01 });
      checkNumber(issues, `${path}.projectileRadius`, ability.projectileRadius, {
        min: 0.01,
      });
      checkNumber(issues, `${path}.projectileLifetime`, ability.projectileLifetime, {
        min: 0.01,
      });
      checkNumber(issues, `${path}.damageMultiplier`, ability.damageMultiplier, {
        min: 0.01,
      });
      return;
    case 'bastion':
      checkNumber(issues, `${path}.shield`, ability.shield, { min: 1 });
      checkNumber(issues, `${path}.duration`, ability.duration, { min: 0.1 });
      checkNumber(issues, `${path}.pulseRadius`, ability.pulseRadius, { min: 0 });
      return;
    default:
      issues.push({
        path: `${path}.kind`,
        message: `unknown ability kind "${String((ability as { kind?: unknown }).kind)}"`,
      });
  }
}

/** Roster entry: its ability, weapon, stat overrides and unlock rule must exist. */
function checkCharacter(
  issues: ContentIssue[],
  path: string,
  character: CharacterDefinition,
  abilities: Readonly<Record<string, AbilityDefinition>>,
  weapons: Readonly<Record<string, WeaponDefinition>>,
  enemies: Readonly<Record<string, EnemyDefinition>>,
): void {
  checkText(issues, `${path}.name`, character.name);
  checkText(issues, `${path}.description`, character.description);
  checkPaletteColor(issues, `${path}.color`, character.color);

  if (abilities[character.abilityId] === undefined) {
    issues.push({
      path: `${path}.abilityId`,
      message: `unknown ability "${String(character.abilityId)}"`,
    });
  }

  if (weapons[character.startingWeaponId] === undefined) {
    issues.push({
      path: `${path}.startingWeaponId`,
      message: `unknown weapon "${String(character.startingWeaponId)}"`,
    });
  }

  for (const [stat, value] of Object.entries(character.statOverrides)) {
    if (!isStatKey(stat)) {
      issues.push({ path: `${path}.statOverrides.${stat}`, message: 'unknown stat' });
      continue;
    }

    checkNumber(issues, `${path}.statOverrides.${stat}`, value, {
      min: 0,
      integer: integerStats.includes(stat),
    });
  }

  const unlock: unknown = character.unlock;

  if (typeof unlock !== 'object' || unlock === null) {
    issues.push({ path: `${path}.unlock`, message: 'must be an unlock rule' });
    return;
  }

  const kind = (unlock as { kind?: unknown }).kind;

  if (kind === 'start') {
    return;
  }

  if (kind === 'boss') {
    const bossId = (unlock as { bossId?: unknown }).bossId;

    if (typeof bossId !== 'string' || bossId.trim() === '') {
      issues.push({ path: `${path}.unlock.bossId`, message: 'must be a non-empty boss id' });
      return;
    }

    const boss = enemies[bossId];

    if (boss === undefined) {
      issues.push({ path: `${path}.unlock.bossId`, message: `unknown boss "${bossId}"` });
      return;
    }

    if (boss.role !== 'boss') {
      issues.push({
        path: `${path}.unlock.bossId`,
        message: `enemy "${bossId}" must have role "boss"`,
      });
    }

    return;
  }

  if (kind === 'memory') {
    checkNumber(issues, `${path}.unlock.cost`, (unlock as { cost?: unknown }).cost, {
      min: 1,
      integer: true,
    });
    return;
  }

  issues.push({ path: `${path}.unlock.kind`, message: `unknown unlock kind "${String(kind)}"` });
}

/** Collect every semantic problem in the content database (empty array = valid). */
export function findContentIssues(database: ContentDatabase = contentDatabase): ContentIssue[] {
  const issues: ContentIssue[] = [];
  const seenIds = new Map<string, string>();

  for (const [key, status] of Object.entries(database.statuses)) {
    checkIdentity(issues, seenIds, 'statuses', key, status.id);
    checkStatus(issues, `statuses.${key}`, status);
  }

  for (const [key, synergy] of Object.entries(database.synergies)) {
    checkIdentity(issues, seenIds, 'synergies', key, synergy.id);
    checkSynergy(issues, `synergies.${key}`, synergy);
  }

  for (const [key, upgrade] of Object.entries(database.upgrades)) {
    checkIdentity(issues, seenIds, 'upgrades', key, upgrade.id);
    checkUpgrade(issues, `upgrades.${key}`, upgrade);
  }

  for (const [key, weapon] of Object.entries(database.weapons)) {
    checkIdentity(issues, seenIds, 'weapons', key, weapon.id);
    checkWeapon(issues, `weapons.${key}`, weapon);
  }

  for (const [key, enemy] of Object.entries(database.enemies)) {
    checkIdentity(issues, seenIds, 'enemies', key, enemy.id);
    checkEnemy(issues, `enemies.${key}`, enemy, database.enemies);
  }

  for (const [key, biome] of Object.entries(database.biomes)) {
    checkIdentity(issues, seenIds, 'biomes', key, biome.id);
    checkBiome(issues, `biomes.${key}`, biome, database.enemies);
  }

  for (const [key, ability] of Object.entries(database.abilities)) {
    checkIdentity(issues, seenIds, 'abilities', key, ability.id);
    checkAbility(issues, `abilities.${key}`, ability);
  }

  for (const [key, character] of Object.entries(database.characters)) {
    checkIdentity(issues, seenIds, 'characters', key, character.id);
    checkCharacter(
      issues,
      `characters.${key}`,
      character,
      database.abilities,
      database.weapons,
      database.enemies,
    );
  }

  return issues;
}

/** Throw with every validation problem; use in tests, tooling or boot checks. */
export function assertContentValid(database: ContentDatabase = contentDatabase): void {
  const issues = findContentIssues(database);

  if (issues.length === 0) {
    return;
  }

  const details = issues.map((issue) => `- ${issue.path}: ${issue.message}`).join('\n');

  throw new Error(`Content database has ${issues.length} issue(s):\n${details}`);
}
