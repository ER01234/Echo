/**
 * Layout and copy for the two-portal choice overlay.
 *
 * Sizes are game pixels at the 1280x720 design resolution; Phaser's FIT scaling
 * handles the rest. Reward text and colours come from `portals.ts`.
 */
export const portalUi = {
  title: 'ВЫБЕРИТЕ ПУТЬ',
  subtitle: 'Два портала — одна награда',
  hint: '1/2 или клик',
  card: {
    width: 360,
    height: 340,
    gap: 56,
    padding: 24,
  },
  sizes: {
    title: 26,
    subtitle: 18,
    label: 16,
    name: 22,
    body: 14,
    hint: 16,
    key: 18,
  },
} as const;

export type PortalUi = typeof portalUi;
