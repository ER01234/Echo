/**
 * Achievements (task 4.6; docs/02-game-design.md, section 8).
 *
 * docs/02 says Memory is earned "за первое убийство босса и достижения". The
 * boss part shipped in 4.4; this registry declares the ten run achievements and
 * what each of them pays. Conditions are plain data evaluated by
 * `meta/achievements.ts`, so the save layer never has to know game rules.
 */

export const achievementIds = [
  'firstStep',
  'firstBoss',
  'deepRoots',
  'spireFalls',
  'fullArsenal',
  'builtDifferent',
  'doubleMutation',
  'echoAlly',
  'resonance',
  'treasureHunter',
] as const;

export type AchievementId = (typeof achievementIds)[number];

/**
 * When an achievement is earned.
 *
 * `runs` counts finished runs, including the one being paid, which is how the
 * "first run" achievement reaches one on the very first payout. Everything else
 * is a property of the run summary the combat scene hands over.
 */
export type AchievementCondition =
  | { readonly kind: 'runs'; readonly count: number }
  | { readonly kind: 'bossesDefeated'; readonly count: number }
  | { readonly kind: 'roomReached'; readonly roomIndex: number }
  | { readonly kind: 'victory' }
  | { readonly kind: 'weapons'; readonly count: number }
  | { readonly kind: 'upgrades'; readonly count: number }
  | { readonly kind: 'mutations'; readonly count: number }
  | { readonly kind: 'withEcho' }
  | { readonly kind: 'resonance' }
  | { readonly kind: 'shards'; readonly count: number };

export interface AchievementDefinition {
  readonly id: AchievementId;
  readonly name: string;
  /** One line for the archive card. */
  readonly description: string;
  /** Memory paid once, on unlock. */
  readonly memory: number;
  readonly condition: AchievementCondition;
}

export const achievementDefinitions = {
  firstStep: {
    id: 'firstStep',
    name: 'ПЕРВЫЙ СЛЕД',
    description: 'ЗАВЕРШИ ПЕРВЫЙ ЗАБЕГ',
    memory: 1,
    condition: { kind: 'runs', count: 1 },
  },
  firstBoss: {
    id: 'firstBoss',
    name: 'ПЕРВЫЙ БОСС',
    description: 'УБЕЙ ПЕРВОГО БОССА',
    memory: 1,
    condition: { kind: 'bossesDefeated', count: 1 },
  },
  deepRoots: {
    id: 'deepRoots',
    name: 'ГЛУБЖЕ РУИН',
    description: 'ДОЙДИ ДО 5-Й КОМНАТЫ',
    memory: 1,
    condition: { kind: 'roomReached', roomIndex: 4 },
  },
  spireFalls: {
    id: 'spireFalls',
    name: 'ШПИЛЬ ПАЛ',
    description: 'ПОБЕДИ В ЗАБЕГЕ',
    memory: 1,
    condition: { kind: 'victory' },
  },
  fullArsenal: {
    id: 'fullArsenal',
    name: 'ПОЛНЫЙ АРСЕНАЛ',
    description: 'СОБЕРИ 4 ОРУЖИЯ',
    memory: 1,
    condition: { kind: 'weapons', count: 4 },
  },
  builtDifferent: {
    id: 'builtDifferent',
    name: 'СОБРАННЫЙ БИЛД',
    description: 'СОБЕРИ 10 УЛУЧШЕНИЙ',
    memory: 1,
    condition: { kind: 'upgrades', count: 10 },
  },
  doubleMutation: {
    id: 'doubleMutation',
    name: 'ДВОЙНАЯ МУТАЦИЯ',
    description: 'ВОЗЬМИ 2 МУТАЦИИ ЗА ЗАБЕГ',
    memory: 1,
    condition: { kind: 'mutations', count: 2 },
  },
  echoAlly: {
    id: 'echoAlly',
    name: 'СОЮЗНИК',
    description: 'СЫГРАЙ ЗАБЕГ С ЭХО',
    memory: 1,
    condition: { kind: 'withEcho' },
  },
  resonance: {
    id: 'resonance',
    name: 'РЕЗОНАНС',
    description: 'АКТИВИРУЙ РЕЗОНАНС',
    memory: 1,
    condition: { kind: 'resonance' },
  },
  treasureHunter: {
    id: 'treasureHunter',
    name: 'КЛАДОИСКАТЕЛЬ',
    description: 'СОБЕРИ 150 ОСКОЛКОВ ЗА ЗАБЕГ',
    memory: 1,
    condition: { kind: 'shards', count: 150 },
  },
} as const satisfies Record<AchievementId, AchievementDefinition>;

/** Registry order, used by the archive and by the payout. */
export const achievementList: readonly AchievementDefinition[] = achievementIds.map(
  (id) => achievementDefinitions[id],
);

export function isAchievementId(value: unknown): value is AchievementId {
  return typeof value === 'string' && Object.hasOwn(achievementDefinitions, value);
}
