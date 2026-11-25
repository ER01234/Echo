import type { MetaBranchId } from './meta-tree';
import type { PaletteColor } from './palette';

/**
 * Copy and layout for the meta-tree screen (task 3.7).
 *
 * Sizes are game pixels at the 1280x720 design resolution. Colours come from
 * `palette.ts`; each branch has its own accent so the four columns read as
 * separate paths.
 */
export const metaTreeUi = {
  title: 'ДЕРЕВО',
  subtitle: 'ПОСТОЯННЫЕ УЛУЧШЕНИЯ',
  shardsLabel: 'ОСКОЛКИ',
  ownedLabel: 'КУПЛЕНО',
  lockedLabel: 'ЗАКРЫТО',
  costLabel: 'ЦЕНА',
  buyLabel: 'КУПИТЬ ЗА',
  expensiveLabel: 'НЕ ХВАТАЕТ',
  hint: 'КЛИК — КУПИТЬ · 1–4 — СЛЕДУЮЩИЙ УЗЕЛ ВЕТКИ · R — В ХАБ',
  boughtMessage: 'КУПЛЕНО',
  noShardsMessage: 'НЕ ХВАТАЕТ ОСКОЛКОВ',
  lockedMessage: 'СНАЧАЛА КУПИТЕ ПРЕДЫДУЩИЙ УЗЕЛ',
  branchDoneMessage: 'ВЕТКА ИЗУЧЕНА',
  storageFailedMessage: 'ХРАНИЛИЩЕ НЕДОСТУПНО — ПОКУПКА НЕ СОХРАНЕНА',
  separator: ' · ',
  branchColors: {
    survival: 'heal',
    arsenal: 'fire',
    echo: 'echo',
    luck: 'shard',
  } as const satisfies Record<MetaBranchId, PaletteColor>,
  sizes: {
    title: 26,
    subtitle: 12,
    branch: 12,
    nodeTitle: 12,
    nodeBody: 10,
    nodeFooter: 10,
    shards: 18,
    hint: 11,
    message: 12,
  },
  /** Scene layout in game pixels at the 1280x720 design resolution. */
  layout: {
    titleX: 64,
    titleY: 42,
    subtitleX: 64,
    subtitleY: 80,
    shardsX: 1216,
    shardsY: 42,
    dividerLeft: 64,
    dividerRight: 1216,
    dividerY: 108,
    columnsLeft: 64,
    columnWidth: 276,
    columnGap: 12,
    branchHeaderY: 132,
    nodeTop: 158,
    nodeHeight: 140,
    nodeGap: 22,
    padding: 16,
    nodeTitleOffset: 18,
    nodeBodyOffset: 44,
    nodeFooterOffset: 14,
    hintY: 652,
    messageY: 690,
  },
} as const;

export type MetaTreeUi = typeof metaTreeUi;
