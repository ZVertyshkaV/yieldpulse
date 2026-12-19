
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
  // Плотная подложка графика: на ней всегда читаются оси и свечи,
  // даже когда card2 — полупрозрачная плёнка стекла (rgba).
  chartBg: string;
};

// Акценты: тёплая половина спектра ведущая, холодная — как альтернатива.
// У каждого контраст к тёмному тексту проверен через onAccent в buildPalette.
export const ACCENTS: Record<string, string> = {
  gold: '#E8B44C',
  amber: '#E07A3F',
  copper: '#C97B5A',
  green: '#4CC38A',
  blue: '#5B8DEF',
  purple: '#A78BFA',
  red: '#E5484D',
  orange: '#F0913D',
  teal: '#2FBFB0',
  pink: '#E879A6',
  lime: '#9BD14B',
  indigo: '#6C7BFF',
  cyan: '#3FC6E8',
  magenta: '#E055B8',
  brown: '#A9764E',
  steel: '#8FA0B5',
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

// Палитра: одна нейтральная шкала с тёплым сдвигом (мир продукта — металл, бумага,
// банковский документ), один акцент. Цвет не заливает поверхности: на графитовых
// карточках живут данные, а акцент отмечает только то, что важно.
//
// accentSoft и line считаются от акцента и текста — так смена акцента не оставляет
// «сиротских» цветов, привязанных к старой теме.
export const buildPalette = (dark: boolean, accent: string, glass = false): Palette => {
  const text = dark ? '#EDEAE4' : '#17150F';
  return {
    bg: glass ? '#0A0B0D' : dark ? '#0D0D0E' : '#F7F5F0',
    // Стекло: едва заметная тёплая плёнка вместо серой заливки
    card: glass ? 'rgba(235,225,205,0.06)' : dark ? '#17171A' : '#FFFFFF',
    card2: glass ? 'rgba(235,225,205,0.11)' : dark ? '#212125' : '#EFECE5',
    chartBg: glass ? '#111214' : dark ? '#212125' : '#EFECE5',
    line: glass ? 'rgba(237,234,228,0.16)' : dark ? 'rgba(237,234,228,0.09)' : 'rgba(23,21,15,0.10)',
    text,
    // Тёплый серый убран: на графитовой подложке он читался как «грязный».
    // Теперь нейтральный серый с чуть большим контрастом.
    dim: glass ? '#A5A7AC' : dark ? '#A6A8AD' : '#63666C',
    green: dark ? '#4CC38A' : '#16A34A',
    red: dark ? '#E5484D' : '#DC2626',
    accent,
    onAccent: luminance(accent) > 0.55 ? '#0D0D0E' : '#FFFFFF',
    accentSoft: withAlpha(accent, glass ? 0.16 : 0.11),
    grey: glass ? '#6E6A62' : dark ? '#6B665C' : '#9C978C',
  };
};

export const C: Palette = buildPalette(true, ACCENTS.gold);

// Палитра графиков: та же тёплая шкала. Первые два цвета — основные,
// остальные нужны только когда в диаграмме больше двух серий.
export const PALETTE = ['#E8B44C', '#5B8DEF', '#4CC38A', '#E07A3F', '#A78BFA', '#2FBFB0', '#E879A6', '#C97B5A'];

// ============================================================================

// ==============================================================================

// ==============================================================================
