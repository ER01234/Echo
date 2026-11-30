import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { achievementIds } from '../../src/data/achievements';
import { biomeDefinitions, biomeOrder } from '../../src/data/biomes';
import { characterIds } from '../../src/data/characters';
import { metaNodes } from '../../src/data/meta-tree';
import { synergyDefinitions } from '../../src/data/synergies';
import { upgradesOfKind } from '../../src/data/upgrades';
import { weaponDefinitions } from '../../src/data/weapons';
import { runStructure } from '../../src/sim/run';

/**
 * The one-pager from task 6.1 is plain static HTML in `public/landing/`, so
 * nothing type-checks its copy. These tests keep the page honest: every count it
 * prints is compared with the live content registries, every local asset it
 * references must exist, and the page may not claim a playtest that never
 * happened (task 5.7 was skipped).
 */

const projectRoot = process.cwd();
const pageDir = join(projectRoot, 'public/landing');
const html = readFileSync(join(pageDir, 'index.html'), 'utf8');
const css = readFileSync(join(pageDir, 'style.css'), 'utf8');

/** Counts printed on the page, each compared against the game data. */
const facts: Readonly<Record<string, number>> = {
  biomes: biomeOrder.length,
  rooms: runStructure.totalRooms,
  bosses: biomeOrder.filter((id) => biomeDefinitions[id].bossId !== null).length,
  enemies: new Set(biomeOrder.flatMap((id) => biomeDefinitions[id].enemyIds)).size,
  elites: new Set(biomeOrder.flatMap((id) => biomeDefinitions[id].eliteIds)).size,
  weapons: Object.keys(weaponDefinitions).length,
  passives: upgradesOfKind('passive').length,
  synergies: Object.keys(synergyDefinitions).length,
  mutations: upgradesOfKind('mutation').length,
  characters: characterIds.length,
  metaNodes: metaNodes.length,
  achievements: achievementIds.length,
};

function factValue(key: string): string | null {
  const match = new RegExp(`data-fact="${key}"\\s*>\\s*(\\d+)`).exec(html);

  return match === null ? null : match[1];
}

describe('landing page (6.1)', () => {
  it('ships the page, its stylesheet, the stills and both GIFs', () => {
    for (const file of [
      'index.html',
      'style.css',
      'hub.png',
      'combat.png',
      'portals.png',
      'choice.png',
      'combat.gif',
      'echo-birth.gif',
    ]) {
      expect(existsSync(join(pageDir, file)), `${file} is missing`).toBe(true);
    }
  });

  it('states content counts that match the game registries', () => {
    for (const [key, expected] of Object.entries(facts)) {
      expect(factValue(key), `${key} is not on the page`).toBe(String(expected));
    }
  });

  it('prints every count once, so the page cannot disagree with itself', () => {
    for (const key of Object.keys(facts)) {
      const occurrences = html.split(`data-fact="${key}"`).length - 1;

      expect(occurrences, `${key} appears ${occurrences} times`).toBe(1);
    }
  });

  it('covers every block the submission template asks for', () => {
    for (const heading of [
      'Идея в трёх строках',
      'Что делает игрок',
      'Чем выделяется',
      'Почему интересно',
      'Что есть в прототипе',
      'План на 6 месяцев',
      'Коммерческий потенциал',
      'Технологии и AI',
      'Ссылки',
    ]) {
      expect(html, `missing block: ${heading}`).toContain(heading);
    }

    expect(html).toContain('Каждая смерть становится союзником');
  });

  it('links the playable build and the repository', () => {
    expect(html).toContain('href="../"');
    expect(html).toContain('href="https://github.com/ER01234/Echo"');
  });

  it('references only local assets that exist on disk', () => {
    const sources = [...html.matchAll(/src="([^"]+)"/g)].map((match) => match[1]);
    const local = sources.filter((source) => !source.startsWith('http'));

    expect(local.length).toBeGreaterThanOrEqual(6);

    for (const source of local) {
      expect(source.startsWith('./'), `${source} must be relative`).toBe(true);
      expect(existsSync(join(pageDir, source.slice(2))), `${source} is missing`).toBe(true);
    }

    expect(sources.every((source) => !source.startsWith('http'))).toBe(true);
    expect(css).not.toMatch(/url\(\s*['"]?https?:/);
    expect(html).not.toMatch(/https?:\/\/[^"' ]*\.(png|gif|jpe?g|ttf|woff2?)/i);
  });

  it('uses the bundled OFL font, not a CDN copy', () => {
    expect(css).toContain("font-family: 'Press Start 2P'");
    expect(css).toContain('../fonts/PressStart2P-Regular.ttf');
    expect(existsSync(join(projectRoot, 'public/fonts/PressStart2P-Regular.ttf'))).toBe(true);
    expect(existsSync(join(projectRoot, 'public/fonts/PressStart2P-OFL.txt'))).toBe(true);
  });

  it('admits that no external playtest happened', () => {
    expect(html).toContain('Внешний плейтест не проводился');
    expect(html).not.toMatch(/тестер|по отзывам игроков|игроки отметили|плейтест показал/i);
  });

  it('is a self-contained Russian page', () => {
    expect(html).toContain('<html lang="ru">');
    expect(html).toContain('<title>ECHO');
    expect(html).toContain('name="description"');
  });
});
