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
      'damage.ts',
      'enemy.ts',
      'entity.ts',
      'grid.ts',
      'input.ts',
      'pickup.ts',
      'player.ts',
      'projectile.ts',
      'rng.ts',
      'room.ts',
      'stat-block.ts',
      'status.ts',
      'tags.ts',
      'triggers.ts',
      'upgrade.ts',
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
