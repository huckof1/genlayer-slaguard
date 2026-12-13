export interface ResendTheme {
  name: string;
  white: string;
  black: string;
  bar?: string;
  barText?: string;
}

export const RESEND_THEMES: ResendTheme[] = [
  { name: 'Classic', white: '#ffffff', black: '#000000' },
  { name: 'Dracula', white: '#bd93f9', black: '#0b0b12', bar: '#6d35ff', barText: '#ffffff' },
  { name: 'Green', white: '#33ff66', black: '#030d06' },
  { name: 'Amber', white: '#ffb000', black: '#100a00' },
  { name: 'Turbo', white: '#e0dcb4', black: '#0000aa', bar: '#aa0000', barText: '#f5f0d0' },
  { name: 'CGA', white: '#55ffff', black: '#000000', bar: '#ff55ff', barText: '#000000' },
];

function hexToRgb01(hex: string): [number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16) / 255,
    parseInt(hex.slice(3, 5), 16) / 255,
    parseInt(hex.slice(5, 7), 16) / 255,
  ];
}

export function buildTintMatrix(theme: ResendTheme): string {
  const w = hexToRgb01(theme.white);
  const b = hexToRgb01(theme.black);
  const row = (ch: 0 | 1 | 2) => {
    const diff = w[ch] - b[ch];
    return `${(0.2126 * diff).toFixed(4)} ${(0.7152 * diff).toFixed(4)} ${(0.0722 * diff).toFixed(4)} 0 ${b[ch].toFixed(4)}`;
  };
  return `${row(0)}  ${row(1)}  ${row(2)}  0 0 0 1 0`;
}
