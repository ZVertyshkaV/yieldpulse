// True Yieldi 3.0 — Verdant Wealth design system.
// Глубокий графит с зелёным подтоном, шампань и живые финансовые акценты.
// Контракт Palette сохранён: бизнес-логика и экраны не зависят от визуальной темы.
export type Palette = {
  bg: string; card: string; card2: string; line: string; text: string; dim: string;
  green: string; red: string; accent: string; onAccent: string; accentSoft: string;
  grey: string; chartBg: string;
};

export const ACCENTS: Record<string, string> = {
  gold: '#E8C77A',
  amber: '#F0A36A',
  copper: '#D68B68',
  green: '#5AD6A5',
  blue: '#78A9F5',
  purple: '#A995F5',
  red: '#ED7180',
  orange: '#EE985A',
  teal: '#4CCDBB',
  pink: '#E88AB8',
  lime: '#B7D96C',
  indigo: '#8795E8',
  cyan: '#6CCEDB',
  magenta: '#D987C7',
  brown: '#B88A69',
  steel: '#91A6B8',
};

export const withAlpha = (hex: string, a: number): string => {
  const raw = hex.replace('#', '').trim();
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
  const n = parseInt(full.slice(0, 6), 16);
  if (!Number.isFinite(n)) return hex;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a))})`;
};

const luminance = (hex: string): number => {
  const raw = hex.replace('#', '');
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
  const n = parseInt(full.slice(0, 6), 16);
  if (!Number.isFinite(n)) return 0;
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
};

export const buildPalette = (dark: boolean, accent: string, glass = false): Palette => {
  const text = dark ? '#F1F6F2' : '#17231E';
  const bg = dark ? '#09110F' : '#F4F7F3';
  return {
    bg: glass ? '#08110F' : bg,
    card: glass
      ? 'rgba(17,31,26,0.86)'
      : dark ? '#111E19' : '#FFFFFF',
    card2: glass
      ? 'rgba(29,48,40,0.82)'
      : dark ? '#1B2B24' : '#EAF0EA',
    chartBg: dark ? '#0D1914' : '#EEF3EE',
    line: glass
      ? 'rgba(198,220,204,0.17)'
      : dark ? 'rgba(198,220,204,0.10)' : 'rgba(28,52,39,0.12)',
    text,
    dim: dark ? '#A5B6AA' : '#65766A',
    green: dark ? '#5AD6A5' : '#16865D',
    red: dark ? '#F07883' : '#C93F50',
    accent,
    onAccent: luminance(accent) > 0.58 ? '#101812' : '#FFFFFF',
    accentSoft: withAlpha(accent, glass ? 0.17 : dark ? 0.13 : 0.10),
    grey: dark ? '#75877B' : '#87968A',
  };
};

export const C: Palette = buildPalette(true, ACCENTS.gold);

// Диаграммы: контрастная, но не кислотная палитра с различимыми секторами.
export const PALETTE = [
  '#E8C77A', '#5AD6A5', '#78A9F5', '#E99A68',
  '#A995F5', '#4CCDBB', '#E88AB8', '#91A6B8',
];
