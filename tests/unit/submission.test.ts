import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Task 6.2: the questionnaire texts in `docs/05-submission.md` are the single
 * source for the landing page. The plan table and the commercial reasoning are
 * printed in both places, so this test compares them word for word (whitespace
 * and dash style aside) and fails when one side is edited without the other.
 *
 * It also guards the answers themselves: no leftover TODO placeholders and no
 * claim about a playtest that never happened (task 5.7 was skipped).
 */

const projectRoot = process.cwd();
const submission = readFileSync(join(projectRoot, 'docs/05-submission.md'), 'utf8').replace(
  /\r\n/g,
  '\n',
);
const page = readFileSync(join(projectRoot, 'public/landing/index.html'), 'utf8').replace(
  /\r\n/g,
  '\n',
);

/** Strip markup, unify quotes and dashes, collapse spaces, drop a final dot. */
function normalize(text: string): string {
  return text
    .replace(/<[^>]+>/g, ' ')
    .replace(/\*\*/g, '')
    .replace(/[«»]/g, '"')
    .replace(/[–—−]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/\.\s*$/, '')
    .trim();
}

function section(markdown: string, heading: string, nextHeading: string): string {
  const start = markdown.indexOf(heading);
  const end = markdown.indexOf(nextHeading, start + heading.length);

  if (start < 0) {
    throw new Error(`heading not found: ${heading}`);
  }

  return markdown.slice(start + heading.length, end < 0 ? undefined : end);
}

function docPlan(): Map<string, string> {
  const rows = [...section(submission, '## 5.', '## 6.').matchAll(/^\| (\d) \| (.+) \|$/gm)];

  return new Map(rows.map((row) => [row[1], normalize(row[2])]));
}

function pagePlan(): Map<string, string> {
  const block = page.slice(
    page.indexOf('aria-labelledby="plan-title"'),
    page.indexOf('aria-labelledby="market-title"'),
  );
  const cells = [...block.matchAll(/<td>(\d)<\/td>\s*<td>([\s\S]*?)<\/td>/g)];

  return new Map(cells.map((cell) => [cell[1], normalize(cell[2])]));
}

function docCommerce(): { lead: string; body: string }[] {
  const text = section(submission, '## 3.', '## 4.');

  return text
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => /^\*\*[^*]+\*\*/.test(paragraph))
    .map((paragraph) => {
      const [, lead = '', body = ''] = /^\*\*(.+?)\*\*\s*([\s\S]*)$/.exec(paragraph) ?? [];

      return { lead: normalize(lead), body: normalize(body) };
    });
}

function pageCommerce(): { lead: string; body: string }[] {
  const block = page.slice(
    page.indexOf('aria-labelledby="market-title"'),
    page.indexOf('aria-labelledby="tech-title"'),
  );

  return [...block.matchAll(/<li>\s*<b>(.+?)<\/b>([\s\S]*?)<\/li>/g)].map((item) => ({
    lead: normalize(item[1]),
    body: normalize(item[2]),
  }));
}

describe('submission texts (6.2)', () => {
  it('fills every questionnaire field without TODO placeholders', () => {
    const answers = section(submission, '## 2.', '## 3.');

    for (const field of [
      'Название игры',
      'Жанр',
      'Движок / технология',
      'Идея и коммерческий потенциал',
      'Доступный контент, минут',
      'Полная версия, месяцев',
      'Ссылка на прототип',
      'Ссылка на ванпейджер',
      'Ссылка на код',
      'AI-инструменты',
      'Как использовал AI',
    ]) {
      expect(answers, `missing field: ${field}`).toContain(`| ${field} |`);
    }

    for (const placeholder of ['TODO', 'уточнить', 'указать', '...', '…']) {
      expect(answers.toLowerCase(), `placeholder left: ${placeholder}`).not.toContain(
        placeholder.toLowerCase(),
      );
    }
  });

  it('lists the real links and tools in the answers', () => {
    const answers = section(submission, '## 2.', '## 3.');

    for (const url of [
      'https://er01234.github.io/Echo/',
      'https://er01234.github.io/Echo/landing/',
      'https://github.com/ER01234/Echo',
    ]) {
      expect(answers).toContain(url);
    }

    expect(answers).toContain('DeepSeek Harness');
    expect(answers).toContain('DeepSeek 4.1');
    expect(answers).toContain('ZzFX');
    expect(answers).toContain('Phaser');
  });

  it('prints the same six-month plan as the landing page', () => {
    const doc = docPlan();
    const landing = pagePlan();

    expect([...doc.keys()]).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(landing.size).toBe(6);

    for (const [month, result] of doc) {
      expect(landing.get(month), `month ${month} differs on the landing page`).toBe(result);
    }
  });

  it('prints the same commercial reasoning as the landing page', () => {
    const doc = docCommerce();
    const landing = pageCommerce();

    expect(doc).toHaveLength(4);
    expect(landing).toHaveLength(4);

    for (const [index, item] of doc.entries()) {
      expect(landing[index], `commercial point ${item.lead} differs on the landing page`).toEqual(
        item,
      );
    }
  });

  it('keeps the team and the cut list in both places', () => {
    const planSection = section(submission, '## 5.', '## 6.');
    const team = /^Команда: .+$/m.exec(planSection)?.[0] ?? '';
    const cut = /^\*\*Что режем при задержке:\*\* .+$/m.exec(planSection)?.[0] ?? '';
    const landingText = normalize(
      page.slice(
        page.indexOf('aria-labelledby="plan-title"'),
        page.indexOf('aria-labelledby="market-title"'),
      ),
    );

    expect(team.length).toBeGreaterThan(20);
    expect(cut.length).toBeGreaterThan(20);
    expect(landingText).toContain(normalize(team));
    expect(landingText).toContain(normalize(cut));
  });

  it('describes the AI use with real assets and admits the missing playtest', () => {
    const answer = section(submission, '## 6.', '\n---\n');

    expect(answer).toContain('DeepSeek Harness');
    expect(answer).toContain('ZzFX');
    expect(answer).toContain('Phaser Graphics');
    expect(answer).toContain('Живой плейтест не проводился');
    expect(answer).not.toContain('Арт: ...');
    expect(answer).not.toContain('Звук: ...');
  });
});
