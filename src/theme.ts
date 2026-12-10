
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
  // Цвет текста/иконки поверх accent: чёрный на светлом, белый на тёмном.
  // Нужен для Material You: системный акцент может быть и светлым, и тёмным.
  onAccent: string;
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

// #RGB / #RRGGBB -> rgba(...). Нужен стеклу, бейджам и градиентам,
// чтобы прозрачность считалась от акцента Material You, а не была зашита.
export const withAlpha = (hex: string, a: number): string => {
  const raw = hex.replace('#', '').trim();
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
  const n = parseInt(full.slice(0, 6), 16);
  if (!Number.isFinite(n)) return hex;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a))})`;
};

// Относительная яркость sRGB — для выбора контрастного текста на акценте.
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
  onAccent: luminance(accent) > 0.55 ? '#0B0E11' : '#FFFFFF',
  accentSoft: withAlpha(accent, glass ? 0.18 : 0.12),
  grey: glass ? '#6B7A99' : dark ? '#4B5563' : '#9CA3AF',
});

export const C: Palette = buildPalette(true, ACCENTS.gold);

export const PALETTE = ['#FCD535', '#0ECB81', '#3B82F6', '#A855F7', '#F97316', '#14B8A6', '#EC4899', '#F6465D'];

// ============================================================================

// ==============================================================================

// ==============================================================================
