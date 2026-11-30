import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const simDir = join(process.cwd(), 'src/sim');
const simSources = readdirSync(simDir).filter((file) => file.endsWith('.ts'));

const forbiddenPatterns: ReadonlyArray<{ pattern: RegExp; reason: string }> = [
  { pattern: /from ['"]phaser['"]/, reason: 'imports Phaser' },
  { pattern: /Math\.random/, reason: 'uses Math.random' },
  { pattern: /Date\.now/, reason: 'reads Date.now' },
  { pattern: /performance\.now/, reason: 'reads the clock' },
  { pattern: /\bwindow\./, reason: 'touches the DOM' },
  { pattern: /\bdocument\./, reason: 'touches the DOM' },
  { pattern: /\blocalStorage\b/, reason: 'touches storage' },
  { pattern: /\bfetch\(/, reason: 'does network I/O' },
];

describe('sim layer purity', () => {
  it('ships exactly the expected pure modules', () => {
    expect([...simSources].sort()).toEqual([
      'ability.ts',
      'boss.ts',
      'bot.ts',
      'choice.ts',
      'damage.ts',
      'echo.ts',
      'effects.ts',
      'enemy-projectile.ts',
      'enemy.ts',
      'entity.ts',
      'events.ts',
      'fireball.ts',
      'grid.ts',
      'hazard.ts',
      'input.ts',
      'mirror.ts',
      'mutations.ts',
      'pickup.ts',
      'player.ts',
      'portal.ts',
      'projectile.ts',
      'puddle.ts',
      'resonance.ts',
      'rng.ts',
      'room.ts',
      'run.ts',
      'stat-block.ts',
      'status.ts',
      'summon.ts',
      'synergy.ts',
      'tags.ts',
      'triggers.ts',
      'upgrade.ts',
      'weapon-state.ts',
      'weapon.ts',
      'world.ts',
    ]);
  });

  it('never depends on Phaser, the clock, the DOM, storage or the network', () => {
    for (const file of simSources) {
      const source = readFileSync(join(simDir, file), 'utf8');

      for (const { pattern, reason } of forbiddenPatterns) {
        expect(pattern.test(source), `${file} ${reason}`).toBe(false);
      }
    }
  });
});
