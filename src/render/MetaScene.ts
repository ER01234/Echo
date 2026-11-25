import Phaser from 'phaser';
import {
  metaBranchLabels,
  nodesOfBranch,
  type MetaBranchId,
  type MetaNodeDefinition,
} from '../data/meta-tree';
import { metaTreeUi } from '../data/meta-tree-ui';
import { palette } from '../data/palette';
import { SceneKey } from '../data/scenes';
import type { SaveData } from '../data/save';
import { uiFont } from '../data/typography';
import { loadSave, writeSave } from '../meta/save';
import type { SaveStorage } from '../meta/save';
import { createLocalStorageSaveStorage } from '../meta/storage';
import { buyNode, metaBranchOrder, nextNodeInBranch, nodeState } from '../meta/tree';
import type { MetaNodeState } from '../meta/tree';

interface NodeCard {
  readonly node: MetaNodeDefinition;
  readonly frame: Phaser.GameObjects.Rectangle;
  readonly footer: Phaser.GameObjects.Text;
  readonly accent: number;
}

interface BranchHeader {
  readonly branch: MetaBranchId;
  readonly text: Phaser.GameObjects.Text;
}

function toColor(css: string): number {
  return Phaser.Display.Color.HexStringToColor(css).color;
}

/**
 * Meta-tree screen (task 3.7).
 *
 * docs/02 section 8: four branches of five nodes; the prototype ships three per
 * branch (twelve of the twenty planned) because task 4.5 fills the rest. The
 * screen is read-and-buy only: all rules live in `meta/tree.ts`, and every
 * purchase is written to the save immediately, which is the task's DoD.
 */
export class MetaScene extends Phaser.Scene {
  private storage!: SaveStorage;
  private save!: SaveData;
  private shardsText!: Phaser.GameObjects.Text;
  private messageText!: Phaser.GameObjects.Text;
  private messageTween: Phaser.Tweens.Tween | null = null;
  private cards: NodeCard[] = [];
  private branchHeaders: BranchHeader[] = [];
  private branchKeys: Phaser.Input.Keyboard.Key[] = [];
  private backKeys: Phaser.Input.Keyboard.Key[] = [];

  constructor() {
    super({ key: SceneKey.Meta });
  }

  create(): void {
    this.storage = createLocalStorageSaveStorage();
    this.save = loadSave(this.storage).save;
    this.cards = [];
    this.branchHeaders = [];

    this.cameras.main.setBackgroundColor(palette.bg);
    this.createHeader();
    this.createColumns();
    this.bindKeys();
    this.renderState();
  }

  override update(): void {
    this.branchKeys.forEach((key, index) => {
      if (Phaser.Input.Keyboard.JustDown(key)) {
        this.buyNextInBranch(metaBranchOrder[index]);
      }
    });

    if (this.backKeys.some((key) => Phaser.Input.Keyboard.JustDown(key))) {
      this.scene.start(SceneKey.Hub, {});
    }
  }

  private text(
    x: number,
    y: number,
    value: string,
    size: number,
    color: string,
  ): Phaser.GameObjects.Text {
    return this.add.text(x, y, value, { fontFamily: uiFont.stack, fontSize: `${size}px`, color });
  }

  private createHeader(): void {
    const { layout, sizes } = metaTreeUi;

    this.text(layout.titleX, layout.titleY, metaTreeUi.title, sizes.title, palette.echo);
    this.text(
      layout.subtitleX,
      layout.subtitleY,
      metaTreeUi.subtitle,
      sizes.subtitle,
      palette.muted,
    );

    this.shardsText = this.text(
      layout.shardsX,
      layout.shardsY,
      '',
      sizes.shards,
      palette.shard,
    ).setOrigin(1, 0);

    const divider = this.add.graphics();

    divider.lineStyle(1, toColor(palette.line), 0.8);
    divider.lineBetween(layout.dividerLeft, layout.dividerY, layout.dividerRight, layout.dividerY);

    this.text(
      this.scale.width / 2,
      layout.hintY,
      metaTreeUi.hint,
      sizes.hint,
      palette.muted,
    ).setOrigin(0.5);

    this.messageText = this.text(
      this.scale.width / 2,
      layout.messageY,
      '',
      sizes.message,
      palette.heal,
    )
      .setOrigin(0.5)
      .setVisible(false);
  }

  private columnCenter(index: number): number {
    const { layout } = metaTreeUi;

    return (
      layout.columnsLeft + layout.columnWidth / 2 + index * (layout.columnWidth + layout.columnGap)
    );
  }

  private createColumns(): void {
    const { layout, sizes } = metaTreeUi;
    const graphics = this.add.graphics();

    metaBranchOrder.forEach((branch, index) => {
      const centerX = this.columnCenter(index);
      const accent = palette[metaTreeUi.branchColors[branch]];

      const header = this.text(centerX, layout.branchHeaderY, '', sizes.branch, accent)
        .setOrigin(0.5, 0)
        .setLetterSpacing(2);

      this.branchHeaders.push({ branch, text: header });

      const nodes = nodesOfBranch(branch);

      nodes.forEach((node, tierIndex) => {
        const top = layout.nodeTop + tierIndex * (layout.nodeHeight + layout.nodeGap);

        this.createNode(node, centerX, top, accent);

        if (tierIndex < nodes.length - 1) {
          const nextTop = top + layout.nodeHeight;
          const nextBottom = nextTop + layout.nodeGap;

          graphics.lineStyle(2, toColor(palette.line), 0.8);
          graphics.lineBetween(centerX, nextTop, centerX, nextBottom);
        }
      });
    });
  }

  private createNode(node: MetaNodeDefinition, centerX: number, top: number, accent: string): void {
    const { layout, sizes } = metaTreeUi;
    const accentColor = toColor(accent);
    const frame = this.add
      .rectangle(centerX, top, layout.columnWidth, layout.nodeHeight, toColor(palette.panel), 0.98)
      .setOrigin(0.5, 0)
      .setStrokeStyle(1, toColor(palette.line), 0.9)
      .setInteractive({ useHandCursor: true });

    frame.on('pointerover', () => frame.setStrokeStyle(2, accentColor));
    frame.on('pointerout', () => this.renderState());
    frame.on('pointerdown', () => this.buy(node.id));

    this.text(
      centerX,
      top + layout.nodeTitleOffset,
      node.name,
      sizes.nodeTitle,
      palette.text,
    ).setOrigin(0.5, 0);

    this.text(centerX, top + layout.nodeBodyOffset, node.description, sizes.nodeBody, palette.muted)
      .setOrigin(0.5, 0)
      .setAlign('center')
      .setWordWrapWidth(layout.columnWidth - layout.padding * 2, true)
      .setLineSpacing(4);

    const footer = this.text(
      centerX,
      top + layout.nodeHeight - layout.nodeFooterOffset,
      '',
      sizes.nodeFooter,
      palette.muted,
    ).setOrigin(0.5, 1);

    this.cards.push({ node, frame, footer, accent: accentColor });
  }

  private bindKeys(): void {
    const keyboard = this.input.keyboard;

    if (keyboard === null) {
      throw new Error('MetaScene needs the keyboard input plugin');
    }

    const numberKeys = [
      Phaser.Input.Keyboard.KeyCodes.ONE,
      Phaser.Input.Keyboard.KeyCodes.TWO,
      Phaser.Input.Keyboard.KeyCodes.THREE,
      Phaser.Input.Keyboard.KeyCodes.FOUR,
    ];

    this.branchKeys = numberKeys
      .slice(0, metaBranchOrder.length)
      .map((code) => keyboard.addKey(code));
    this.backKeys = [
      keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R),
      keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC),
    ];
  }

  private renderState(): void {
    this.shardsText.setText(`${metaTreeUi.shardsLabel} ${this.save.meta.shards}`);

    for (const card of this.cards) {
      const state = nodeState(this.save, card.node.id);

      this.renderNode(card, state);
    }

    for (const header of this.branchHeaders) {
      const owned = this.cards.filter(
        (card) =>
          card.node.branch === header.branch && nodeState(this.save, card.node.id) === 'owned',
      ).length;
      const total = this.cards.filter((card) => card.node.branch === header.branch).length;

      header.text.setText(`${metaBranchLabels[header.branch]} ${owned}/${total}`);
    }
  }

  private renderNode(card: NodeCard, state: MetaNodeState): void {
    const { cost } = card.node;

    if (state === 'owned') {
      card.frame.setStrokeStyle(2, toColor(palette.heal), 1);
      card.footer.setText(metaTreeUi.ownedLabel).setColor(palette.heal);
      return;
    }

    if (state === 'available') {
      card.frame.setStrokeStyle(2, card.accent, 1);
      card.footer.setText(`${metaTreeUi.buyLabel} ${cost}`).setColor(palette.echo);
      return;
    }

    if (state === 'expensive') {
      card.frame.setStrokeStyle(1, toColor(palette.line), 1);
      card.footer
        .setText(
          `${metaTreeUi.costLabel} ${cost}${metaTreeUi.separator}${metaTreeUi.expensiveLabel}`,
        )
        .setColor(palette.danger);
      return;
    }

    card.frame.setStrokeStyle(1, toColor(palette.line), 0.5);
    card.footer.setText(metaTreeUi.lockedLabel).setColor(palette.muted);
  }

  private buy(id: string): void {
    const result = buyNode(this.save, id);

    if (!result.bought) {
      this.flash(this.failureMessage(result.state), palette.danger);
      return;
    }

    if (!writeSave(this.storage, result.save)) {
      this.flash(metaTreeUi.storageFailedMessage, palette.danger);
      this.renderState();
      return;
    }

    this.save = result.save;
    this.renderState();
    this.flash(
      `${result.node?.name ?? ''}${metaTreeUi.separator}${metaTreeUi.boughtMessage}`,
      palette.heal,
    );
  }

  private buyNextInBranch(branch: MetaBranchId): void {
    const node = nextNodeInBranch(this.save, branch);

    if (node === null) {
      this.flash(metaTreeUi.branchDoneMessage, palette.muted);
      return;
    }

    this.buy(node.id);
  }

  private failureMessage(state: MetaNodeState): string {
    switch (state) {
      case 'expensive':
        return metaTreeUi.noShardsMessage;
      case 'locked':
        return metaTreeUi.lockedMessage;
      case 'owned':
        return metaTreeUi.ownedLabel;
      default:
        return metaTreeUi.lockedMessage;
    }
  }

  private flash(text: string, color: string): void {
    this.messageTween?.stop();
    this.messageText.setText(text).setColor(color).setAlpha(1).setVisible(true);
    this.messageTween = this.tweens.add({
      targets: this.messageText,
      alpha: 0,
      delay: 900,
      duration: 500,
      onComplete: () => this.messageText.setVisible(false),
    });
  }
}
