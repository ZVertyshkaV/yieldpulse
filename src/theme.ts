
// Цвета и константы оформления. C — текущая палитра: её меняет applyTheme (styles.ts)
export type Palette = {
  bg: string;
  card: string;
  card2: string;
  line: string;
  text: string;
  dim: string;
  green: string;
  red: string;
  accent: string;
  accentSoft: string;
  grey: string;
};

export const ACCENTS: Record<string, string> = {
  gold: '#FCD535',
  green: '#0ECB81',
  blue: '#3B82F6',
  purple: '#A855F7',
  red: '#F6465D',
  orange: '#F97316',
  teal: '#14B8A6',
  pink: '#EC4899',
};

const hexToRgba = (hex: string, a: number): string => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

// glass — «жидкое стекло»: почти прозрачные голубоватые карточки со светлой кромкой.
// Прозрачность заметная, но не нулевая: под карточками читается глубокий сине-чёрный фон,
// поэтому стекло выглядит стеклом, а не серой краской.
export const buildPalette = (dark: boolean, accent: string, glass = false): Palette => ({
  bg: glass ? '#050B18' : dark ? '#0B0E11' : '#F4F5F7',
  // Стекло: светло-голубая плёнка вместо серой заливки
  card: glass ? 'rgba(120,165,255,0.10)' : dark ? '#161A1E' : '#FFFFFF',
  card2: glass ? 'rgba(120,165,255,0.17)' : dark ? '#1E2329' : '#EEF0F3',
  line: glass ? 'rgba(185,215,255,0.50)' : dark ? '#262B33' : '#DDE1E6',
  text: dark ? '#EAECEF' : '#1A1D21',
  dim: glass ? '#9FAECE' : dark ? '#848E9C' : '#6B7280',
  green: dark ? '#0ECB81' : '#0B9A63',
  red: dark ? '#F6465D' : '#E0364B',
  accent,
  accentSoft: hexToRgba(accent, glass ? 0.18 : 0.12),
  grey: glass ? '#6B7A99' : dark ? '#4B5563' : '#9CA3AF',
});

export const C: Palette = buildPalette(true, ACCENTS.gold);

export const PALETTE = ['#FCD535', '#0ECB81', '#3B82F6', '#A855F7', '#F97316', '#14B8A6', '#EC4899', '#F6465D'];

// ============================================================================

// ==============================================================================

// ==============================================================================
