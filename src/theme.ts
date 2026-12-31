// True Yieldi — Aurora Finance design system.
// Контрастная ночная основа, холодные световые акценты и спокойные поверхности.
// Контракт Palette сохранён: экраны и бизнес-логика не зависят от новой темы.
export type Palette = {
  bg: string; card: string; card2: string; line: string; text: string; dim: string;
  green: string; red: string; accent: string; onAccent: string; accentSoft: string;
  grey: string; chartBg: string;
};

// Ключи сохранены для совместимости с уже сохранёнными пользовательскими настройками.
export const ACCENTS: Record<string, string> = {
  gold: '#F4C96B',
  amber: '#FF9B62',
  copper: '#D98768',
  green: '#48D6A0',
  blue: '#65A9FF',
  purple: '#A78BFA',
  red: '#FF667A',
  orange: '#FF9A55',
  teal: '#43D8C5',
  pink: '#FF72B6',
  lime: '#B9E66B',
  indigo: '#8792FF',
  cyan: '#5ADCF5',
  magenta: '#E879D5',
  brown: '#C18B68',
  steel: '#A6B7D1',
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
  const text = dark ? '#F3F6FC' : '#172033';
  const bg = dark ? '#080D18' : '#F4F7FC';
  return {
    bg: glass ? '#090D18' : bg,
    // Больше прозрачности и мягче границы: фон/обои заметно просвечивают
    // сквозь карточки, создавая эффект жидкого стекла без потери читаемости.
    card: glass
      ? 'rgba(20,29,49,0.38)'
      : dark ? '#111B2D' : '#FFFFFF',
    card2: glass
      ? 'rgba(34,45,69,0.24)'
      : dark ? '#1A2940' : '#EDF2FA',
    chartBg: glass
      ? 'rgba(13,22,39,0.34)'
      : dark ? '#0D1627' : '#F0F4FA',
    line: glass
      ? 'rgba(190,205,235,0.25)'
      : dark ? 'rgba(164,184,220,0.14)' : 'rgba(38,57,88,0.12)',
    text,
    dim: dark ? '#A8B6CC' : '#65738B',
    green: dark ? '#45D6A0' : '#159B70',
    red: dark ? '#FF7185' : '#D94A62',
    accent,
    onAccent: luminance(accent) > 0.58 ? '#101626' : '#FFFFFF',
    accentSoft: withAlpha(accent, glass ? 0.14 : dark ? 0.15 : 0.11),
    grey: dark ? '#71809A' : '#8794A8',
  };
};

export const C: Palette = buildPalette(true, ACCENTS.gold);

// Сегменты аналитики: различимые цвета с хорошей контрастностью на тёмном фоне.
export const PALETTE = [
  '#F4C96B', '#65A9FF', '#48D6A0', '#FF9B62',
  '#A78BFA', '#43D8C5', '#FF72B6', '#E879D5',
];
