import Phaser from 'phaser';
import type { EffectsSettings } from '../data/effect-settings';
import { effectsConfig, formatDamageNumber, planWorldEvent } from '../data/effects';
import type { DamageNumberSpec, ParticleBurst, ShakeSpec } from '../data/effects';
import { palette } from '../data/palette';
import { uiFont } from '../data/typography';
import type { WorldEvent } from '../sim/events';

/**
 * Pooled combat feedback (task 5.2): particle sparks, floating damage numbers
 * and camera shake.
 *
 * Everything is created once in the scene and then reused. The pure planner in
 * `data/effects.ts` decides how much to spawn; this class only enforces the
 * budgets (`maxPerFrame`, pool sizes) and animates the slots. A busy tick cannot
 * allocate objects or flood the arena, which is what keeps the 150-enemy arena
 * at 60 FPS.
 */

interface ParticleSlot {
  readonly circle: Phaser.GameObjects.Arc;
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
}

interface NumberSlot {
  readonly text: Phaser.GameObjects.Text;
  active: boolean;
  baseY: number;
  life: number;
  maxLife: number;
}

function toColor(css: string): number {
  return Phaser.Display.Color.HexStringToColor(css).color;
}

const MAX_STEP_SECONDS = 0.05;

export class CombatEffects {
  private settings: EffectsSettings;
  private readonly camera: Phaser.Cameras.Scene2D.Camera;
  private readonly particles: ParticleSlot[] = [];
  private readonly numbers: NumberSlot[] = [];
  private particleCursor = 0;
  private numberCursor = 0;
  private particleBudget = 0;
  private numberBudget = 0;
  private lastShakeAt = -Infinity;
  private lastShakeIntensity = 0;

  constructor(
    scene: Phaser.Scene,
    camera: Phaser.Cameras.Scene2D.Camera,
    settings: EffectsSettings,
  ) {
    this.camera = camera;
    this.settings = { ...settings };

    for (let index = 0; index < effectsConfig.particles.poolSize; index += 1) {
      const circle = scene.add
        .circle(0, 0, 1, toColor(palette.steel), 1)
        .setDepth(effectsConfig.particles.depth)
        .setVisible(false);

      this.particles.push({
        circle,
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 0,
        size: 1,
      });
    }

    for (let index = 0; index < effectsConfig.numbers.poolSize; index += 1) {
      const text = scene.add
        .text(0, 0, '', {
          fontFamily: uiFont.stack,
          fontSize: `${effectsConfig.numbers.fontSize}px`,
          color: palette.text,
        })
        .setOrigin(0.5)
        .setDepth(effectsConfig.numbers.depth)
        .setVisible(false);

      this.numbers.push({ text, active: false, baseY: 0, life: 0, maxLife: 0 });
    }
  }

  /** Apply a new copy of the effect switches (screen shake, damage numbers). */
  setSettings(settings: EffectsSettings): void {
    this.settings = { ...settings };
  }

  /** Reset the per-frame spawn budgets; called once before draining events. */
  beginFrame(): void {
    this.particleBudget = effectsConfig.particles.maxPerFrame;
    this.numberBudget = effectsConfig.numbers.maxPerFrame;
  }

  /** Turn one simulation event into sparks, a number and/or camera shake. */
  handleEvent(event: WorldEvent, timeMs: number): void {
    const plan = planWorldEvent(event);

    if (plan.particles !== null) {
      this.spawnParticles(plan.particles, event.x, event.y);
    }

    if (this.settings.damageNumbers && plan.damageNumber !== null) {
      this.spawnNumber(plan.damageNumber, event.x, event.y);
    }

    if (this.settings.screenShake && plan.shake !== null) {
      this.shake(plan.shake, timeMs);
    }
  }

  /** Animate every active slot. `deltaMs` comes straight from the scene. */
  update(deltaMs: number): void {
    const dt = Math.min(MAX_STEP_SECONDS, Math.max(0, deltaMs / 1000));

    if (dt === 0) {
      return;
    }

    const drag = Math.max(0, 1 - effectsConfig.particles.dragPerSecond * dt);

    for (const particle of this.particles) {
      if (!particle.active) {
        continue;
      }

      particle.life -= dt;

      if (particle.life <= 0) {
        particle.active = false;
        particle.circle.setVisible(false);
        continue;
      }

      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= drag;
      particle.vy *= drag;

      const ratio = particle.life / particle.maxLife;

      particle.circle
        .setPosition(particle.x, particle.y)
        .setRadius(particle.size * (0.55 + ratio * 0.45))
        .setAlpha(0.25 + ratio * 0.75);
    }

    for (const slot of this.numbers) {
      if (!slot.active) {
        continue;
      }

      slot.life -= dt;

      if (slot.life <= 0) {
        slot.active = false;
        slot.text.setVisible(false);
        continue;
      }

      const progress = 1 - slot.life / slot.maxLife;

      slot.text
        .setY(slot.baseY - effectsConfig.numbers.risePx * progress)
        .setAlpha(Math.min(1, (slot.life / slot.maxLife) * 1.6));
    }
  }

  get activeParticles(): number {
    return this.particles.filter((particle) => particle.active).length;
  }

  get activeNumbers(): number {
    return this.numbers.filter((slot) => slot.active).length;
  }

  destroy(): void {
    for (const particle of this.particles) {
      particle.circle.destroy();
    }

    for (const slot of this.numbers) {
      slot.text.destroy();
    }

    this.particles.length = 0;
    this.numbers.length = 0;
  }

  private spawnParticles(burst: ParticleBurst, x: number, y: number): void {
    for (let spawned = 0; spawned < burst.count; spawned += 1) {
      if (this.particleBudget <= 0) {
        return;
      }

      const slot = this.particles[this.particleCursor];

      if (slot === undefined) {
        return;
      }

      this.particleCursor = (this.particleCursor + 1) % this.particles.length;
      this.particleBudget -= 1;

      const angle = Math.random() * Math.PI * 2;
      const speed = burst.speedMin + Math.random() * (burst.speedMax - burst.speedMin);
      const offset = 4 + Math.random() * 8;

      slot.active = true;
      slot.x = x + (Math.random() - 0.5) * offset;
      slot.y = y + (Math.random() - 0.5) * offset;
      slot.vx = Math.cos(angle) * speed;
      slot.vy = Math.sin(angle) * speed;
      slot.maxLife = burst.lifeSeconds * (0.75 + Math.random() * 0.5);
      slot.life = slot.maxLife;
      slot.size = burst.sizeMin + Math.random() * (burst.sizeMax - burst.sizeMin);
      slot.circle
        .setPosition(slot.x, slot.y)
        .setRadius(slot.size)
        .setFillStyle(toColor(palette[burst.color]), 1)
        .setAlpha(1)
        .setVisible(true);
    }
  }

  private spawnNumber(spec: DamageNumberSpec, x: number, y: number): void {
    if (this.numberBudget <= 0) {
      return;
    }

    const slot = this.numbers[this.numberCursor];

    if (slot === undefined) {
      return;
    }

    const label = formatDamageNumber(spec.amount);

    if (label.length === 0) {
      return;
    }

    const config = effectsConfig.numbers;

    this.numberCursor = (this.numberCursor + 1) % this.numbers.length;
    this.numberBudget -= 1;
    slot.active = true;
    slot.maxLife = config.lifetimeSeconds;
    slot.life = config.lifetimeSeconds;
    slot.baseY = y - 10;
    slot.text
      .setText(label)
      .setColor(palette[spec.color])
      .setFontSize(spec.big ? config.bigFontSize : config.fontSize)
      .setPosition(x + (Math.random() - 0.5) * 14, slot.baseY)
      .setAlpha(1)
      .setVisible(true);
  }

  private shake(spec: ShakeSpec, timeMs: number): void {
    const elapsed = timeMs - this.lastShakeAt;

    if (elapsed < effectsConfig.shake.minIntervalMs && spec.intensity <= this.lastShakeIntensity) {
      return;
    }

    this.lastShakeAt = timeMs;
    this.lastShakeIntensity = spec.intensity;
    this.camera.shake(spec.durationMs, spec.intensity, true);
  }
}
