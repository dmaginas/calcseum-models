/** The colours of the drawing (ti30x-look.md, Colours). */
export const colors = {
  edgeTop: '#FAFAFA',
  edge: '#D9DBDA',
  front: '#252734',
  seam: '#171923',
  solarCell: '#20090A',
  solarLine: '#3B2D2C',
  pane: '#AAAFA7',
  paneShadow: '#565952',
  dots: '#0A0C0B',
  gap: '#0F0F11',
  pad: '#636D74',
  triangle: '#8D969B',
  label: '#FFFFFF',
  labelOnWhiteKey: '#171928',
  labelOfSecond: '#32313C',
  labelAboveKey: '#91BBDC',
} as const;

export type KeyColor = 'Dark' | 'Light' | 'Grey' | 'White';

/** The cap of a key and the line at its upper edge; the grey keys have none. */
export const keyColors: Record<KeyColor, { cap: string; edge: string | null }> = {
  Dark: { cap: '#262836', edge: '#797980' },
  Light: { cap: '#619FCD', edge: '#A7D6F4' },
  Grey: { cap: '#606A72', edge: null },
  White: { cap: '#D3D6D6', edge: '#F0F2F1' },
};
