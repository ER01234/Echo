import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Task 6.3 closes the AI journal. These tests keep it closed:
 *
 * - no placeholder lines survive a later edit;
 * - every roadmap task up to 6.2 is traceable in the journal;
 * - the short answer for the questionnaire matches `docs/05` §6 word for word,
 *   so the two documents cannot drift apart.
 *
 * Like the rest of the docs tests this reads files only, with no network.
 */

const projectRoot = process.cwd();
const read = (path: string): string =>
  readFileSync(join(projectRoot, path), 'utf8').replace(/\r\n/g, '\n');

const journal = read('docs/06-ai-log.md');
const roadmap = read('docs/04-roadmap.md');
const submission = read('docs/05-submission.md');

/** Collapse whitespace, unify dashes and quotes, drop a final dot. */
function normalize(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .replace(/[–—]/g, '-')
    .replace(/[«»]/g, '"')
    .replace(/\.\s*$/, '')
    .trim();
}

/** Roadmap rows look like `| 0.1 [P0] | ... |`, so the id is the first cell. */
function roadmapTasks(): string[] {
  return [...roadmap.matchAll(/^\| (\d+)\.(\d+) \[/gm)]
    .filter(([, major, minor]) => Number(major) < 6 || (Number(major) === 6 && Number(minor) <= 2))
    .map(([, major, minor]) => `${major}.${minor}`);
}

describe('AI journal (6.3)', () => {
  it('has no TODO placeholders left', () => {
    expect(journal).not.toMatch(/\bTODO\b/);
    expect(journal).not.toMatch(/указать реально использованные/);
  });

  it('records every roadmap task up to 6.2', () => {
    const tasks = roadmapTasks();

    // 0.1-6.2 is 53 roadmap rows (6 + 9 + 10 + 9 + 7 + 10 + 2); a silently
    // broken regex would make the loop below pass, so the count goes first.
    expect(tasks.length).toBe(53);

    for (const task of tasks) {
      expect(journal, `no journal entry for ${task}`).toContain(`${task} `);
    }
  });

  it('names the real tools and admits there were no art or sound generators', () => {
    const tools = journal.slice(journal.indexOf('## Инструменты'), journal.indexOf('## Журнал'));

    expect(tools).toContain('DeepSeek Harness');
    expect(tools).toContain('DeepSeek 4.1');
    expect(tools).toContain('Генераторы изображений и музыки не использовались');
    expect(tools).toContain('ZzFX');
  });

  it('keeps a questionnaire summary identical to docs/05 section 6', () => {
    const short = /Короткая версия для поля[^«]*«([^»]+)»/.exec(submission)?.[1] ?? '';
    const journalSummary = /## Выжимка для анкеты[\s\S]*?^> (.+)$/m.exec(journal)?.[1] ?? '';

    expect(normalize(short).length).toBeGreaterThan(80);
    expect(normalize(journalSummary)).toBe(normalize(short));
  });

  it('explains the two roadmap tasks that share another row', () => {
    const coverage = journal.slice(journal.indexOf('## Покрытие дорожной карты'));

    expect(coverage).toContain('0.2');
    expect(coverage).toContain('0.5');
    expect(coverage).toContain('deploy.yml');
  });

  it('summarises the mistake log instead of ending with a placeholder', () => {
    const mistakes = journal.slice(journal.indexOf('## Случаи, когда AI ошибся'));

    expect(mistakes).toContain('Итог:');
    expect(mistakes).not.toMatch(/^- TODO$/m);
  });
});
