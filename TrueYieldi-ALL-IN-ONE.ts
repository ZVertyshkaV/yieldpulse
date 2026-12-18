// ==============================================================================
// True Yieldi — ВЕСЬ КОД ПРИЛОЖЕНИЯ В ОДНОМ ФАЙЛЕ
// ==============================================================================
//
// Приложение для просмотра портфеля Т-Инвестиций (T-Invest API).
// Стек: React Native 0.88.1 + Expo SDK 58.1.1 + TypeScript 6.
//
// ВАЖНО: секции разделены заголовками '// ====' и соответствуют
// отдельным файлам проекта. При правке в одном файле сохраняйте
// разбивку: каждая секция — это файл по указанному пути.
//
// ОГЛАВЛЕНИЕ:
//   1. src/types.ts
//   2. src/theme.ts
//   3. src/utils/format.ts
//   4. src/utils/instruments.ts
//   5. src/api/mock.ts
//   6. src/api/storage.ts
//   7. src/api/client.ts
//   8. src/styles.ts
//   9. src/components/ui.tsx
//   10. src/screens/PortfolioScreen.tsx
//   11. src/screens/AnalyticsScreen.tsx
//   12. src/screens/SettingsScreen.tsx
//   13. App.tsx
//   14. index.ts
//   15. src/api/crypto.ts
//   16. src/components/Crypto.tsx
//   17. src/screens/PositionDetail.tsx
//   18. src/components/Dialog.tsx
//   19. src/legal.ts
//   20. src/api/goal.ts
//   21. src/api/updater.ts
//   22. src/screens/GoalScreen.tsx

// ==============================================================================
// 1. src/types.ts
// ==============================================================================

// Общие типы данных приложения
export interface Quotation {
  units?: string | number;
  nano?: number;
}

export interface MoneyValue extends Quotation {
  currency?: string;
}

// Позиция в ответе OperationsService/GetPortfolio
export interface RawPosition {
  figi?: string;
  instrumentUid?: string;
  instrumentType?: string;
  quantity?: Quotation;
  averagePositionPrice?: MoneyValue;
  averagePositionPriceFifo?: MoneyValue;
  currentPrice?: MoneyValue;
  expectedYield?: Quotation;
  currentNkd?: MoneyValue;
  blocked?: boolean;
  instrumentKind?: string;
  ticker?: string;
  classCode?: string;
  name?: string;
}

export interface PortfolioResponse {
  totalAmountShares?: MoneyValue;
  totalAmountBonds?: MoneyValue;
  totalAmountEtf?: MoneyValue;
  totalAmountCurrencies?: MoneyValue;
  totalAmountFutures?: MoneyValue;
  totalAmountOptions?: MoneyValue;
  totalAmountSp?: MoneyValue;
  totalAmountPortfolio?: MoneyValue;
  expectedYield?: Quotation;
  positions?: RawPosition[];
}

export interface Account {
  id: string;
  type?: string;
  name?: string;
  status?: string;
  openedDate?: string;
  accessLevel?: string;
}

// Идентификационные данные инструмента из InstrumentsService
export interface InstrumentInfo {
  ticker?: string;
  name?: string;
  figi?: string;
  uid?: string;
  instrumentType?: string;
  lot?: number;
  currency?: string;
  sector?: string;
}

// Готовая позиция для отображения
export interface Position {
  figi: string;
  ticker: string;
  name: string;
  quantity: number;
  lot: number;
  currentPrice: number;
  totalValue: number;
  invested: number;
  yieldProfit: number;
  yieldPercent: number;
  type: string;
  currency: string;
  blocked: boolean;
  sector: string;
  fxMissing?: boolean; // курс валюты неизвестен: суммы в рублях не посчитаны
}

export interface Portfolio {
  totalValue: number;
  totalYield: number;
  yieldPercent: number;
  currency: string;
  positions: Position[];
  accountId: string;
  accountName: string;
}

export interface Slice {
  label: string;
  value: number;
  color: string;
}

export type Tab = 'portfolio' | 'goal' | 'analytics' | 'settings';

// Период графика в днях; 'all' — максимум, который запрашиваем у API (5 лет)
export type ChartPeriod = 7 | 30 | 90 | 180 | 365 | 'all';
export const PERIOD_LIST: readonly ChartPeriod[] = [7, 30, 90, 180, 365, 'all'];
export const periodDays = (p: ChartPeriod): number => (p === 'all' ? 1825 : p);
export const periodLabel = (p: ChartPeriod): string => {
  if (p === 'all') return 'всё время';
  if (p === 180) return '6 мес';
  if (p === 365) return '1 год';
  return `${p} д`;
};

// Точка истории стоимости: value — портфель (бумаги + рубли), invested — вложено без прибыли
export interface HistoryPoint {
  t: number;
  value: number;
  invested: number;
}

export interface HistoryResult {
  points: HistoryPoint[];
  // Сколько бумаг не удалось оценить (нет свечей) — честно показываем на графике
  missing: number;
}

export type ThemeMode = 'dark' | 'light' | 'system' | 'glass';
export type AccentKey =
  | 'gold'
  | 'amber'
  | 'copper'
  | 'green'
  | 'blue'
  | 'purple'
  | 'red'
  | 'orange'
  | 'teal'
  | 'pink'
  | 'lime'
  | 'indigo'
  | 'cyan'
  | 'magenta'
  | 'brown'
  | 'steel';
export type TextSize = 'small' | 'normal' | 'large';

// Фоновый рисунок приложения (см. src/components/Wallpaper.tsx)
export type WallpaperId =
  | 'none'
  | 'live'
  | 'circles'
  | 'stripes'
  | 'triangles'
  | 'grid'
  | 'waves'
  | 'orbit'
  | 'rhombus'
  | 'chaos'
  | 'mosaic';

// Сортировка списка позиций
export type SortBy = 'value' | 'yield' | 'name' | 'type';

// Настройки приложения, хранятся в AsyncStorage
export interface Prefs {
  defaultPeriod: ChartPeriod;
  showBlocked: boolean;
  // Прятать позиции дешевле этой суммы в ₽; 0 — не прятать
  hideBelow: number;
  refreshOnOpen: boolean;
  autoRefresh: boolean;
  themeMode: ThemeMode;
  accent: AccentKey;
  // Фоновый рисунок: 'none' — однотонный фон, 'live' — живые обои
  wallpaper: WallpaperId;
  // Напоминания о выплатах (купоны/дивиденды) за 3 дня до даты
  payoutNotify: boolean;
  // Брать акцент и оттенки стекла из системных цветов Material You (Android 12+).
  // На старых версиях автоматически используется accent.
  materialYou: boolean;
  textSize: TextSize;
  tabOrder: Tab[];
  // Сортировка и фильтры списка позиций (новые в 1.6)
  sortBy: SortBy;
  // 'all' — все позиции, 'profit' — только в плюсе, 'loss' — только в минусе
  profitFilter: 'all' | 'profit' | 'loss';
  // Поиск по тикеру или названию (в экране хранится локально, в настройках не сохраняется)
  search: string;
  // Показывать блок криптовалют на экране позиций
  cryptoEnabled: boolean;
  // Интервал автообновления, секунды: 30 / 60 / 120
  refreshIntervalSec: number;
  // Скрывать денежные суммы («глазик»)
  hideBalances: boolean;
  // Валюта крипто-котировок CoinGecko
  cryptoCurrency: 'rub' | 'usd';
  // Выбранные монеты сверх базовых двух: id, имя и тикер из поиска CoinGecko
  cryptoCoins: Array<{ id: string; name: string; symbol: string }>;
  // Скрытые базовые монеты (bitcoin, ethereum) — «Убрать все» прячет их сюда
  cryptoHiddenBase: string[];
  // Порог пометки «скоро» в календаре выплат, дней
  calendarSoonDays: number;
  // Analytics tab opened by default
  defaultAnalyticsView: 'positions' | 'sectors' | 'income' | 'calendar';
  // Tab opened at app start
  defaultTab: Tab;
  // Show bond coupons in the payout calendar (in addition to dividends)
  calendarShowCoupons: boolean;
  // Default range of the crypto chart (days=max убран: бесплатный API отдаёт 401)
  cryptoDays: 7 | 30 | 90 | 180 | 365;
  // Moving-average window of the portfolio chart, days: 0 = raw line
  chartSmoothing: number;
  // Chart height preset
  chartHeight: 'compact' | 'normal' | 'big';
  // Ставка НДФЛ для расчёта «нетто» в цели и прогнозе, %
  taxRate: 13 | 15;
  // Показывать прогноз дивидендов (по истории выплат) в календаре
  forecastEnabled: boolean;
  // Цель пассивного дохода, ₽/год
  goalIncome: number;
  // Целевой год достижения
  goalYear: number;
  // Своя дата цели, ISO YYYY-MM-DD. null — пользователь выбрал только год.
  // Показывается отдельным бейджем и не теряется среди второстепенного текста.
  goalDate: string | null;
  // Регулярное пополнение в месяц, ₽
  goalMonthlyAdd: number;
  // Поправка на инфляцию в процентах; null — выключена
  goalInflation: number | null;
  // Своя доходность портфеля для прогноза цели, % годовых нетто.
  // null — считать по факту (фактические выплаты за 12 месяцев).
  goalYield: number | null;

  // --- Первый запуск и защита ---
  /** Онбординг пройден: иначе показываем приветствие, язык, соглашение и токен */
  onboarded: boolean;
  /** Язык интерфейса */
  lang: 'ru' | 'en';
  /** Блокировка приложения кодом при запуске */
  lockEnabled: boolean;
  /** Разрешить быстрый вход по отпечатку/лицу (дополнительно к коду) */
  biometricEnabled: boolean;
}

// Дни до выплаты (купон/дивиденд/погашение)
export interface PaymentEvent {
  figi: string;
  ticker: string;
  name: string;
  // Дата события, мс
  date: number;
  // Сумма выплаты на одну бумагу, если известна
  amountPerUnit?: number;
  // Всего к получению на текущее количество, если известно
  totalAmount?: number;
  currency: string;
  kind: 'coupon' | 'dividend' | 'amortization' | 'maturity';
}

// ============================================================================

// ==============================================================================

// ==============================================================================

// ==============================================================================
// 2. src/theme.ts
// ==============================================================================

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

// ==============================================================================
// 3. src/utils/format.ts
// ==============================================================================

// Утилиты форматирования чисел и денег
import type { MoneyValue, Quotation } from '../types';

// Quotation/MoneyValue из API приходят как { units: "строка", nano: число }
// или как { units: 10, nano: 500000000 } — приводим к обычному числу.
export const quotationToNumber = (q?: Quotation | MoneyValue | null): number => {
  if (!q) return 0;
  const rawUnits = q.units;
  let units = 0;
  if (typeof rawUnits === 'string') {
    const parsed = parseInt(rawUnits, 10);
    units = Number.isFinite(parsed) ? parsed : 0;
  } else if (typeof rawUnits === 'number') {
    units = Number.isFinite(rawUnits) ? rawUnits : 0;
  }
  const nano = typeof q.nano === 'number' && Number.isFinite(q.nano) ? q.nano : 0;
  return units + nano / 1e9;
};

// Число с пробелами между тысячами и запятой в дробной части.
// Очень маленькие значения округляются в ноль, а не показываются как «0,00».
export const fmt = (n: number, digits = 2): string => {
  const v = Number.isFinite(n) ? n : 0;
  const scale = 10 ** digits;
  const rounded = Math.abs(v) < 0.5 / scale ? 0 : v;
  const neg = rounded < 0 && rounded !== 0;
  const fixed = Math.abs(rounded).toFixed(digits);
  const [int, frac] = fixed.split('.');
  const withSpaces = int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const body = digits > 0 ? `${withSpaces},${frac}` : withSpaces;
  // Минус — настоящий математический символ, а не дефис
  return (neg ? '\u2212' : '') + body;
};

/** Короткий формат для больших сумм: 1,2 млн / 350 тыс / 12 345 */
export const fmtShort = (n: number): string => {
  const v = Number.isFinite(n) ? n : 0;
  const abs = Math.abs(v);
  const sign = v < 0 ? '\u2212' : '';
  // Порог чуть ниже круглого числа, чтобы 999 700 не превращалось в «1000 тыс»
  if (abs >= 999_500_000) return `${sign}${fmt(abs / 1_000_000_000, 1)} млрд`;
  if (abs >= 999_500) return `${sign}${fmt(abs / 1_000_000, 2)} млн`;
  if (abs >= 10_000) return `${sign}${fmt(abs / 1_000, 0)} тыс`;
  // Дешёвые активы (пенни-монеты): без дробной части показывали бы «0»
  if (abs < 1) return fmt(v, abs > 0 && abs < 0.01 ? 4 : 2);
  return fmt(v, 0);
};

const CURRENCY_SIGNS: Record<string, string> = {
  RUB: '\u20BD',
  USD: '$',
  EUR: '\u20AC',
  GBP: '\u00A3',
  CNY: '\u00A5',
  HKD: 'HK$',
  KZT: '\u20B8',
  TRY: '\u20BA',
  CHF: 'Fr',
  JPY: '\u00A5',
  BYN: 'Br',
  UAH: '\u20B4',
  GEL: '\u20BE',
  AMD: '\u058F',
  UZS: "so'm",
  KGS: 'с',
  AZN: '\u20BC',
  MDL: 'L',
};

export const currencySign = (code?: string): string =>
  CURRENCY_SIGNS[(code || 'RUB').toUpperCase()] ?? (code || '');

export const money = (n: number, digits = 2, currency = 'RUB'): string =>
  `${fmt(n, digits)} ${currencySign(currency)}`.trim();

/** Компактные деньги: «1,24 млн ₽» вместо «1 234 567 ₽» */
export const moneyShort = (n: number, currency = 'RUB'): string =>
  `${fmtShort(n)} ${currencySign(currency)}`.trim();

export const signedPct = (n: number): string => {
  const v = Number.isFinite(n) ? n : 0;
  const text = fmt(v, 2);
  // Плюс только если после округления число не ноль: не «+0,00%»
  return `${v > 0 && text !== '0,00' ? '+' : ''}${text}%`;
};

/** Процент без знака плюс, для нейтральных значений */
export const pct = (n: number, digits = 1): string =>
  `${fmt(Number.isFinite(n) ? n : 0, digits)}%`;

export const clock = (ts: number | null): string => {
  if (!ts) return '—';
  const d = new Date(ts);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
};

export const dateTime = (ts: number | null): string => {
  if (!ts) return '—';
  const d = new Date(ts);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** Только дата: 06.12.2026 */
export const dateOnly = (ts: number | null): string => {
  if (!ts) return '—';
  const d = new Date(ts);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
};

const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

/** Дата словами: «6 дек 2026» */
export const dateRu = (ts: number | null): string => {
  if (!ts) return '—';
  const d = new Date(ts);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
};

const MONTHS_FULL = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];

/** «6 декабря 2026 г.» */
export const dateLong = (ts: number | null): string => {
  if (!ts) return '—';
  const d = new Date(ts);
  return `${d.getDate()} ${MONTHS_FULL[d.getMonth()]} ${d.getFullYear()} г.`;
};

/** «обновлено 2 мин назад» */
export const ago = (ts: number | null): string => {
  if (!ts) return '—';
  const diff = Date.now() - ts;
  if (diff < 0) return 'только что';
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return 'только что';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} ${plural(min, ['минуту', 'минуты', 'минут'])} назад`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours} ${plural(hours, ['час', 'часа', 'часов'])} назад`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} ${plural(days, ['день', 'дня', 'дней'])} назад`;
  return dateRu(ts);
};

// Склонение слова по числу: plural(5, ['позиция', 'позиции', 'позиций'])
export const plural = (n: number, forms: [string, string, string]): string => {
  const abs = Math.abs(Math.trunc(n)) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return forms[2];
  if (last > 1 && last < 5) return forms[1];
  if (last === 1) return forms[0];
  return forms[2];
};

/** Дней до даты (может быть отрицательным) */
export const daysUntil = (ts: number): number => {
  // Календарные дни: выплата сегодня — 0, завтра — 1, независимо от времени суток
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const date = new Date(ts);
  date.setHours(0, 0, 0, 0);
  return Math.round((date.getTime() - today.getTime()) / 86_400_000);
};

/** «через 5 дней» / «просрочено на 3 дня» */
export const daysPhrase = (days: number): string => {
  if (days < 0) {
    const n = -days;
    return `просрочено на ${n} ${plural(n, ['день', 'дня', 'дней'])}`;
  }
  if (days === 0) return 'сегодня';
  return `через ${days} ${plural(days, ['день', 'дня', 'дней'])}`;
};

// ============================================================================

// ==============================================================================

// ==============================================================================

// ==============================================================================
// 4. src/utils/instruments.ts
// ==============================================================================

// Определения типов инструментов T-Invest API.
// Поле positions[].instrumentType в ответе GetPortfolio — строка с именем enum
// (INSTRUMENT_TYPE_SHARE и т.д.), поэтому маппим по полному имени.
const INSTRUMENT_LABELS: Record<string, string> = {
  INSTRUMENT_TYPE_BOND: 'Облигация',
  INSTRUMENT_TYPE_SHARE: 'Акция',
  INSTRUMENT_TYPE_CURRENCY: 'Валюта',
  INSTRUMENT_TYPE_ETF: 'Фонд',
  INSTRUMENT_TYPE_FUTURES: 'Фьючерс',
  INSTRUMENT_TYPE_SP: 'Структурная нота',
  INSTRUMENT_TYPE_OPTION: 'Опцион',
  INSTRUMENT_TYPE_CLEARING_CERTIFICATE: 'Клиринговый сертификат',
  INSTRUMENT_TYPE_INDEX: 'Индекс',
  INSTRUMENT_TYPE_COMMODITY: 'Товар',
  INSTRUMENT_TYPE_DFA: 'Цифровой актив',
  INSTRUMENT_TYPE_UNSPECIFIED: 'Инструмент',
  // На случай коротких имён (share, bond) — старые версии контрактов
  share: 'Акция',
  bond: 'Облигация',
  etf: 'Фонд',
  currency: 'Валюта',
  futures: 'Фьючерс',
  sp: 'Структурная нота',
  option: 'Опцион',
  index: 'Индекс',
  commodity: 'Товар',
  dfa: 'Цифровой актив',
};

export const instrumentLabel = (type?: string): string => {
  if (!type) return 'Инструмент';
  return INSTRUMENT_LABELS[type] ?? INSTRUMENT_LABELS[`INSTRUMENT_TYPE_${instrumentKind(type)}`] ?? 'Инструмент';
};

// Короткие иконки для компактного списка
const INSTRUMENT_ICONS: Record<string, string> = {
  SHARE: '📈',
  BOND: '📜',
  CURRENCY: '💵',
  ETF: '📦',
  FUTURES: '⏳',
  OPTION: '🎲',
  SP: '🧩',
  INDEX: '📊',
  COMMODITY: '🛢',
  DFA: '₿',
};

/** Эмодзи-иконка типа бумаги — для компактного режима списка */
export const instrumentIcon = (type?: string): string => {
  const key = (type || '').toUpperCase().replace('INSTRUMENT_TYPE_', '');
  return INSTRUMENT_ICONS[key] ?? '•';
};

/** Нормализованный ключ типа без префикса enum */
export const instrumentKind = (type?: string): string =>
  (type || '').toUpperCase().replace('INSTRUMENT_TYPE_', '');

/** Это акция? */
export const isShare = (type?: string): boolean => instrumentKind(type) === 'SHARE';

/** Это облигация? */
export const isBond = (type?: string): boolean => instrumentKind(type) === 'BOND';

/** Это фонд? */
export const isEtf = (type?: string): boolean => instrumentKind(type) === 'ETF';

/** Это фьючерс или опцион? */
export const isDerivative = (type?: string): boolean => {
  const k = instrumentKind(type);
  return k === 'FUTURES' || k === 'OPTION';
};

// Признак денежной позиции, которой нет в справочниках валют.
// Пример из реального портфеля: figi=RUB000UTSTOM, ticker=RUB000UTSTOM — остаток рублей.
// Похоже ли строка на технический код (ISIN, FIGI, RUB000…), а не на название для человека
export const looksLikeCode = (x: string): boolean => /^[A-Z0-9_]{8,}$/.test(x) && /\d/.test(x);

type NamedInstrument = { name?: string; ticker?: string; type?: string; figi?: string };

// Понятное название для показа: компания/фонд/облигация, а не RUB000UTSTOM или RU000A10GDN2
export const displayName = (p: NamedInstrument): string => {
  if (isCashPosition(p.figi, p.ticker, p.name)) return 'Рубли';
  const name = (p.name ?? '').trim();
  if (name && name !== p.ticker && !looksLikeCode(name)) return name;
  const ticker = (p.ticker ?? '').trim();
  if (ticker && !looksLikeCode(ticker)) return ticker;
  return instrumentLabel(p.type ?? '');
};

// Короткая метка в квадрате слева: тикер, если он читаемый, иначе первые буквы названия
export const badgeText = (p: NamedInstrument): string => {
  if (isCashPosition(p.figi, p.ticker, p.name)) return '₽';
  const t = (p.ticker ?? '').trim();
  if (t && !looksLikeCode(t)) return t.slice(0, 4);
  return displayName(p).slice(0, 2).toUpperCase();
};

export const isCashPosition = (figi?: string, ticker?: string, name?: string): boolean => {
  const f = (figi || '').toUpperCase();
  const t = (ticker || '').toUpperCase();
  const n = (name || '').toLowerCase();
  if (f === 'RUB000UTSTOM' || t === 'RUB000UTSTOM') return true;
  // Только остаток рублей: «руб.» в названиях облигаций кэшем не считаем
  return n === 'рубли' || n === 'рубль' || n === 'российский рубль';
};

// Цвет сектора для кольцевой диаграммы
const SECTOR_COLORS: Record<string, string> = {
  SHARE: '#E8B44C',
  BOND: '#4C9BE8',
  ETF: '#6BCB77',
  CURRENCY: '#A8B4C0',
  FUTURES: '#C77DFF',
  OPTION: '#FF8C42',
  SP: '#4ECDC4',
  DFA: '#F7931A',
};

export const instrumentColor = (type?: string, fallback = '#8B95A5'): string =>
  SECTOR_COLORS[instrumentKind(type)] ?? fallback;

// ============================================================================

// ==============================================================================

// ==============================================================================

// ==============================================================================
// 5. src/api/mock.ts
// ==============================================================================

// Демо-данные для показа приложения без токена
import type { Portfolio, Position } from '../types';

const mockPosition = (
  figi: string,
  ticker: string,
  name: string,
  quantity: number,
  currentPrice: number,
  yieldProfit: number,
  type = 'INSTRUMENT_TYPE_SHARE',
  lot = 1,
): Position => {
  const totalValue = quantity * currentPrice;
  const invested = Math.max(totalValue - yieldProfit, 0);
  return {
    figi,
    ticker,
    name,
    quantity,
    lot,
    currentPrice,
    totalValue,
    invested,
    yieldProfit,
    yieldPercent: invested > 0 ? (yieldProfit / invested) * 100 : 0,
    type,
    currency: 'RUB',
    blocked: false,
    sector: '',
  };
};

// Цифры подобраны так, чтобы сумма позиций совпадала с итогом портфеля
export const getMockPortfolio = (): Portfolio => {
  const positions: Position[] = [
    mockPosition('BBG004730N88', 'SBER', 'Сбербанк', 1500, 312.4, 64200),
    mockPosition('BBG004730RP1', 'GAZP', 'Газпром', 1200, 124.5, -12300),
    mockPosition('BBG006L8G4H1', 'YNDX', 'Яндекс', 85, 4120, 72400),
    mockPosition('BBG00475KHX6', 'LKOH', 'ЛУКОЙЛ', 38, 7428, 18000.5),
    mockPosition('BBG004130T75', 'OFZ26244', 'ОФЗ 26244', 200, 92.13, 3250, 'INSTRUMENT_TYPE_BOND'),
    mockPosition('BBG0013HGFT4', 'USD000UTSTOM', 'Доллар США', 300, 91.4, 1200, 'INSTRUMENT_TYPE_CURRENCY'),
  ];

  const totalValue = positions.reduce((acc, p) => acc + p.totalValue, 0);
  const totalYield = positions.reduce((acc, p) => acc + p.yieldProfit, 0);
  const invested = positions.reduce((acc, p) => acc + p.invested, 0);

  return {
    totalValue: +totalValue.toFixed(2),
    totalYield: +totalYield.toFixed(2),
    yieldPercent: invested > 0 ? +((totalYield / invested) * 100).toFixed(2) : 0,
    currency: 'RUB',
    positions,
    accountId: 'DEMO',
    accountName: 'Демо-счёт',
  };
};

// ============================================================================

// ==============================================================================

// ==============================================================================

// ==============================================================================
// 6. src/api/storage.ts
// ==============================================================================

// Хранилище: токен — в защищённом хранилище, настройки — в AsyncStorage.
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Portfolio, Prefs, Tab } from '../types';

// Базовые монеты, которые можно скрыть — совпадает с BASE_COINS из api/crypto
const VALID_BASE_COINS = ['bitcoin', 'ethereum'] as const;

const TOKEN_KEY = 'tinkoff_readonly_token';
const PREFS_KEY = 'prefs-v2';
const SNAPSHOT_KEY = 'portfolio-snapshot-v1';

export const saveToken = (token: string): Promise<void> =>
  SecureStore.setItemAsync(TOKEN_KEY, token.trim(), {
    keychainService: TOKEN_KEY,
  });

export const loadToken = async (): Promise<string> => {
  try {
    return (await SecureStore.getItemAsync(TOKEN_KEY, { keychainService: TOKEN_KEY })) ?? '';
  } catch {
    // Хранилище может быть сброшено системой — тогда просто нет токена
    return '';
  }
};

export const removeToken = (): Promise<void> =>
  SecureStore.deleteItemAsync(TOKEN_KEY, { keychainService: TOKEN_KEY });

export const DEFAULT_PREFS: Prefs = {
  defaultPeriod: 30,
  showBlocked: true,
  hideBelow: 0,
  refreshOnOpen: true,
  autoRefresh: true,
  themeMode: 'dark',
  accent: 'gold',
  wallpaper: 'none',
  payoutNotify: true,
  materialYou: false,
  textSize: 'normal',
  tabOrder: ['portfolio', 'goal', 'analytics', 'settings'],
  sortBy: 'value',
  profitFilter: 'all',
  search: '',
  cryptoEnabled: true,
  refreshIntervalSec: 60,
  hideBalances: false,
  cryptoCurrency: 'rub',
  cryptoCoins: [],
  cryptoHiddenBase: [],
  calendarSoonDays: 14,
  defaultAnalyticsView: 'positions',
  defaultTab: 'portfolio',
  calendarShowCoupons: true,
  taxRate: 13,
  forecastEnabled: true,
  cryptoDays: 365,
  chartSmoothing: 5,
  chartHeight: 'normal',
  goalIncome: 50000,
  goalYear: new Date().getFullYear() + 5,
  goalDate: null,
  goalMonthlyAdd: 0,
  goalInflation: null,
  goalYield: null,

  // Первый запуск: свежая установка всегда проходит онбординг
  onboarded: false,
  lang: 'ru',
  lockEnabled: true,
  biometricEnabled: false,
};

// Валидаторы для полей нового формата — чтобы старые сохранения не ломали типы
const VALID_THEMES = ['dark', 'light', 'system', 'glass'] as const;
const VALID_ACCENTS = [
  'gold', 'amber', 'copper', 'green', 'blue', 'purple', 'red', 'orange', 'teal', 'pink',
  'lime', 'indigo', 'cyan', 'magenta', 'brown', 'steel',
] as const;
const VALID_TEXT_SIZES = ['small', 'normal', 'large'] as const;
const VALID_WALLPAPERS = [
  'none', 'live', 'circles', 'stripes', 'triangles', 'grid', 'waves', 'orbit', 'rhombus', 'chaos', 'mosaic',
] as const;
const VALID_SORT = ['value', 'yield', 'name', 'type'] as const;
const VALID_PROFIT_FILTER = ['all', 'profit', 'loss'] as const;
const VALID_PERIODS = [7, 30, 90, 180, 365, 'all'] as const;
const VALID_CRYPTO_DAYS = [7, 30, 90, 180, 365] as const;
const VALID_CHART_SMOOTHING = [0, 5, 10] as const;
const VALID_CHART_HEIGHTS = ['compact', 'normal', 'big'] as const;
const VALID_REFRESH = [30, 60, 120] as const;
const VALID_CRYPTO_CURRENCIES = ['rub', 'usd'] as const;
const VALID_SOON_DAYS = [7, 14, 30] as const;
const VALID_ANALYTICS_VIEWS = ['positions', 'sectors', 'income', 'calendar'] as const;
const VALID_TABS: readonly string[] = ['portfolio', 'goal', 'analytics', 'settings'];

const oneOf = <T,>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

export const loadPrefs = async (): Promise<Prefs> => {
  try {
    // Пробуем новый ключ, затем миграция со старого
    let raw = await AsyncStorage.getItem(PREFS_KEY);
    if (!raw) {
      const legacy = await AsyncStorage.getItem('prefs-v1');
      if (legacy) {
        raw = legacy;
        // Переносим в новый ключ и удаляем старый
        await AsyncStorage.setItem(PREFS_KEY, legacy).catch(() => undefined);
        await AsyncStorage.removeItem('prefs-v1').catch(() => undefined);
      }
    }
    if (!raw) return DEFAULT_PREFS;

    const parsed = JSON.parse(raw) as Partial<Prefs>;
    const merged: Prefs = { ...DEFAULT_PREFS, ...parsed };

    // Чистим поля от невалидных значений
    merged.defaultPeriod = oneOf(merged.defaultPeriod, VALID_PERIODS, 30);
    merged.themeMode = oneOf(merged.themeMode, VALID_THEMES, 'dark');
    merged.accent = oneOf(merged.accent, VALID_ACCENTS, 'gold');
    merged.wallpaper = oneOf(merged.wallpaper, VALID_WALLPAPERS, 'none');
    merged.payoutNotify = merged.payoutNotify !== false;
    merged.materialYou = merged.materialYou === true;
    merged.textSize = oneOf(merged.textSize, VALID_TEXT_SIZES, 'normal');
    merged.sortBy = oneOf(merged.sortBy, VALID_SORT, 'value');
    merged.profitFilter = oneOf(merged.profitFilter, VALID_PROFIT_FILTER, 'all');
    merged.search = ''; // поиск по позициям между запусками не восстанавливаем
    merged.cryptoEnabled = merged.cryptoEnabled !== false;
    merged.refreshIntervalSec = oneOf(merged.refreshIntervalSec, VALID_REFRESH, 60);
    merged.hideBalances = merged.hideBalances === true;
    merged.cryptoCurrency = oneOf(merged.cryptoCurrency, VALID_CRYPTO_CURRENCIES, 'rub');
    merged.calendarSoonDays = oneOf(merged.calendarSoonDays, VALID_SOON_DAYS, 14);
    merged.defaultAnalyticsView = oneOf(merged.defaultAnalyticsView, VALID_ANALYTICS_VIEWS, 'positions');
    merged.defaultTab = oneOf(merged.defaultTab, VALID_TABS as readonly Tab[], 'portfolio');
    merged.calendarShowCoupons = merged.calendarShowCoupons !== false;
    merged.taxRate = merged.taxRate === 15 ? 15 : 13;
    merged.forecastEnabled = merged.forecastEnabled !== false;
    merged.cryptoDays = oneOf(merged.cryptoDays, VALID_CRYPTO_DAYS, 365);
    merged.chartSmoothing = oneOf(merged.chartSmoothing, VALID_CHART_SMOOTHING, 5);
    merged.chartHeight = oneOf(merged.chartHeight, VALID_CHART_HEIGHTS, 'normal');
    // Свои монеты: чистим от мусора, не больше 8 штук
    merged.cryptoCoins = Array.isArray(merged.cryptoCoins)
      ? merged.cryptoCoins
          .filter(
            (c): c is { id: string; name: string; symbol: string } =>
              !!c &&
              typeof c.id === 'string' && c.id.length > 0 && c.id.length < 64 &&
              typeof c.name === 'string' && c.name.length < 64 &&
              typeof c.symbol === 'string' && c.symbol.length < 16,
          )
          .slice(0, 8)
      : [];
    // Скрытые базовые монеты: только известные id, без повторов
    merged.cryptoHiddenBase = Array.isArray(merged.cryptoHiddenBase)
      ? [...new Set((merged.cryptoHiddenBase as unknown[]).filter((id): id is string => typeof id === 'string' && (VALID_BASE_COINS as readonly string[]).includes(id)))]
      : [];
    merged.hideBelow = Number.isFinite(merged.hideBelow) ? Math.max(0, merged.hideBelow) : 0;
    merged.goalIncome = Number.isFinite(merged.goalIncome) && merged.goalIncome > 0 ? merged.goalIncome : 50000;
    merged.goalYear = Number.isFinite(merged.goalYear) ? merged.goalYear : new Date().getFullYear() + 5;
    // Своя дата цели: только реальная дата формата YYYY-MM-DD, иначе null.
    // Старые сохранения поля не содержат — это нормально, бейдж просто не показывается.
    const goalDateMatch = typeof merged.goalDate === 'string'
      ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(merged.goalDate)
      : null;
    let goalDateOk = false;
    if (goalDateMatch) {
      const gy = Number(goalDateMatch[1]);
      const gm = Number(goalDateMatch[2]);
      const gd = Number(goalDateMatch[3]);
      const probe = new Date(Date.UTC(gy, gm - 1, gd));
      goalDateOk = probe.getUTCFullYear() === gy && probe.getUTCMonth() === gm - 1 && probe.getUTCDate() === gd;
    }
    merged.goalDate = goalDateOk ? merged.goalDate : null;
    merged.goalMonthlyAdd = Number.isFinite(merged.goalMonthlyAdd) ? merged.goalMonthlyAdd : 0;
    // Инфляция ограничена разумным коридором: при значениях ниже -100 % рост
  // пополнений уходил в отрицательные степени и прогноз становился NaN
  merged.goalInflation =
    typeof merged.goalInflation === 'number' && Number.isFinite(merged.goalInflation) && merged.goalInflation >= -50 && merged.goalInflation <= 50
      ? merged.goalInflation
      : null;
  // Своя доходность цели: 0–100 % нетто, иначе считаем по факту (null)
  merged.goalYield =
    typeof merged.goalYield === 'number' && Number.isFinite(merged.goalYield) && merged.goalYield > 0 && merged.goalYield <= 100
      ? merged.goalYield
      : null;

  // Первый запуск и защита. У старой установки флага нет — тогда считаем,
  // что онбординг пройден: обновление не должно выкидывать на приветствие.
  merged.onboarded = merged.onboarded === true;
  merged.lang = merged.lang === 'en' ? 'en' : 'ru';
  merged.lockEnabled = merged.lockEnabled === true;
  merged.biometricEnabled = merged.biometricEnabled === true;

    // Порядок вкладок должен содержать все четыре известные вкладки без повторов
    if (
      !Array.isArray(merged.tabOrder) ||
      merged.tabOrder.length !== 4 ||
      new Set(merged.tabOrder).size !== 4 ||
      !merged.tabOrder.every((t) => VALID_TABS.includes(t))
    ) {
      merged.tabOrder = DEFAULT_PREFS.tabOrder;
    }
    return merged;
  } catch {
    return DEFAULT_PREFS;
  }
};

export const savePrefs = async (prefs: Prefs): Promise<void> => {
  try {
    await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Не удалось сохранить — настройки останутся до перезапуска
  }
};

// Офлайн-снимок: последний удачно загруженный портфель. Нужен, чтобы при потере сети
// показать реальные цифры с пометкой «Нет сети», а не пустой экран с ошибкой.
export interface PortfolioSnapshot {
  portfolio: Portfolio;
  at: number;
}

export const saveSnapshot = async (portfolio: Portfolio): Promise<void> => {
  try {
    const value: PortfolioSnapshot = { portfolio, at: Date.now() };
    await AsyncStorage.setItem(SNAPSHOT_KEY, JSON.stringify(value));
  } catch {
    // Кэш по best-effort: при переполнении хранилища работаем без офлайн-снимка.
  }
};

export const loadSnapshot = async (): Promise<PortfolioSnapshot | null> => {
  try {
    const raw = await AsyncStorage.getItem(SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PortfolioSnapshot;
    if (!parsed?.portfolio || !Number.isFinite(parsed.at)) return null;
    return parsed;
  } catch {
    return null;
  }
};

/** Удалить офлайн-снимок вместе с токеном или при очистке кэша. */
export const removeSnapshot = (): Promise<void> =>
  AsyncStorage.removeItem(SNAPSHOT_KEY).catch(() => undefined);

/** Полное удаление локальных данных (токен + настройки + офлайн-снимок) */
export const clearAll = async (): Promise<void> => {
  await Promise.all([
    removeToken().catch(() => undefined),
    AsyncStorage.multiRemove([PREFS_KEY, 'prefs-v1', SNAPSHOT_KEY]).catch(() => undefined),
  ]);
};

// ============================================================================

// ==============================================================================

// ==============================================================================

// ==============================================================================
// 7. src/api/client.ts  <<< ГЛАВНЫЙ ФАЙЛ: сеть и логика T-Invest
// ==============================================================================

// T-Invest API (T-Investments) client
// REST over gRPC contracts: POST {base}/{Service}/{Method} with a JSON body.
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios, { AxiosError } from 'axios';

import type {
  Account,
  HistoryPoint,
  HistoryResult,
  InstrumentInfo,
  MoneyValue,
  Portfolio,
  PortfolioResponse,
  Position,
  Quotation,
  RawPosition,
} from '../types';
import { quotationToNumber } from '../utils/format';
import { isCashPosition } from '../utils/instruments';

// Current API domain. The old tinkoff.ru addresses redirect here,
// but calling it directly is more reliable — no extra redirect on every request.
//
// IMPORTANT about the path format: /rest/{package}.{Service}/{Method}
// The service name is attached to the package with a DOT, and the only slash
// goes before the method name.
//   correct:   /rest/tinkoff.public.invest.api.contract.v1.UsersService/GetAccounts
//   wrong: /rest/tinkoff.public.invest.api.contract.v1/UsersService/GetAccounts → 404
//
// Because of this, axios's baseURL cannot be used: it always inserts a "/"
// between the base and the path, while we need the slash AFTER the dot. So the
// URL is built entirely in methodUrl(), and requests go to an absolute URL.
export const API_HOST = 'https://invest-public-api.tbank.ru';
export const API_PREFIX = '/rest';
export const API_PACKAGE = 'tinkoff.public.invest.api.contract.v1';
const TIMEOUT = 20000;

// Full method URL: {host}{/rest}/{package}.{Service}/{Method}
export const methodUrl = (service: string, method: string): string =>
  `${API_HOST}${API_PREFIX}/${API_PACKAGE}.${service}/${method}`;

// An error that can be shown to the user as is
export class ApiError extends Error {
  status: number;
  code?: number;
  constructor(message: string, status = 0, code?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
  get isAuth(): boolean {
    return this.status === 401 || this.status === 403 || this.code === 40002 || this.code === 40003;
  }
}

const api = axios.create({
  timeout: TIMEOUT,
  headers: { 'Content-Type': 'application/json' },
});

const authHeaders = (token: string) => ({ Authorization: `Bearer ${token.trim()}` });

// Error codes from the official T-Invest API table
const ERROR_CODES: Record<number, string> = {
  40001: 'некорректный запрос',
  40002: 'у токена нет нужных прав (нужен доступ «только чтение»)',
  40003: 'токен неверный или истёк',
  40004: 'слишком много запросов, попробуйте позже',
  50001: 'внутренняя ошибка сервера брокера',
  50002: 'сервис временно недоступен',
  50004: 'счёт не найден',
  50005: 'лимит запросов исчерпан',
};

// Turn any error into clear Russian text
export const describeError = (e: unknown): string => {
  if (e instanceof ApiError) return e.message;
  if (axios.isAxiosError(e)) {
    const ax = e as AxiosError<{ message?: string; code?: number; description?: string }>;
    if (ax.code === 'ECONNABORTED' || /timeout/i.test(ax.message)) {
      return 'сервер не ответил вовремя — попробуйте ещё раз';
    }
    // A network error in RN almost never means "no internet"; it usually indicates a TLS/DNS failure
    if (ax.code === 'ERR_NETWORK' || /network error/i.test(ax.message)) {
      return 'не удалось установить защищённое соединение с сервером Т-Инвестиций (проверьте интернет или VPN)';
    }
    const status = ax.response?.status;
    const code = Number(ax.response?.data?.code);
    if (ERROR_CODES[code]) return ERROR_CODES[code];
    if (status === 401 || status === 403) return 'токен неверный, истёк или без прав чтения';
    if (status === 429) return 'слишком много запросов, попробуйте позже';
    if (status && status >= 500) return 'сервер брокера временно недоступен';
    const msg = ax.response?.data?.message;
    if (msg) return msg;
    return ax.message || 'ошибка запроса';
  }
  if (e instanceof Error) return e.message;
  return 'неизвестная ошибка';
};

const toApiError = (e: unknown): ApiError => {
  if (e instanceof ApiError) return e;
  if (axios.isAxiosError(e)) {
    const status = e.response?.status ?? 0;
    const code = Number(e.response?.data?.code) || undefined;
    return new ApiError(describeError(e), status, code);
  }
  return new ApiError(describeError(e));
};

// Generic POST to any API service using an absolute URL.
// An absolute URL is mandatory: axios would join a relative path with a "/",
// whereas T-Invest requires a dot between the package and the service name.
//
// Retry the request on network failures and 5xx errors (except 401/403/404):
// up to 3 attempts with pauses of 400 → 900 → 2000 ms. This smooths over brief
// mobile network drops and occasional 500s from the broker.
const RETRY_DELAYS = [400, 900, 2000];

const shouldRetry = (e: unknown): boolean => {
  if (e instanceof ApiError) {
    // Don't retry auth errors and "not found" — these are not transient errors
    if (e.isAuth || e.status === 404) return false;
    return e.status === 0 || e.status >= 500 || e.status === 429;
  }
  if (axios.isAxiosError(e)) {
    const ax = e as AxiosError;
    return (
      ax.code === 'ECONNABORTED' ||
      ax.code === 'ERR_NETWORK' ||
      ax.code === 'ETIMEDOUT' ||
      /timeout|network error/i.test(ax.message)
    );
  }
  return false;
};

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

const post = async <T>(
  service: string,
  method: string,
  token: string,
  body: Record<string, unknown>,
): Promise<T> => {
  let lastError: unknown;
  for (let attempt = 0; attempt <= RETRY_DELAYS.length; attempt++) {
    try {
      const res = await api.post<T>(methodUrl(service, method), body, {
        headers: authHeaders(token),
      });
      return res.data;
    } catch (raw) {
      lastError = raw;
      const err = toApiError(raw);
      if (attempt === RETRY_DELAYS.length || !shouldRetry(err)) throw err;
      await wait(RETRY_DELAYS[attempt]);
    }
  }
  throw toApiError(lastError);
};

// ---------- Accounts ----------

export const fetchAccounts = async (token: string): Promise<Account[]> => {
  const data = await post<{ accounts?: Account[] }>('UsersService', 'GetAccounts', token, {});
  return (data.accounts ?? []).filter((a) => a && typeof a.id === 'string');
};

const isOpen = (a: Account) => !a.status || a.status === 'ACCOUNT_STATUS_OPEN';
const isFull = (a: Account) => a.accessLevel === 'ACCOUNT_ACCESS_LEVEL_FULL_ACCESS';

// Account selection: first an open one with full access, then any open one, then any
export const pickAccount = (accounts: Account[]): Account | null => {
  if (!accounts.length) return null;
  const open = accounts.filter(isOpen);
  const pool = open.length ? open : accounts;
  return pool.find(isFull) ?? pool[0];
};

// ---------- Instruments ----------

type InstrumentKind = 'share' | 'bond' | 'etf' | 'currency' | 'futures' | 'option';

const methodByKind: Record<InstrumentKind, { method: string; idField: string }> = {
  // The ...By methods are not available on this API (they return empty fields or 400),
  // so we use full instrument lists with an in-memory cache.
  share: { method: 'Shares', idField: 'figi' },
  bond: { method: 'Bonds', idField: 'figi' },
  etf: { method: 'Etfs', idField: 'figi' },
  currency: { method: 'Currencies', idField: 'figi' },
  futures: { method: 'Futures', idField: 'figi' },
  option: { method: 'Options', idField: 'figi' },
};

const kindByType = (type?: string): InstrumentKind | null => {
  const t = (type || '').toUpperCase().replace('INSTRUMENT_TYPE_', '');
  switch (t) {
    case 'SHARE':
      return 'share';
    case 'BOND':
      return 'bond';
    case 'ETF':
      return 'etf';
    case 'CURRENCY':
      return 'currency';
    case 'FUTURES':
      return 'futures';
    case 'OPTION':
      return 'option';
    default:
      return null;
  }
};

// Reference data cache: in memory (a promise, so that parallel requests are not duplicated)
// and on disk (AsyncStorage) for 24 hours. The reference data is large (~2 MB of JSON),
// so only the needed fields are saved to disk.
const DICT_TTL_MS = 24 * 60 * 60 * 1000;
const DICT_KEY_PREFIX = 'instr-dict-v2:';
const DICT_FIELDS = ['figi', 'uid', 'ticker', 'name', 'lot', 'currency', 'sector'] as const;

type DictEntry = { at: number; promise: Promise<Map<string, InstrumentInfo>> };
const instrumentsCache = new Map<string, DictEntry>();

type StoredDict = { savedAt: number; items: InstrumentInfo[] };

const compactItem = (item: InstrumentInfo): InstrumentInfo => {
  const out: Record<string, unknown> = {};
  for (const f of DICT_FIELDS) {
    const v = item[f];
    if (v !== undefined && v !== null && v !== '') out[f] = v;
  }
  return out as InstrumentInfo;
};

const buildDictMap = (items: InstrumentInfo[]): Map<string, InstrumentInfo> => {
  const map = new Map<string, InstrumentInfo>();
  for (const item of items) {
    if (!item) continue;
    if (item.figi) map.set(item.figi, item);
    if (item.uid) map.set(item.uid, item);
  }
  return map;
};

const readStoredDict = async (kind: InstrumentKind): Promise<StoredDict | null> => {
  try {
    const raw = await AsyncStorage.getItem(DICT_KEY_PREFIX + kind);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredDict;
    return parsed && Array.isArray(parsed.items) ? parsed : null;
  } catch {
    return null;
  }
};

const writeStoredDict = async (kind: InstrumentKind, items: InstrumentInfo[]): Promise<void> => {
  try {
    const value: StoredDict = { savedAt: Date.now(), items };
    await AsyncStorage.setItem(DICT_KEY_PREFIX + kind, JSON.stringify(value));
  } catch {
    // Storage is unavailable or full — run without the disk cache
  }
};

const fetchDictionaryFromApi = async (token: string, kind: InstrumentKind): Promise<InstrumentInfo[]> => {
  const { method } = methodByKind[kind];
  const data = await post<Record<string, InstrumentInfo[]>>('InstrumentsService', method, token, {});
  const listKey = method.charAt(0).toLowerCase() + method.slice(1);
  const list: InstrumentInfo[] =
    (data.instruments as InstrumentInfo[]) ?? (data[listKey] as InstrumentInfo[]) ?? [];
  return list.filter(Boolean).map(compactItem);
};

const loadInstrumentDictionary = (
  token: string,
  kind: InstrumentKind,
): Promise<Map<string, InstrumentInfo>> => {
  const cached = instrumentsCache.get(kind);
  if (cached && Date.now() - cached.at < DICT_TTL_MS) return cached.promise;

  const request = (async () => {
    // Disk first: if the reference data is fresh, no network is needed
    const stored = await readStoredDict(kind);
    if (stored && Date.now() - stored.savedAt < DICT_TTL_MS) {
      return buildDictMap(stored.items);
    }
    try {
      const items = await fetchDictionaryFromApi(token, kind);
      void writeStoredDict(kind, items);
      return buildDictMap(items);
    } catch (e) {
      // Network is unavailable, but an old copy of the reference data is on disk — better than nothing
      if (stored) return buildDictMap(stored.items);
      throw e;
    }
  })();

  instrumentsCache.set(kind, { at: Date.now(), promise: request });
  // A failed load is not kept: the next refresh will request the reference data again
  request.catch(() => {
    if (instrumentsCache.get(kind)?.promise === request) instrumentsCache.delete(kind);
  });
  return request;
};

// Fetch the ticker, name, lot, and currency that are missing from the GetPortfolio response.
// They are taken from the reference data — the ...By method returns empty values on this API.
const fetchInstrumentInfo = async (
  token: string,
  position: RawPosition,
): Promise<InstrumentInfo | null> => {
  const kind = kindByType(position.instrumentType);
  if (!kind) return null;
  try {
    const map = await loadInstrumentDictionary(token, kind);
    const key = position.figi || position.instrumentUid;
    if (key) {
      const found = map.get(key) || (position.instrumentUid ? map.get(position.instrumentUid) : undefined);
      if (found) return found;
    }
  } catch {
    // Reference data unavailable — the app will show the ticker from GetPortfolio
  }
  return null;
};

// ---------- Portfolio ----------

const posCurrency = (p: RawPosition): string =>
  p.currentPrice?.currency || p.averagePositionPrice?.currency || 'RUB';

// Three-letter currency code → uppercase. The API returns "rub", the app needs "RUB".
const normalizeCurrency = (c?: string): string => {
  const v = (c || '').trim().toUpperCase();
  return v.length === 3 ? v : '';
};

// ---------- Currency rates against the ruble ----------
// We take the last price of Moscow Exchange currency pairs (TOM settlement), cached for 10 minutes.
// Without a rate, positions and payouts in that currency cannot be added to rubles — see fxMissing.
const FX_PAIRS: Array<{ code: string; ticker: string }> = [
  { code: 'USD', ticker: 'USD000UTSTOM' },
  { code: 'EUR', ticker: 'EUR_RUB__TOM' },
  { code: 'CNY', ticker: 'CNYRUB_TOM' },
];
const FX_TTL_MS = 10 * 60 * 1000;
let fxCache: { at: number; rates: Record<string, number> } | null = null;

export const fetchRubRates = async (token: string): Promise<Record<string, number>> => {
  if (fxCache && Date.now() - fxCache.at < FX_TTL_MS) return fxCache.rates;
  const rates: Record<string, number> = { RUB: 1 };

  // Фолбэк на ЦБ РФ: не у всех токенов есть доступ к FindInstrument, а курс
  // нужен для пересчёта стоимости в $ / € / ¥. ЦБ отдаёт «сколько рублей за
  // единицу» — то же, что нам нужно. Если и он недоступен, остаются рубли.
  const cbrFallback = async (): Promise<void> => {
    // Дозапрашиваем ЦБ, если хотя бы одной из трёх валют не хватает: раньше
    // проверка «больше одного курса» пропускала фолбэк, когда приходил только USD,
    // и EUR/CNY-позиции помечались как «курс неизвестен» на все 10 минут кэша
    if (FX_PAIRS.every((p) => rates[p.code])) return;
    try {
      const res = await fetch('https://www.cbr-xml-daily.ru/daily_json.js');
      const json = (await res.json()) as { Valute?: Record<string, { Value?: number; Nominal?: number }> };
      for (const code of ['USD', 'EUR', 'CNY']) {
        const v = json.Valute?.[code];
        if (!v || !v.Value || !v.Nominal) continue;
        const perUnit = v.Value / v.Nominal;
        if (perUnit > 0) rates[code] = perUnit;
      }
    } catch {
      // сети нет — считаем только в рублях
    }
  };

  try {
    const found = await Promise.all(
      FX_PAIRS.map(async (pair) => {
        const data = await post<{ instruments?: Array<{ figi?: string; ticker?: string }> }>(
          'InstrumentsService',
          'FindInstrument',
          token,
          { query: pair.ticker, instrumentKind: 'INSTRUMENT_TYPE_CURRENCY', apiTradeOnly: false },
        );
        const hit = (data.instruments ?? []).find((i) => i.ticker === pair.ticker && i.figi);
        return { code: pair.code, figi: hit?.figi ?? '' };
      }),
    );
    const figis = found.map((f) => f.figi).filter(Boolean);
    if (figis.length) {
      const prices = await post<{ lastPrices?: Array<{ figi?: string; price?: Quotation }> }>(
        'MarketDataService',
        'GetLastPrices',
        token,
        { instrumentId: figis },
      );
      for (const f of found) {
        if (!f.figi) continue;
        const price = quotationToNumber(prices.lastPrices?.find((lp) => lp.figi === f.figi)?.price);
        if (price > 0) rates[f.code] = price;
      }
    }
  } catch {
    // Rates not received: only rubles remain, foreign-currency positions are flagged fxMissing
  }
  await cbrFallback();
  // В кэш — только полный набор курсов. Неполный держим в памяти на один запрос:
  // иначе EUR/CNY-позиции «теряли» стоимость на все 10 минут
  if (FX_PAIRS.every((p) => rates[p.code])) fxCache = { at: Date.now(), rates };
  return rates;
};

const buildPosition = (
  raw: RawPosition,
  info: InstrumentInfo | null,
  rates: Record<string, number>,
): Position | null => {
  const quantity = quotationToNumber(raw.quantity);
  if (!quantity) return null;

  const currentPrice = quotationToNumber(raw.currentPrice);
  const avgPriceRaw = quotationToNumber(raw.averagePositionPriceFifo ?? raw.averagePositionPrice);
  const totalValue = quantity * currentPrice;

  // Profit: if the API returned expectedYield — use it, otherwise compute it from the average price
  const apiYield = raw.expectedYield ? quotationToNumber(raw.expectedYield) : null;
  const yieldProfit =
    apiYield !== null && Number.isFinite(apiYield)
      ? apiYield
      : avgPriceRaw > 0
        ? totalValue - quantity * avgPriceRaw
        : 0;

  // No current price — profit is unknown: show 0, not −100 %
  const priceKnown = currentPrice > 0;
  const profit = priceKnown ? yieldProfit : 0;
  // Invested = current value minus profit; without a price, use the average purchase cost
  const invested = priceKnown ? totalValue - profit : quantity * avgPriceRaw;

  const figi = raw.figi || raw.instrumentUid || '';
  const rawTicker = info?.ticker || raw.ticker || '';
  const ticker = rawTicker.toUpperCase();
  // Пустое название оставляем пустым: экран подставит читаемый вариант (displayName)
  const name = info?.name || raw.name || '';

  // The ruble balance arrives as a separate position with no entry in the reference data
  const cash = isCashPosition(figi, rawTicker, name);
  const rubles = figi === 'RUB000UTSTOM' || rawTicker === 'RUB000UTSTOM';

  // All of the position's money is converted to rubles at the current rate. The price per security stays in the security's currency.
  const priceCur = normalizeCurrency(posCurrency(raw)) || normalizeCurrency(info?.currency) || 'RUB';
  const rate = priceCur === 'RUB' ? 1 : rates[priceCur] ?? null;
  const fxMissing = rate === null;
  const k = rate ?? 0;

  return {
    figi,
    ticker: ticker || figi.slice(0, 6).toUpperCase() || 'ASSET',
    name: rubles ? 'Рубли' : name,
    quantity,
    lot: info?.lot || 1,
    currentPrice,
    totalValue: totalValue * k,
    invested: (cash ? totalValue : Math.max(invested, 0)) * k,
    yieldProfit: (cash ? 0 : profit) * k,
    yieldPercent: cash || invested <= 0 ? 0 : (profit / invested) * 100,
    type: raw.instrumentType || (cash ? 'currency' : ''),
    currency: priceCur,
    blocked: Boolean(raw.blocked),
    sector: info?.sector || '',
    fxMissing,
  };
};

// Sum of all portfolio sections — fallback for when totalAmountPortfolio is empty
const sumSections = (raw: PortfolioResponse): { value: number; currency?: string } => {
  const fields: Array<keyof PortfolioResponse> = [
    'totalAmountShares',
    'totalAmountBonds',
    'totalAmountEtf',
    'totalAmountCurrencies',
    'totalAmountFutures',
    'totalAmountOptions',
    'totalAmountSp',
  ];
  let value = 0;
  let currency: string | undefined;
  for (const f of fields) {
    const mv = raw[f] as { units?: string | number; nano?: number; currency?: string } | undefined;
    if (!mv) continue;
    value += quotationToNumber(mv as Quotation);
    currency = currency || mv.currency;
  }
  return { value, currency };
};

export const fetchPortfolio = async (
  token: string,
  accountId?: string,
  withInstruments = true,
): Promise<Portfolio> => {
  const accounts = await fetchAccounts(token);
  const account = accountId ? accounts.find((a) => a.id === accountId) ?? null : pickAccount(accounts);
  if (!accountId && !account) throw new ApiError('Нет активных брокерских счетов');
  const acc = account ?? { id: accountId as string };
  if (!acc.id) throw new ApiError('Не удалось определить счёт');

  const data = await post<PortfolioResponse>(
    'OperationsService',
    'GetPortfolio',
    token,
    { accountId: acc.id },
  );

  const rawPositions = data.positions ?? [];

  // Ticker/name/lot are fetched in parallel, but an error does not fail the whole load
  let infos: Array<InstrumentInfo | null> = rawPositions.map(() => null);
  if (withInstruments) {
    infos = await Promise.all(
      rawPositions.map((p) => fetchInstrumentInfo(token, p)),
    );
  }

  const positions: Position[] = [];
  const byKey = new Map<string, Position>();
  const rates = await fetchRubRates(token);

  rawPositions.forEach((p, i) => {
    const pos = buildPosition(p, infos[i], rates);
    if (!pos) return;
    // The same instrument may arrive twice (for example, in different trading modes)
    const key = `${pos.figi}|${pos.currency}`;
    const existing = byKey.get(key);
    if (existing) {
      existing.quantity += pos.quantity;
      existing.totalValue += pos.totalValue;
      existing.invested += pos.invested;
      existing.yieldProfit += pos.yieldProfit;
      existing.yieldPercent =
        existing.invested > 0 ? (existing.yieldProfit / existing.invested) * 100 : 0;
      existing.blocked = existing.blocked || pos.blocked;
      return;
    }
    byKey.set(key, pos);
    positions.push(pos);
    return;
  });

  const positionsTotal = positions.reduce((acc, p) => acc + p.totalValue, 0);
  const section = sumSections(data);
  // totalAmountPortfolio is the full sum of the sections; it must not be added to them (the result would be doubled).
  // It is the total itself; the sections are a fallback if the API did not send it
  const apiTotal = quotationToNumber(data.totalAmountPortfolio) || section.value;
  // The portfolio total from the API may not include blocked securities —
  // take the larger of the two so that the tab does not show a smaller number
  const totalValue = Math.max(apiTotal, positionsTotal, 0);
  const totalYield = positions.reduce((acc, p) => acc + p.yieldProfit, 0);
  // The ruble balance is not counted as invested: otherwise it dilutes the portfolio's yield
  const investedTotal = positions
    .filter((p) => !isCashPosition(p.figi, p.ticker, p.name))
    .reduce((acc, p) => acc + p.invested, 0);

  return {
    totalValue: +totalValue.toFixed(2),
    totalYield: +totalYield.toFixed(2),
    yieldPercent: investedTotal > 0 ? +((totalYield / investedTotal) * 100).toFixed(2) : 0,
    currency: normalizeCurrency(data.totalAmountPortfolio?.currency) || normalizeCurrency(section.currency) || 'RUB',
    positions,
    accountId: acc.id,
    accountName: acc.name || acc.id,
  };
};

// Token check without loading the whole portfolio — fast and safe
export const checkToken = async (token: string): Promise<{ accounts: number; account: Account | null }> => {
  if (!token.trim()) throw new ApiError('Токен пустой');
  const accounts = await fetchAccounts(token);
  return { accounts: accounts.length, account: pickAccount(accounts) };
};

// ---------- Portfolio history (chart) ----------
// Daily values are reconstructed BACKWARD from today's state:
// today's security quantities and ruble balance are known (GetPortfolio),
// while the operations over the period (GetOperations) tell what changed on each day.
// Daily closing prices are taken from GetCandles.
// Not verified on a live account: quantities in operations are assumed to be whole units.

const CASH_FIGI = 'RUB000UTSTOM';
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_PARALLEL_CANDLES = 5;

const dayKey = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
const isoDate = (ms: number): string => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
const round2 = (v: number): number => Math.round(v * 100) / 100;

// An operation type may arrive as OPERATION_TYPE_BUY or as BUY — normalize it to the short form
const opKind = (type?: string): string => (type || '').toUpperCase().replace('OPERATION_TYPE_', '');

const SECURITY_PLUS = new Set(['BUY', 'BUY_CARD', 'INPUT_SECURITIES']);
const SECURITY_MINUS = new Set(['SELL', 'SELL_CARD', 'OUTPUT_SECURITIES']);

interface RawOperation {
  figi?: string;
  operationType?: string;
  state?: string;
  date?: string;
  quantity?: string | number;
  payment?: MoneyValue;
}

const fetchOperations = async (
  token: string,
  accountId: string,
  from: number,
  to: number,
): Promise<RawOperation[]> => {
  const data = await post<{ operations?: RawOperation[] }>('OperationsService', 'GetOperations', token, {
    accountId,
    from: isoDate(from),
    to: isoDate(to),
  });
  // Cancelled and unfinished operations are excluded from the history
  return (data.operations ?? []).filter(
    (o) => o && (!o.state || o.state === 'OPERATION_STATE_EXECUTED'),
  );
};

const fetchDailyClosesOnce = async (
  token: string,
  figi: string,
  from: number,
  to: number,
): Promise<Map<string, number>> => {
  const data = await post<{ candles?: Array<{ time?: string; close?: Quotation }> }>(
    'MarketDataService',
    'GetCandles',
    token,
    { instrumentId: figi, from: isoDate(from), to: isoDate(to), interval: 'CANDLE_INTERVAL_DAY' },
  );
  const map = new Map<string, number>();
  for (const c of data.candles ?? []) {
    if (!c.time) continue;
    const ms = Date.parse(c.time);
    const price = quotationToNumber(c.close);
    if (Number.isFinite(ms) && price > 0) map.set(dayKey(ms), price);
  }
  return map;
};

// Runs fn for all items, with no more than limit requests in parallel
// Диапазон дробим по году: длинные запросы (5 лет) API отклоняет, и график целиком пустой
const CHUNK_MS = 365 * DAY_MS;

const fetchOperationsChunked = async (
  token: string,
  accountId: string,
  from: number,
  to: number,
): Promise<RawOperation[]> => {
  const out: RawOperation[] = [];
  for (let a = from; a < to; a += CHUNK_MS) {
    out.push(...(await fetchOperations(token, accountId, a, Math.min(a + CHUNK_MS, to))));
  }
  return out;
};

const fetchDailyCloses = async (token: string, figi: string, from: number, to: number): Promise<Map<string, number>> => {
  const all = new Map<string, number>();
  for (let a = from; a < to; a += CHUNK_MS) {
    const part = await fetchDailyClosesOnce(token, figi, a, Math.min(a + CHUNK_MS, to));
    part.forEach((v, k) => all.set(k, v));
  }
  return all;
};

// Earliest date for "all time": T-Invest accounts cannot be older than this
const ALL_TIME_START = Date.UTC(2012, 0, 1);
// Longest series handed to a chart; longer ones are thinned out evenly
const MAX_CHART_POINTS = 400;

// Day of the first executed operation; falls back to one year back when there are none
const firstOperationDay = (ops: RawOperation[], now: number): number => {
  let first = Number.POSITIVE_INFINITY;
  for (const o of ops) {
    const t = Date.parse(o.date ?? '');
    if (Number.isFinite(t) && t < first) first = t;
  }
  if (!Number.isFinite(first)) return now - 365 * DAY_MS;
  return Math.max(Date.parse(dayKey(first) + 'T00:00:00Z'), ALL_TIME_START);
};

// Day candles with OHLC for a long range, requested year by year.
  // Произвольный интервал и ограничение количества свечей: на коротких периодах
// нужен часовой график, а не одна свеча в день
const fetchCandlesRange = async (
  token: string,
  figi: string,
  from: number,
  to: number,
  interval: 'CANDLE_INTERVAL_DAY' | 'CANDLE_INTERVAL_HOUR' | 'CANDLE_INTERVAL_15_MIN' = 'CANDLE_INTERVAL_DAY',
): Promise<{ candles?: Array<{ time?: string; open?: Quotation; high?: Quotation; low?: Quotation; close?: Quotation }> }> => {
  type RawCandle = { time?: string; open?: Quotation; high?: Quotation; low?: Quotation; close?: Quotation };
  const candles: RawCandle[] = [];
  // A failed chunk must not erase the candles already loaded
  for (let a = from; a < to; a += CHUNK_MS) {
    const b = Math.min(a + CHUNK_MS, to);
    try {
      const data = await post<{ candles?: RawCandle[] }>(
        'MarketDataService',
        'GetCandles',
        token,
        { instrumentId: figi, from: isoDate(a), to: isoDate(b), interval },
      );
      candles.push(...(data.candles ?? []));
    } catch {
      // The very first chunk failing with nothing loaded is a real error
      if (candles.length === 0 && b >= to) throw new ApiError('Не удалось загрузить свечи');
    }
  }
  return { candles };
};

const mapLimit = async <T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> => {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
};

export const fetchPortfolioHistory = async (
  token: string,
  accountId: string,
  positions: Position[],
  days: number,
): Promise<HistoryResult> => {
  const now = Date.now();
  // days <= 0 means "all time": operations are read from the earliest date the API has
  const wanted = days > 0 ? now - days * DAY_MS : 0;
  const ops = await fetchOperationsChunked(token, accountId, wanted || ALL_TIME_START, now);
  const from = wanted || firstOperationDay(ops, now);

  // Day grid: from the start of the period through today, inclusive
  const keys: string[] = [];
  for (let t = Date.parse(dayKey(from) + 'T00:00:00Z'); t <= now; t += DAY_MS) keys.push(dayKey(t));
  const n = keys.length;
  if (n < 2) return { points: [], missing: 0 };
  const indexOf = new Map(keys.map((k, i) => [k, i] as const));

  // Securities: everything currently in the portfolio, plus what was sold during the period
  const posByFigi = new Map<string, Position>();
  for (const p of positions) if (p.figi && p.figi !== CASH_FIGI) posByFigi.set(p.figi, p);
  const figis = new Set(posByFigi.keys());
  for (const o of ops) {
    const kind = opKind(o.operationType);
    if (o.figi && (SECURITY_PLUS.has(kind) || SECURITY_MINUS.has(kind))) figis.add(o.figi);
  }

  // Changes for each day: securities (units), rubles, and deposits/withdrawals
  const qtyChange = new Map<string, Float64Array>();
  const cashChange = new Float64Array(n);
  const depChange = new Float64Array(n);
  const changeFor = (figi: string): Float64Array => {
    let arr = qtyChange.get(figi);
    if (!arr) {
      arr = new Float64Array(n);
      qtyChange.set(figi, arr);
    }
    return arr;
  };

  for (const o of ops) {
    const ms = Date.parse(o.date ?? '');
    if (!Number.isFinite(ms)) continue;
    const i = indexOf.get(dayKey(ms));
    if (i === undefined) continue;

    const kind = opKind(o.operationType);
    // Cash flows in rubles only: foreign-currency operations are not counted in this calculation
    const payment =
      o.payment && normalizeCurrency(o.payment.currency) === 'RUB' ? quotationToNumber(o.payment) : 0;
    cashChange[i] += payment;
    if (kind === 'INPUT') depChange[i] += Math.abs(payment);
    if (kind === 'OUTPUT') depChange[i] -= Math.abs(payment);

    if (o.figi && (SECURITY_PLUS.has(kind) || SECURITY_MINUS.has(kind))) {
      const q = Math.abs(Number(o.quantity ?? 0)) || 0;
      changeFor(o.figi)[i] += SECURITY_PLUS.has(kind) ? q : -q;
    }
  }

  // Rubles: today's value is known; going backward, subtract the movements
  const cashNow = positions.find((p) => p.figi === CASH_FIGI)?.totalValue ?? 0;
  const cash = new Float64Array(n);
  cash[n - 1] = cashNow;
  for (let i = n - 1; i >= 1; i--) cash[i - 1] = cash[i] - cashChange[i];

  // Net deposits since the start of the period (cumulative)
  const dep = new Float64Array(n);
  let depAcc = 0;
  for (let i = 0; i < n; i++) {
    depAcc += depChange[i];
    dep[i] = depAcc;
  }

  // Closing prices for each security (guarded: one security does not break the whole chart)
  const figiList = [...figis];
  const closesList = await mapLimit(figiList, MAX_PARALLEL_CANDLES, async (figi) => {
    try {
      return await fetchDailyCloses(token, figi, from, now);
    } catch {
      return new Map<string, number>();
    }
  });

  const total = Float64Array.from(cash);
  const missing = new Set<string>();
  const rates = await fetchRubRates(token);

  figiList.forEach((figi, idx) => {
    const pos = posByFigi.get(figi);
    const change = qtyChange.get(figi) ?? new Float64Array(n);
    // A security in foreign currency → rubles at the current rate; without a rate it is excluded and marked as unvalued
    const posCur = pos?.currency || 'RUB';
    const rate = posCur === 'RUB' ? 1 : rates[posCur] ?? 0;
    if (rate === 0) {
      missing.add(figi);
      return;
    }

    // Quantity at the end of each day
    const qty = new Float64Array(n);
    qty[n - 1] = pos?.quantity ?? 0;
    for (let i = n - 1; i >= 1; i--) qty[i - 1] = qty[i] - change[i];
    if (!qty.some((q) => Math.abs(q) > 1e-9)) return; // not held during the period

    // Price for each day: with no candle — the last known one; before the first candle — the first one
    const closes = closesList[idx];
    const raw = keys.map((k) => closes.get(k));
    const first = raw.find((v) => v !== undefined);
    if (first === undefined) {
      missing.add(figi);
      return;
    }
    const prices = new Float64Array(n);
    let cur = first;
    for (let i = 0; i < n; i++) {
      const v = raw[i];
      if (v !== undefined) cur = v;
      prices[i] = cur;
    }

    // Cross-check the candle price against the current price from the portfolio: bond candles are in % of nominal
    const lastPrice = prices[n - 1];
    const scale = pos && pos.currentPrice > 0 && lastPrice > 0 ? pos.currentPrice / lastPrice : 1;

    for (let i = 0; i < n; i++) total[i] += qty[i] * prices[i] * scale * rate;
  });

  // "All time" gives thousands of days: too many to draw and to touch, so every k-th day is kept
  const stride = Math.max(1, Math.ceil(keys.length / MAX_CHART_POINTS));
  const points: HistoryPoint[] = [];
  for (let i = 0; i < keys.length; i += stride) {
    points.push({
      t: Date.parse(keys[i] + 'T00:00:00Z'),
      value: round2(total[i]),
      // Invested, excluding profit: value at the start of the period plus deposits minus withdrawals
      invested: round2(total[0] + dep[i] - dep[0]),
    });
  }
  const lastIdx = keys.length - 1;
  if ((lastIdx % stride) !== 0) {
    points.push({
      t: Date.parse(keys[lastIdx] + 'T00:00:00Z'),
      value: round2(total[lastIdx]),
      invested: round2(total[0] + dep[lastIdx] - dep[0]),
    });
  }

  return { points, missing: missing.size };
};

// ---------- Position details ----------
// Candles for the security and its operations (filtered by figi). Operations are fetched for one year.
export interface PositionOperation {
  t: number;
  kind: string;
  quantity: number;
  payment: number;
  currency: string;
}

export interface PositionDetailData {
  closes: Array<{ t: number; price: number }>;
  candles: Array<{ t: number; open: number; high: number; low: number; close: number }>;
  operations: PositionOperation[];
  /** Интервал свечей: 'day' или 'hour' — от него зависят подписи времени */
  interval: 'day' | 'hour';
}

const OPS_LOOKBACK_DAYS = 365;

export const fetchPositionDetail = async (
  token: string,
  accountId: string,
  figi: string,
  days: number,
  currentPrice: number,
): Promise<PositionDetailData> => {
  const now = Date.now();
  // days <= 0 means "all time": the whole candle history of the instrument
  const from = days > 0 ? now - days * DAY_MS : ALL_TIME_START;
  const opsFrom = now - OPS_LOOKBACK_DAYS * DAY_MS;
  // На коротких периодах дневных свечей слишком мало — берём часовые
  const interval: 'day' | 'hour' = days > 0 && days <= 14 ? 'hour' : 'day';

  const [candleData, opsData] = await Promise.all([
    fetchCandlesRange(token, figi, from, now, interval === 'hour' ? 'CANDLE_INTERVAL_HOUR' : 'CANDLE_INTERVAL_DAY'),
    post<{ operations?: RawOperation[] }>('OperationsService', 'GetOperations', token, {
      accountId,
      figi,
      from: isoDate(opsFrom),
      to: isoDate(now),
    }),
  ]);

  const raw: Array<{ t: number; price: number }> = [];
  const rawCandles: Array<{ t: number; open: number; high: number; low: number; close: number }> = [];
  for (const c of candleData.candles ?? []) {
    const t = Date.parse(c.time ?? '');
    const open = quotationToNumber(c.open);
    const high = quotationToNumber(c.high);
    const low = quotationToNumber(c.low);
    const close = quotationToNumber(c.close);
    if (Number.isFinite(t) && open > 0 && high > 0 && low > 0 && close > 0) {
      raw.push({ t, price: close });
      rawCandles.push({ t, open, high, low, close });
    }
  }
  raw.sort((a, b) => a.t - b.t);
  rawCandles.sort((a, b) => a.t - b.t);

  // Same as in the history: bond candles are in % of nominal — scale them to match the current price
  const last = raw.length ? raw[raw.length - 1].price : 0;
  const scale = currentPrice > 0 && last > 0 ? currentPrice / last : 1;
  const closes = raw.map((p) => ({ t: p.t, price: p.price * scale }));
  const candles = rawCandles.map((c) => ({
    t: c.t,
    open: c.open * scale,
    high: c.high * scale,
    low: c.low * scale,
    close: c.close * scale,
  }));

  const operations = (opsData.operations ?? [])
    .filter((o) => o && (!o.state || o.state === 'OPERATION_STATE_EXECUTED'))
    .map((o) => ({
      t: Date.parse(o.date ?? ''),
      kind: opKind(o.operationType),
      quantity: Math.abs(Number(o.quantity ?? 0)) || 0,
      payment: quotationToNumber(o.payment),
      currency: normalizeCurrency(o.payment?.currency) || 'RUB',
    }))
    .filter((o) => Number.isFinite(o.t))
    .sort((a, b) => b.t - a.t);

  return { closes, candles, operations, interval };
};

// ---------- Income, dividends, coupons, calendar ----------
export interface IncomeMonth {
  /** Календарный месяц в формате YYYY-MM (UTC) */
  month: string;
  dividends: number; // ₽ до налога
  coupons: number; // ₽ до налога
  taxes: number; // удержано с дивидендов и купонов, ₽
}

export interface IncomeSummary {
  dividends: number; // in rubles, before tax
  coupons: number; // in rubles, before tax
  taxes: number; // all taxes withheld over the period, ₽
  dividendTax: number; // tax on dividends specifically, ₽
  couponTax: number; // tax on coupons specifically, ₽
  skippedFx: number; // how many operations were skipped: currency without a rate
  /**
   * 24 календарных месяца, от старого к новому. Нужны графику дохода:
   * последние 12 месяцев — текущий период, предыдущие 12 — сравнение.
   */
  months: IncomeMonth[];
}

export interface PayoutItem {
  t: number;
  amount: number;
  currency: string;
}

export interface UpcomingDividend {
  kind: 'dividend' | 'coupon';
  figi: string;
  ticker: string;
  name: string;
  t: number;
  perShare: number; // per one security, in the payout currency
  quantity: number;
  total: number; // total, in rubles
  currency: string; // currency of the per-security payout
  // Дата реестра владельцев (последний день покупки), мс; нет — не известна
  recordDate?: number;
}

const YEAR_MS = 365 * DAY_MS;
// If the API returns only dividendNet (already after personal income tax), we reconstruct the pre-tax base
// so that the goal does not subtract the tax a second time.
const DIVIDEND_TAX_RATE = 0.13;

// Income for the last 12 months, based on the account's operations.
// Заодно собираем 24 календарных месяца для графика: 12 текущих + 12 прошлых.
export const fetchIncome = async (token: string, accountId: string): Promise<IncomeSummary> => {
  const now = Date.now();
  const nowDate = new Date(now);
  const two = (n: number): string => String(n).padStart(2, '0');

  // 24 календарных месяца, включая текущий. UTC — чтобы месяц не «прыгал»
  // у пользователей с часовым поясом UTC+3 на границе месяца.
  const monthKeys: string[] = [];
  const buckets = new Map<string, IncomeMonth>();
  for (let i = 23; i >= 0; i--) {
    const d = new Date(Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth() - i, 1));
    const key = `${d.getUTCFullYear()}-${two(d.getUTCMonth() + 1)}`;
    monthKeys.push(key);
    buckets.set(key, { month: key, dividends: 0, coupons: 0, taxes: 0 });
  }
  const fromMs = Date.parse(`${monthKeys[0]}-01T00:00:00Z`);

  const ops = await fetchOperationsChunked(token, accountId, fromMs, now);
  const rates = await fetchRubRates(token);
  const out: IncomeSummary = {
    dividends: 0,
    coupons: 0,
    taxes: 0,
    dividendTax: 0,
    couponTax: 0,
    skippedFx: 0,
    months: [],
  };

  const bucketOf = (t: number): IncomeMonth | undefined => {
    if (!Number.isFinite(t)) return undefined;
    const d = new Date(t);
    const key = `${d.getUTCFullYear()}-${two(d.getUTCMonth() + 1)}`;
    return buckets.get(key);
  };

  for (const o of ops) {
    const kind = opKind(o.operationType);
    const cur = normalizeCurrency(o.payment?.currency) || 'RUB';
    const rate = cur === 'RUB' ? 1 : rates[cur];
    if (!rate) {
      if (o.payment && quotationToNumber(o.payment) !== 0) out.skippedFx += 1;
      continue;
    }
    const payment = quotationToNumber(o.payment) * rate;
    const t = Date.parse(o.date ?? '');
    // Итоги за 12 месяцев считаем по скользящему году, как раньше; операции без
    // даты (редкость) не теряем.
    const inCurrentYear = !Number.isFinite(t) || t >= now - YEAR_MS;
    const bucket = bucketOf(t);

    if (kind.includes('TAX')) {
      if (payment < 0) {
        const tax = Math.abs(payment);
        if (inCurrentYear) out.taxes += tax;
        // Tax on security sales is not related to passive income — we keep it separate
        // so that the goal does not subtract it from dividends and coupons.
        if (kind.includes('DIVIDEND')) {
          if (inCurrentYear) out.dividendTax += tax;
          if (bucket) bucket.taxes += tax;
        } else if (kind.includes('COUPON')) {
          if (inCurrentYear) out.couponTax += tax;
          if (bucket) bucket.taxes += tax;
        }
      }
    } else if (kind.startsWith('DIVIDEND') && payment > 0) {
      if (inCurrentYear) out.dividends += payment;
      if (bucket) bucket.dividends += payment;
    } else if (kind.startsWith('COUPON') && payment > 0) {
      if (inCurrentYear) out.coupons += payment;
      if (bucket) bucket.coupons += payment;
    }
  }

  out.dividends = round2(out.dividends);
  out.coupons = round2(out.coupons);
  out.taxes = round2(out.taxes);
  out.dividendTax = round2(out.dividendTax);
  out.couponTax = round2(out.couponTax);
  out.months = monthKeys.map((key) => {
    const m = buckets.get(key);
    return m
      ? {
          month: m.month,
          dividends: round2(m.dividends),
          coupons: round2(m.coupons),
          taxes: round2(m.taxes),
        }
      : { month: key, dividends: 0, coupons: 0, taxes: 0 };
  });
  return out;
};

// Dividends of a security over a period (payment date, amount per one security)
export const fetchDividends = async (token: string, figi: string, from: number, to: number): Promise<PayoutItem[]> => {
  const data = await post<{
    dividends?: Array<{
      paymentDate?: string;
      dividendNet?: MoneyValue;
      dividendGross?: MoneyValue;
    }>;
  }>(
    'InstrumentsService',
    'GetDividends',
    token,
    { figi, from: isoDate(from), to: isoDate(to) },
  );
  return (data.dividends ?? [])
    .map((d) => {
      const gross = quotationToNumber(d.dividendGross);
      const net = quotationToNumber(d.dividendNet);
      const amount = gross > 0 ? gross : net > 0 ? net / (1 - DIVIDEND_TAX_RATE) : 0;
      const money = d.dividendGross ?? d.dividendNet;
      return {
        t: Date.parse(d.paymentDate ?? ''),
        amount,
        currency: normalizeCurrency(money?.currency) || 'RUB',
      };
    })
    .filter((d) => Number.isFinite(d.t) && d.amount > 0)
    .sort((a, b) => a.t - b.t);
};

// Coupons of a bond over a period (coupon date, amount per one bond)
export const fetchBondCoupons = async (token: string, figi: string, from: number, to: number): Promise<PayoutItem[]> => {
  const data = await post<{ events?: Array<{ couponDate?: string; payOneBond?: MoneyValue }> }>(
    'InstrumentsService',
    'GetBondCoupons',
    token,
    { figi, from: isoDate(from), to: isoDate(to) },
  );
  return (data.events ?? [])
    .map((c) => ({
      t: Date.parse(c.couponDate ?? ''),
      amount: quotationToNumber(c.payOneBond),
      currency: normalizeCurrency(c.payOneBond?.currency) || 'RUB',
    }))
    .filter((c) => Number.isFinite(c.t) && c.amount > 0)
    .sort((a, b) => a.t - b.t);
};

// Upcoming dividends for the portfolio's shares (calendar one year ahead)
// Upcoming payouts one year ahead: dividends on shares and coupons on bonds
// Горизонт календаря: до конца 2035 года
export const CALENDAR_END = Date.UTC(2035, 11, 31, 23, 59, 59);

// Ближайшие выплаты до 2035 года: объявленные дивиденды по акциям и купоны по облигациям
export const fetchUpcomingDividends = async (token: string, positions: Position[]): Promise<UpcomingDividend[]> => {
  const now = Date.now();
  const rates = await fetchRubRates(token);
  const held = positions.filter((p) => p.figi && p.quantity > 0 && !p.fxMissing);
  const lists = await Promise.all(
    held.map(async (p) => {
      const isShare = /share/i.test(p.type);
      const isBond = /bond/i.test(p.type);
      if (!isShare && !isBond) return [];
      try {
        // Один запрос на весь горизонт: API спокойно отдаёт купоны и дивиденды
        // за годы (PositionDetail уже запрашивает так 4 года). Дробление по годам
        // давало 10 запросов на каждую бумагу при каждом обновлении.
        const items: PayoutItem[] = isShare
          ? await fetchDividends(token, p.figi, now, CALENDAR_END)
          : await fetchBondCoupons(token, p.figi, now, CALENDAR_END);
        return items
          .map((d) => {
            const rate = d.currency === 'RUB' ? 1 : rates[d.currency];
            if (!rate) return null;
            return {
              kind: (isShare ? 'dividend' : 'coupon') as 'dividend' | 'coupon',
              figi: p.figi,
              ticker: p.ticker,
              name: p.name,
              t: d.t,
              perShare: d.amount,
              quantity: p.quantity,
              total: round2(d.amount * p.quantity * rate),
              currency: d.currency,
            };
          })
          .filter((x): x is UpcomingDividend => x !== null);
      } catch {
        return [];
      }
    }),
  );
  // Границы годов могут дать одну выплату дважды — убираем дубли
  const seen = new Set<string>();
  return lists
    .flat()
    .filter((d) => d.t >= now && d.t <= CALENDAR_END)
    .filter((d) => {
      const key = `${d.kind}-${d.figi}-${d.t}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.t - b.t);
};

// Clear the instrument reference data cache (the "Clear cache" button)
export const clearDictionaries = async (): Promise<void> => {
  const keys = ['share', 'bond', 'etf', 'currency', 'futures', 'option'].map((k) => DICT_KEY_PREFIX + k);
  try {
    await AsyncStorage.multiRemove(keys);
  } catch {
    // storage is unavailable — the cache simply stays
  }
  instrumentsCache.clear();
  clearBondCache();
  fxCache = null;
};

// ---------- Прогноз дивидендов по истории выплат ----------
// Ожидаемая выплата = та же дата, что и выплата за последний год, сумма — с ростом/падением дивиденда
// за год (не больше ±10%). Объявленные выплаты сюда не входят: если на ту же дату уже объявлено, прогноз скрывается.
// Фундаментальные показатели (payout, EPS) пока не используются: их формат ответа API не проверен.
export interface DividendForecast {
  figi: string;
  ticker: string;
  name: string;
  t: number;
  perShare: number; // ожидаемая сумма на бумагу, в валюте выплаты
  currency: string;
  quantity: number;
  total: number; // всего, в рублях
  growthPct: number; // рост дивиденда за год, которым скорректирован прогноз
}

export const fetchDividendForecast = async (
  token: string,
  positions: Position[],
  declared: UpcomingDividend[],
): Promise<DividendForecast[]> => {
  const now = Date.now();
  const rates = await fetchRubRates(token);
  const shares = positions.filter((p) => /share/i.test(p.type) && p.figi && p.quantity > 0 && !p.fxMissing);
  const lists = await Promise.all(
    shares.map(async (p) => {
      try {
        const hist = (await fetchDividends(token, p.figi, now - 3 * YEAR_MS, now)).filter((d) => d.t <= now);
        const last = hist.filter((d) => d.t > now - YEAR_MS);
        const prev = hist.filter((d) => d.t <= now - YEAR_MS && d.t > now - 2 * YEAR_MS);
        const sumLast = last.reduce((acc, d) => acc + d.amount, 0);
        const sumPrev = prev.reduce((acc, d) => acc + d.amount, 0);
        const raw = sumLast > 0 && sumPrev > 0 ? sumLast / sumPrev - 1 : 0;
        // Рост дивиденда в год ограничен ±10%: на горизонте до 2035 года иначе прогноз уходит в нереальные суммы
        const growth = Math.max(-0.1, Math.min(0.1, raw));
        const out: DividendForecast[] = [];
        for (const d of last) {
          const rate = d.currency === 'RUB' ? 1 : rates[d.currency];
          if (!rate) continue;
          // Та же дата в каждом следующем году до 2035, сумма растёт на growth за каждый год
          for (let k = 1; ; k++) {
            const dt = new Date(d.t);
            dt.setUTCFullYear(new Date(d.t).getUTCFullYear() + k);
            const t = dt.getTime();
            if (t > CALENDAR_END) break;
            if (t <= now) continue;
            const dup = declared.some((x) => x.figi === p.figi && Math.abs(x.t - t) < 25 * DAY_MS);
            if (dup) continue;
            const perShare = round2(d.amount * Math.pow(1 + growth, k));
            out.push({
              figi: p.figi,
              ticker: p.ticker,
              name: p.name,
              t,
              perShare,
              currency: d.currency,
              quantity: p.quantity,
              total: round2(perShare * p.quantity * rate),
              growthPct: round2(growth * 100),
            });
          }
        }
        return out;
      } catch {
        return [];
      }
    }),
  );
  return lists.flat().filter((d) => d.t >= now && d.t <= CALENDAR_END).sort((a, b) => a.t - b.t);
};

// ---------- Bonds: maturity, coupons, accrued coupon interest ----------

// The GetBondCoupons response for a single issue — used to compute
// the remaining payouts and the yield to maturity.
export type BondSchedule = {
  // Maturity date (ms), 0 if unknown
  maturity: number;
  // Next coupon
  nextCoupon: { date: number; amount: number } | null;
  // All coupons until maturity
  coupons: Array<{ date: number; amount: number }>;
  // Nominal value
  nominal: number;
  currency: string;
};

const bondScheduleCache = new Map<string, { at: number; promise: Promise<BondSchedule> }>();
const BOND_SCHEDULE_TTL = 12 * 60 * 60 * 1000;

/**
 * Coupon schedule and maturity date of a bond.
 * Needed to show the "days to maturity" and the amount of the next coupon.
 */
export const fetchBondSchedule = async (
  token: string,
  figi: string,
): Promise<BondSchedule> => {
  const cached = bondScheduleCache.get(figi);
  if (cached && Date.now() - cached.at < BOND_SCHEDULE_TTL) return cached.promise;

  const empty: BondSchedule = {
    maturity: 0,
    nextCoupon: null,
    coupons: [],
    nominal: 0,
    currency: 'RUB',
  };

  const promise = (async (): Promise<BondSchedule> => {
    const now = Date.now();
    // A 30-year horizon — covers the longest OFZ (Russian federal loan bonds)
    const to = now + 30 * 365 * 86_400_000;
    try {
      const coupons = await fetchBondCoupons(token, figi, now, to);
      return {
        maturity: coupons.length > 0 ? coupons[coupons.length - 1].t : 0,
        nextCoupon: coupons.length > 0 ? { date: coupons[0].t, amount: coupons[0].amount } : null,
        coupons: coupons.map((c) => ({ date: c.t, amount: c.amount })),
        nominal: 0,
        currency: coupons[0]?.currency ?? 'RUB',
      };
    } catch {
      // A network failure is not cached for 12 hours: the next open will try again
      bondScheduleCache.delete(figi);
      return empty;
    }
  })();

  bondScheduleCache.set(figi, { at: Date.now(), promise });
  promise.catch(() => bondScheduleCache.delete(figi));
  return promise;
};

// Reset the bond schedule cache (when the cache is cleared)
export const clearBondCache = (): void => bondScheduleCache.clear();

// ============================================================================

// ==============================================================================

// ==============================================================================

// ==============================================================================
// 8. src/styles.ts
// ==============================================================================

// Общие стили приложения
import { StyleSheet } from 'react-native';

import { C, buildPalette } from './theme';

const build = () => StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  center: { alignItems: 'center', justifyContent: 'center' },
  loadingText: { color: C.dim, marginTop: 14, fontSize: 14 },

  topSafe: { backgroundColor: C.bg },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
  },
  logoMark: { width: 10, height: 22, borderRadius: 3, backgroundColor: C.accent, marginRight: 9 },
  logo: { color: C.text, fontSize: 18, fontWeight: '600', letterSpacing: 0 },
  statusDot: { width: 7, height: 7, borderRadius: 4, marginRight: 6 },
  // Статус — обычный текст в нижнем регистре: капслок с разрядкой читается как оговорка
  statusText: { color: C.dim, fontSize: 12 },

  errorBar: {
    marginHorizontal: 16,
    marginBottom: 8,
    backgroundColor: 'rgba(246,70,93,0.12)',
    borderRadius: 10,
    padding: 10,
  },
  errorText: { color: C.red, fontSize: 12, lineHeight: 17 },

  page: { paddingHorizontal: 16, paddingBottom: 28 },
  label: { color: C.dim, fontSize: 13, marginTop: 4 },
  // Крупное число: разрядка -0.8 допустима только на размере 34px, где текст
  // читается как дисплейный. Всё, что меньше 16px, идёт с нулевой разрядкой.
  bigValue: { color: C.text, fontSize: 34, fontWeight: '600', letterSpacing: -0.8, marginTop: 2 },
  heroRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10, marginBottom: 16 },
  heroProfit: { fontSize: 14, fontWeight: '600', marginLeft: 10, flexShrink: 1 },

  chartCard: {
    backgroundColor: C.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: C.line,
  },
  chartAxis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  axisText: { color: C.dim, fontSize: 11 },
  periodRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12, gap: 8 },
  // Минимальная высота 44 — комфортное касание пальцем (рекомендация RuStore/Apple HIG).
  periodBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: C.card2,
    borderWidth: 1,
    borderColor: C.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodBtnActive: { backgroundColor: C.accentSoft, borderColor: C.accent },
  periodText: { color: C.dim, fontSize: 13, fontWeight: '600' },
  periodTextActive: { color: C.accent },
  // Ряд периодов: все кнопки одинаковой ширины и в одну строку
  periodRowEq: { flexDirection: 'row', gap: 6, marginTop: 12 },
  // Ряд с переносом на новые строки (много коротких кнопок, например годы цели)
  periodRowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  periodEq: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    paddingVertical: 11,
    paddingHorizontal: 2,
    borderRadius: 10,
    backgroundColor: C.card2,
    borderWidth: 1,
    borderColor: C.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Кнопка в переносящемся ряду: треть ширины, растягивается до ровной строки
  periodThird: {
    flex: 1,
    minWidth: '30.5%',
    minHeight: 44,
    paddingVertical: 11,
    paddingHorizontal: 4,
    borderRadius: 10,
    backgroundColor: C.card2,
    borderWidth: 1,
    borderColor: C.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Оценка приложения: ряд звёзд 1–5
  starRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  star: { fontSize: 34, lineHeight: 40, color: C.dim },
  starOn: { color: C.accent },

  sectionHead: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 22,
    marginBottom: 10,
  },
  sectionTitle: { color: C.text, fontSize: 16, fontWeight: '500', marginTop: 6, marginBottom: 10 },
  sectionSub: { color: C.dim, fontSize: 12, marginBottom: 10 },

  card: {
    backgroundColor: C.card,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: C.line,
  },

  row: { width: '100%' },
  rowTop: { flexDirection: 'row', alignItems: 'center' },
  tickerBadge: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: C.card2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickerText: { color: C.accent, fontSize: 11, fontWeight: '600' },
  rowMiddle: { flex: 1, marginLeft: 12, marginRight: 8 },
  rowRight: { alignItems: 'flex-end', maxWidth: '44%' },
  rowName: { color: C.text, fontSize: 14.5, fontWeight: '600' },
  rowSub: { color: C.dim, fontSize: 11.5, marginTop: 2 },
  rowValue: { color: C.text, fontSize: 14.5, fontWeight: '500' },
  rowDelta: { fontSize: 11.5, marginTop: 2, fontWeight: '600' },
  shareTrack: {
    height: 3,
    backgroundColor: C.card2,
    borderRadius: 2,
    marginTop: 12,
    overflow: 'hidden',
  },
  shareFill: { height: 3, borderRadius: 2 },
  // Подпись доли справа от полоски
  shareLabel: { color: C.dim, fontSize: 10.5, marginTop: 4, alignSelf: 'flex-end' },

  // Поиск и быстрые фильтры над списком позиций
  searchInput: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: C.text,
    fontSize: 14,
    marginBottom: 10,
  },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 12, flexWrap: 'wrap' },
  chipBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipBtnActive: { backgroundColor: C.accentSoft, borderColor: C.accent },
  chipText: { color: C.dim, fontSize: 13, fontWeight: '600' },
  chipTextActive: { color: C.accent },

  // Доля позиции в портфеле (правый край строки позиции)
  shareCaption: { color: C.grey, fontSize: 10, marginTop: 2 },

  empty: { padding: 34, alignItems: 'center' },
  emptyText: { color: C.dim, fontSize: 14 },
  emptyHint: { color: C.grey, fontSize: 12, marginTop: 6, textAlign: 'center' },
  emptyBtn: { marginTop: 16, alignSelf: 'stretch' },

  donutCard: { alignItems: 'center', paddingVertical: 20 },
  legend: { width: '100%', marginTop: 18 },
  legendRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 5 },
  dot: { width: 9, height: 9, borderRadius: 5, marginRight: 9 },
  legendLabel: { color: C.text, fontSize: 13, flex: 1, fontWeight: '600' },
  legendValue: { color: C.dim, fontSize: 12 },

  statRow: { flexDirection: 'row', gap: 10 },
  statCard: { flex: 1 },
  statLabel: { color: C.dim, fontSize: 12, marginBottom: 6 },
  statValue: { color: C.text, fontSize: 19, fontWeight: '600' },
  statHint: { color: C.dim, fontSize: 13, fontWeight: '600' },

  bestRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bestName: { color: C.text, fontSize: 14, flex: 1, fontWeight: '600', marginRight: 8 },
  bestPct: { fontSize: 15, fontWeight: '600' },

  demoBanner: { backgroundColor: C.accentSoft, borderRadius: 10, padding: 9, marginBottom: 14 },
  demoText: { color: C.accent, fontSize: 12, fontWeight: '600' },

  hint: { color: C.dim, fontSize: 12.5, lineHeight: 18, marginBottom: 12 },
  // Пользовательская дата цели: заметный бейдж, а не строчка среди второстепенного текста
  goalDateBadge: {
    marginTop: 14,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    backgroundColor: C.accentSoft,
    borderColor: C.accent,
  },
  goalDateBadgeIcon: { fontSize: 18, fontWeight: '600' },
  goalDateBadgeLabel: {
    color: C.dim,
    fontSize: 11,
    fontWeight: '400',
  },
  goalDateBadgeValue: { color: C.text, fontSize: 17, fontWeight: '600', marginTop: 1 },
  goalDateBadgePhrase: { color: C.accent, fontSize: 12, fontWeight: '500', textAlign: 'right', maxWidth: '34%' },
  goalDateEmpty: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: C.line,
  },
  goalDateEmptyText: { color: C.dim, fontSize: 12.5 },
  goalDatePresetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },

  inputHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 7,
  },
  inputLabel: { color: C.dim, fontSize: 12 },

  // Готовые темы: сетка плиток с цветной точкой
  presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  preset: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 8,
    paddingHorizontal: 11,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.card2,
  },
  presetDot: { width: 12, height: 12, borderRadius: 6 },
  presetLabel: { color: C.text, fontSize: 13, fontWeight: '600' },

  // Оформление: темы слева лентой, цвета справа кружками
  themeBar: { marginHorizontal: -16 },
  themeRow: { paddingHorizontal: 16, gap: 8 },
  themeChip: {
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.card2,
  },
  themeChipText: { color: C.text, fontSize: 13, fontWeight: '600' },
  swatchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatchWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatch: { width: 30, height: 30, borderRadius: 15 },
  // Плитки выбора фонового рисунка
  wallpaperTile: {
    paddingVertical: 8,
    paddingHorizontal: 11,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.card2,
  },
  wallpaperTileText: { color: C.text, fontSize: 12.5, fontWeight: '600' },

  // Таблица доходов по годам
  tableHead: {
    flexDirection: 'row',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: C.line,
  },
  tableHeadCell: { color: C.dim, fontSize: 11, fontWeight: '600' },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: C.line,
  },
  tableCell: { color: C.text, fontSize: 13, fontWeight: '600' },
  tableCellDim: { color: C.dim, fontSize: 13 },
  tableKind: { color: C.dim, fontSize: 10, marginTop: 1 },
  eye: { color: C.accent, fontSize: 12, fontWeight: '600' },
  input: {
    minHeight: 48,
    backgroundColor: C.card2,
    borderRadius: 11,
    paddingHorizontal: 13,
    paddingVertical: 12,
    color: C.text,
    fontSize: 15,
    borderWidth: 1,
    borderColor: C.line,
    marginBottom: 12,
  },

  btn: { minHeight: 48, borderRadius: 12, paddingVertical: 13, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  btnPrimary: { backgroundColor: C.accent },
  btnPrimaryText: { color: C.onAccent, fontSize: 15, fontWeight: '600' },
  btnGhost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: C.line },
  btnGhostText: { color: C.text, fontSize: 14, fontWeight: '600' },
  btnDisabled: { opacity: 0.45 },

  // Ключ и значение в строке не наезжают друг на друга: ключ занимает место,
  // но может сжиматься, значение не переносится и прижимается вправо.
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7, gap: 12 },
  infoKey: { color: C.dim, fontSize: 13, flex: 1, flexShrink: 1 },
  infoVal: { color: C.text, fontSize: 13, fontWeight: '600', flexShrink: 0, textAlign: 'right' },

  footer: { color: C.dim, fontSize: 11, lineHeight: 16, marginTop: 14 },

  // Обновление приложения: ошибка, прогресс, пояснение
  description: { color: C.red, fontSize: 12, lineHeight: 17, marginBottom: 8 },
  progressTrack: {
    height: 4,
    backgroundColor: C.card2,
    borderRadius: 2,
    overflow: 'hidden',
    marginBottom: 12,
  },
  progressFill: { height: 4, backgroundColor: C.accent, borderRadius: 2 },
  updateFootnote: {
    color: C.dim,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 10,
    textAlign: 'center',
  },

  tabSafe: { backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line },
  // Ряд из четырёх равных колонок: flex:1 у каждого пункта делит ширину поровну,
  // поэтому подписи не съезжают относительно своих иконок.
  tabBar: { flexDirection: 'row', paddingTop: 6, paddingBottom: 4, alignItems: 'stretch' },
  // Кнопка нижней навигации должна быть не меньше 44×44 в высоту.
  // Одинаковый зазор «иконка → подпись» у всех вкладок и строгая вертикальная ось
  tabItem: { flex: 1, height: 58, alignItems: 'center', justifyContent: 'center', gap: 4 },
  // Иконка в одной и той же коробке, чтобы разные глифы не меняли размер кнопки
  tabIcon: { width: 28, height: 24, lineHeight: 24, fontSize: 18, textAlign: 'center', textAlignVertical: 'center', color: C.dim },
  // Иконка вкладки: та же коробка 28×24, что и у глифа, чтобы ряд не сдвигался
  // Жёсткий квадратный бокс 24×24 под каждую иконку: глифы разной формы
  // (мишень круглее, шестерёнка крупнее) больше не меняют высоту пункта
  tabIconBox: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  tabLabel: { fontSize: 11, color: C.dim, fontWeight: '600', textAlign: 'center' },
});

const base = build();

// Текущие стили. applyTheme переприсваивает s; экраны читают s.* при каждом рендере
export let s: typeof base = base;

const scaleFonts = (src: typeof base, k: number): typeof base => {
  if (k === 1) return src;
  const out: Record<string, unknown> = {};
  for (const [name, style] of Object.entries(src)) {
    const st = style as { fontSize?: number };
    out[name] = typeof st.fontSize === 'number' ? { ...st, fontSize: st.fontSize * k } : style;
  }
  return out as typeof base;
};

// Применяет тему: тёмная/светлая, цвет акцента и масштаб текста
export const applyTheme = (dark: boolean, accent: string, textScale: number, glass = false): void => {
  Object.assign(C, buildPalette(dark, accent, glass));
  s = scaleFonts(build(), textScale);
};

// ============================================================================

// ==============================================================================

// ==============================================================================

// ==============================================================================
// 9. src/components/ui.tsx
// ==============================================================================

// Небольшие переиспользуемые компоненты интерфейса
import React, { useMemo, useRef, useState } from 'react';
import {
  GestureResponderEvent,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Line, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';

import type { HistoryPoint, Slice } from '../types';
import { C } from '../theme';
import { money, signedPct } from '../utils/format';

// Значок с процентом изменения
export const Pill: React.FC<{ value: number }> = ({ value }) => {
  const up = value >= 0;
  return (
    <View
      style={[
        s.pill,
        { backgroundColor: up ? 'rgba(14,203,129,0.14)' : 'rgba(246,70,93,0.14)' },
      ]}
      accessibilityLabel={`${up ? 'рост' : 'падение'} ${signedPct(value)}`}
    >
      <Text style={[s.pillText, { color: up ? C.green : C.red }]}>
        {up ? '\u25B2' : '\u25BC'} {signedPct(value)}
      </Text>
    </View>
  );
};

// Путь линии для мини-графика
export const sparkPath = (values: number[], w: number, h: number): string => {
  if (values.length < 2 || w <= 0 || h <= 0) return '';
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  return values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - ((v - min) / range) * h;
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
};

// Мини-график со заливкой
export const Sparkline: React.FC<{ data: number[]; width: number; height: number }> = ({
  data,
  width,
  height,
}) => {
  if (data.length < 2 || width <= 0 || height <= 0) {
    return <View style={{ height: Math.max(height || 1, 1) }} />;
  }

  const up = data[data.length - 1] >= data[0];
  const color = up ? C.green : C.red;
  const gid = up ? 'sparkUp' : 'sparkDown';
  const line = sparkPath(data, width, height);
  const area = `${line} L${width} ${height} L0 ${height} Z`;

  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity={0.35} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Path d={area} fill={`url(#${gid})`} />
      <Path
        d={line}
        stroke={color}
        strokeWidth={2.2}
        fill="none"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </Svg>
  );
};

// Свечной график (OHLC) с интерактивным hover
export type Candle = {
  t: number;
  open: number;
  high: number;
  low: number;
  close: number;
};

export type CandleHover = {
  candle: Candle | null;
  x: number;
};

// Подпись оси X для свечей: на дневном интервале — дата, на часовом — день и время
const axisLabel = (t: number, interval: 'day' | 'hour'): string => {
  const d = new Date(t);
  const p = (x: number) => String(x).padStart(2, '0');
  if (interval === 'hour') return `${p(d.getDate())}.${p(d.getMonth() + 1)} ${p(d.getHours())}:00`;
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}`;
};

export const CandleChart: React.FC<{
  candles: Candle[];
  width: number;
  height: number;
  /** 'hour' — короткий период: подписи «день чч:мм», 'day' — обычная дата */
  interval?: 'day' | 'hour';
  onHover: (h: CandleHover) => void;
}> = ({ candles, width, height, interval = 'day', onHover }) => {
  if (candles.length < 2 || width <= 0 || height <= 0) return null;

  const n = candles.length;
  const pad = { l: 6, r: 6, t: 12, b: interval === 'hour' ? 18 : 16 };
  const w = Math.max(width - pad.l - pad.r, 1);
  const h = Math.max(height - pad.t - pad.b, 1);

  // Глобальные min/max по high/low
  const min = Math.min(...candles.map((c) => c.low));
  const max = Math.max(...candles.map((c) => c.high));
  const priceRange = max - min || 1;
  const t0 = candles[0].t;
  const t1 = candles[n - 1].t;

  const xOf = (i: number) => pad.l + (i / (n - 1)) * w;
  const yOf = (v: number) => pad.t + h - ((v - min) / priceRange) * h;
  const candleWidth = Math.max(w / n * 0.6, 1.5);

  // Скользящее среднее для сглаживания hover остаётся только как буфер
  // последних координат: решает липкий курсор (см. ниже), а не среднее.
  const smoothXRef = useRef<number[]>([]);
  const SMOOTH_WINDOW = 3;
  // Липкий курсор: свеча меняется, только когда палец ушёл от неё дальше порога.
  // Раньше точка бралась по среднему из 3 последних координат — на быстром свайпе
  // она «запаздывала» и показывала соседнюю дату.
  const stickIdxRef = useRef<number | null>(null);
  const stickXRef = useRef<number | null>(null);
  const JITTER_PX = 3;

  // Смена периода/бумаги меняет число свечей — прибиваем курсор в начало
  React.useEffect(() => {
    stickIdxRef.current = null;
    stickXRef.current = null;
    onHover({ candle: null, x: 0 });
  }, [candles, onHover]);

  const pan = useMemo(() => {
    // Палец ушёл за пределы графика по вертикали — это прокрутка страницы,
    // а не выбор свечи: убираем подпись и не даём ей «залипнуть»
    const MARGIN_PX = 24;
    const clear = () => {
      smoothXRef.current = [];
      stickIdxRef.current = null;
      stickXRef.current = null;
      onHover({ candle: null, x: 0 });
    };
    const handle = (e: GestureResponderEvent) => {
      const ts = e.nativeEvent.touches;
      if (ts.length === 1 && n > 1 && width > 0) {
        const t = ts[0];
        if (t.locationY < -MARGIN_PX || t.locationY > height + MARGIN_PX) {
          clear();
          return;
        }
        const x = t.locationX;
        const lastX = stickXRef.current;
        // Микродрожание пальца игнорируем совсем — свеча не мигает
        if (lastX !== null && Math.abs(x - lastX) < JITTER_PX) return;
        stickXRef.current = x;
        const idx = Math.min(Math.max(Math.round(((x - pad.l) / w) * (n - 1)), 0), n - 1);
        // Одна и та же свеча — не перерисовываем
        if (stickIdxRef.current === idx) return;
        stickIdxRef.current = idx;
        smoothXRef.current = [x];
        onHover({ candle: candles[idx], x: xOf(idx) });
      }
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (e, g) =>
        Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: handle,
      onPanResponderMove: handle,
      onPanResponderRelease: clear,
      onPanResponderTerminate: clear,
    });
    // pad, w, n, xOf are derived from candles/width above
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candles, width, height, onHover]);

  return (
    <View {...pan.panHandlers} style={{ width, height }} accessibilityLabel="Свечной график. Проведите пальцем, чтобы увидеть OHLC на дату">
      <Svg width={width} height={height} pointerEvents="none">
        {/* Сетка по Y — 4 линии */}
        {[0, 1, 2, 3].map((i) => {
          const v = min + (priceRange * i) / 3;
          return (
            <Line
              key={i}
              x1={pad.l}
              x2={width - pad.r}
              y1={yOf(v)}
              y2={yOf(v)}
              stroke={C.line}
              strokeWidth={0.5}
            />
          );
        })}
        {/* Свечи */}
        {candles.map((c, i) => {
          const x = xOf(i);
          const isUp = c.close >= c.open;
          const cColor = isUp ? C.green : C.red;
          const bodyTop = yOf(Math.max(c.open, c.close));
          const bodyBottom = yOf(Math.min(c.open, c.close));
          const wickTop = yOf(c.high);
          const wickBottom = yOf(c.low);
          const bodyHeight = Math.max(bodyBottom - bodyTop, 1);
          return (
            <G key={i}>
              {/* Тень (фитиль) */}
              <Line
                x1={x}
                x2={x}
                y1={wickTop}
                y2={wickBottom}
                stroke={cColor}
                strokeWidth={1}
              />
              {/* Тело свечи */}
              <Rect
                x={x - candleWidth / 2}
                y={bodyTop}
                width={candleWidth}
                height={bodyHeight}
                fill={isUp ? cColor : 'none'}
                stroke={cColor}
                strokeWidth={isUp ? 0 : 1.5}
              />
            </G>
          );
        })}
        {/* X-axis dates: start / end */}
        <SvgText x={pad.l} y={height - 2} fill={C.dim} fontSize={10} textAnchor="start">
          {axisLabel(t0, interval)}
        </SvgText>
        <SvgText x={width - pad.r} y={height - 2} fill={C.dim} fontSize={10} textAnchor="end">
          {axisLabel(t1, interval)}
        </SvgText>
      </Svg>
    </View>
  );
};

// Кольцевая диаграмма распределения.
// selected — индекс выбранного сегмента (или null): он выдвигается наружу и
// становится толще, остальные тускнеют до 40%. Тап по кольцу отдаёт индекс
// сегмента в onPress, тап в центр — null (снять выбор).
export const Donut: React.FC<{
  data: Slice[];
  size: number;
  selected?: number | null;
  onPress?: (index: number | null) => void;
}> = ({ data, size, selected = null, onPress }) => {
  const stroke = 18;
  const strokeSel = 24;
  const r = Math.max((size - strokeSel - 6) / 2, 1);
  const circumference = 2 * Math.PI * r;
  const visible = data.filter((d) => d.value > 0);
  const total = visible.reduce((acc, d) => acc + d.value, 0);
  // Тот же индекс, что и в data: фильтр value>0 сдвигал бы позиции
  const withIndex = data.map((d, i) => ({ d, i })).filter((x) => x.d.value > 0);

  let offset = 0;
  const spans = withIndex.map(({ d, i }) => {
    const dash = (d.value / total) * circumference;
    const span = { d, i, dash, start: offset };
    offset += dash;
    return span;
  });

  // Тап по кольцу → ближайший сегмент. Центр кольца снимает выбор.
  const handlePress = (e: { nativeEvent: { locationX: number; locationY: number } }) => {
    if (!onPress) return;
    const x = e.nativeEvent.locationX - size / 2;
    const y = e.nativeEvent.locationY - size / 2;
    const dist = Math.sqrt(x * x + y * y);
    // Внутри полости кольца — сброс выбора
    if (dist < r - strokeSel / 2 - 2) {
      onPress(null);
      return;
    }
    if (total <= 0) return;
    // Угол от верхней точки по часовой стрелке, как рисуются дуги
    let ang = Math.atan2(x, -y);
    if (ang < 0) ang += 2 * Math.PI;
    const pos = (ang / (2 * Math.PI)) * circumference;
    const hit = spans.find((s) => pos >= s.start && pos < s.start + s.dash) ?? spans[spans.length - 1];
    if (hit) onPress(hit.i);
  };

  return (
    <Svg width={size} height={size} onPress={onPress ? handlePress : undefined}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.card2} strokeWidth={stroke} fill="none" />
      {total > 0 &&
        spans.map(({ d, i, dash }) => {
          const isSel = selected === i;
          const dimmed = selected !== null && !isSel;
          return (
            <Circle
              key={`${d.label}-${i}`}
              cx={size / 2}
              cy={size / 2}
              // Выбранный сегмент чуть выдвигается наружу и толще остальных
              r={isSel ? r + 3 : r}
              stroke={d.color}
              strokeWidth={isSel ? strokeSel : stroke}
              fill="none"
              strokeDasharray={`${Math.max(dash - 2, 0.5)} ${circumference}`}
              strokeDashoffset={-spans.find((s) => s.i === i)!.start}
              opacity={dimmed ? 0.4 : 1}
              strokeLinecap="butt"
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          );
        })}
    </Svg>
  );
};

// Индекс точки по горизонтальной координате касания
const indexAt = (x: number, w: number, n: number): number => {
  if (n < 2 || w <= 0) return 0;
  const i = Math.round((x / w) * (n - 1));
  return Math.min(Math.max(i, 0), n - 1);
};

const dmy = (t: number): string => {
  const d = new Date(t);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${p(d.getUTCDate())}.${p(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`;
};

// Скользящее среднее: гасит дневные колебания, чтобы линия не дёргалась
export const smoothPoints = (pts: HistoryPoint[], k = 5): HistoryPoint[] => {
  if (pts.length < 3 || k <= 1) return pts;
  const h = Math.floor(k / 2);
  return pts.map((p, i) => {
    const from = Math.max(0, i - h);
    const to = Math.min(pts.length - 1, i + h);
    let sv = 0;
    let si = 0;
    let c = 0;
    for (let j = from; j <= to; j++) {
      sv += pts[j].value;
      si += pts[j].invested;
      c++;
    }
    return { t: p.t, value: sv / c, invested: si / c };
  });
};

// График: сплошная линия — стоимость портфеля, пунктир — вложено без прибыли.
// Вверху — изменение за период. Касание: дата и значения. Два пальца: диапазон.
export const HistoryChart: React.FC<{
  points: HistoryPoint[];
  width: number;
  height: number;
  currency: string;
  startValue: number;
  endValue: number;
  periodLabel: string;
}> = ({ points, width, height, currency, startValue, endValue, periodLabel }) => {
  const [active, setActive] = useState<number | null>(null);
  const [range, setRange] = useState<[number, number] | null>(null);
  const n = points.length;
  // «Липкий» курсор: точка меняется, только когда палец ушёл достаточно далеко
  // от её центра. Дрожание пальца на ±2 px при удержании больше не мигает датой.
  const stickXRef = useRef<number | null>(null);
  const JITTER_PX = 3;

  // Смена периода меняет число точек: прежний курсор и диапазон могут указывать мимо данных
  React.useEffect(() => {
    setRange(null);
    setActive(null);
    stickXRef.current = null;
  }, [points]);

  const pan = useMemo(() => {
    // Палец ушёл выше или ниже графика больше чем на MARGIN_PX — считаем, что
    // пользователь начал прокрутку страницы, и убираем точную дату. Без этого
    // курсор оставался висеть после свайпа вниз.
    const MARGIN_PX = 24;
    const outside = (e: GestureResponderEvent): boolean => {
      const t = e.nativeEvent.touches[0];
      if (!t) return false;
      return t.locationY < -MARGIN_PX || t.locationY > height + MARGIN_PX;
    };
    const clear = () => {
      setActive(null);
      stickXRef.current = null;
    };
    const track = (e: GestureResponderEvent) => {
      const ts = e.nativeEvent.touches;
      if (ts.length >= 2) {
        const a = indexAt(ts[0].locationX, width, n);
        const b = indexAt(ts[1].locationX, width, n);
        setRange([Math.min(a, b), Math.max(a, b)]);
        setActive(null);
        stickXRef.current = null;
      } else if (ts.length === 1 && n > 1 && width > 0) {
        if (outside(e)) {
          clear();
          return;
        }
        const x = ts[0].locationX;
        const lastX = stickXRef.current;
        // Микродвижения пальца игнорируем совсем
        if (lastX !== null && Math.abs(x - lastX) < JITTER_PX) return;
        // Фиксируем точку сразу — иначе дата «прыгала» на соседнюю, пока
        // палец ведут вниз, и подпись успевала перерисоваться несколько раз
        stickXRef.current = x;
        const next = Math.min(Math.max(Math.round((x / width) * (n - 1)), 0), n - 1);
        // setActive с функцией давал лишние перерисовки на каждом кадре:
        // React успевал прогнать состояние дважды. Сравниваем сами.
        setActive((prev) => (prev === next ? prev : next));
      }
    };
    return PanResponder.create({
      // Захватываем только горизонтальное движение: вертикальный свайп остаётся
      // скроллу экрана — иначе «точная дата» дёргается при прокрутке, начатой на графике
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (e, g) =>
        e.nativeEvent.touches.length >= 2 ||
        (Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy)),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        stickXRef.current = null;
        track(e);
      },
      onPanResponderMove: track,
      onPanResponderRelease: clear,
      onPanResponderTerminate: clear,
    });
  }, [width, n, height]);

  if (n < 2) return null;

  const all = points.flatMap((p) => [p.value, p.invested]);
  const min = Math.min(...all);
  const max = Math.max(...all);
  const scaleRange = max - min || 1;
  const xOf = (i: number) => (i / (n - 1)) * width;
  const yOf = (v: number) => height - ((v - min) / scaleRange) * height;
  const pathOf = (vals: number[]) =>
    vals.map((v, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)} ${yOf(v).toFixed(1)}`).join(' ');

  const valueLine = pathOf(points.map((p) => p.value));
  const investLine = pathOf(points.map((p) => p.invested));
  const area = `${valueLine} L${width} ${height} L0 ${height} Z`;

  const up = endValue >= startValue;
  const color = up ? C.green : C.red;
  const diff = endValue - startValue;
  const diffPct = startValue > 0 ? (diff / startValue) * 100 : 0;

  const cur = active !== null && active < n ? points[active] : null;
  const rA = range && range[0] < n ? points[range[0]] : null;
  const rB = range && range[1] < n ? points[range[1]] : null;
  const rDiff = rA && rB ? rB.value - rA.value : 0;
  const rPct = rA && rA.value > 0 ? (rDiff / rA.value) * 100 : 0;

  let hint = 'Проведите пальцем по графику или двумя пальцами выберите диапазон';
  if (rA && rB) {
    hint = `${dmy(rA.t)} — ${dmy(rB.t)}: ${rDiff >= 0 ? '+' : ''}${money(rDiff, 0, currency)} (${signedPct(rPct)})`;
  } else if (cur) {
    hint = `${dmy(cur.t)} · стоимость ${money(cur.value, 0, currency)} · вложено ${money(cur.invested, 0, currency)}`;
  }

  return (
    <View>
      <Text style={{ color, fontSize: 14, fontWeight: '600' }}>
        за {periodLabel}: {diff >= 0 ? '+' : ''}
        {money(diff, 0, currency)} ({signedPct(diffPct)})
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', height: 20, marginVertical: 4 }}>
        <Text style={{ flex: 1, fontSize: 12, color: C.dim }} numberOfLines={1}>
          {hint}
        </Text>
        {range && (
          <Pressable onPress={() => setRange(null)} hitSlop={10} accessibilityRole="button">
            <Text style={{ color: C.accent, fontSize: 12, fontWeight: '600' }}>сбросить</Text>
          </Pressable>
        )}
      </View>
      <View {...pan.panHandlers} style={{ width, height }}>
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id="histFill" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={color} stopOpacity={0.3} />
              <Stop offset="1" stopColor={color} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          {range && (
            <Rect
              x={xOf(range[0])}
              y={0}
              width={Math.max(xOf(range[1]) - xOf(range[0]), 0)}
              height={height}
              fill={C.accent}
              fillOpacity={0.12}
            />
          )}
          <Path d={area} fill="url(#histFill)" />
          <Path d={investLine} stroke={C.dim} strokeWidth={1.5} strokeDasharray="4 4" fill="none" />
          <Path
            d={valueLine}
            stroke={color}
            strokeWidth={2.2}
            fill="none"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {range && (
            <>
              <Path d={`M${xOf(range[0])} 0 L${xOf(range[0])} ${height}`} stroke={C.accent} strokeWidth={1.5} />
              <Path d={`M${xOf(range[1])} 0 L${xOf(range[1])} ${height}`} stroke={C.accent} strokeWidth={1.5} />
            </>
          )}
          {cur && active !== null && !range && (
            <>
              <Path d={`M${xOf(active)} 0 L${xOf(active)} ${height}`} stroke={C.dim} strokeWidth={1} />
              <Circle cx={xOf(active)} cy={yOf(cur.value)} r={4} fill={color} />
            </>
          )}
        </Svg>
      </View>
      <View style={{ flexDirection: 'row', gap: 14, marginTop: 8 }}>
        <Text style={{ color, fontSize: 11 }}>━ стоимость портфеля</Text>
        <Text style={{ color: C.dim, fontSize: 11 }}>┅ вложено без прибыли</Text>
      </View>
    </View>
  );
};

const s = StyleSheet.create({
  pill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 7 },
  pillText: { fontSize: 12.5, fontWeight: '500' },
});

// ============================================================================

// ==============================================================================

// ==============================================================================

// ==============================================================================
// 10. src/screens/PortfolioScreen.tsx
// ==============================================================================

// Экран «Позиции»: стоимость, график, список бумаг и криптовалюты
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PERIOD_LIST, type ChartPeriod, type HistoryResult, type Portfolio, type Position, periodLabel, type Prefs } from '../types';
import { fetchRubRates } from '../api/client';
import { C } from '../theme';
import { clock, fmt, money, signedPct } from '../utils/format';
import { badgeText, displayName, instrumentLabel } from '../utils/instruments';
import { HistoryChart, Pill, smoothPoints } from '../components/ui';
import { CryptoSection } from '../components/Crypto';
import { s } from '../styles';
import { PositionDetail } from './PositionDetail';
import { DISCLAIMER_SHORT } from '../legal';

const PERIODS = PERIOD_LIST;

// Валюты, в которых можно показать стоимость портфеля. Рубли — основная.
// Порядок ровно такой: ₽ → $ → € → ¥ → снова ₽. Раньше было ₽ → $ → ₽ → ¥:
// нажатие два раза подряд «возвращало» рубль и выглядело как поломка.
const CURRENCIES = ['RUB', 'USD', 'EUR', 'CNY'] as const;
type ViewCurrency = (typeof CURRENCIES)[number];

const CURRENCY_SIGN: Record<ViewCurrency, string> = { RUB: '₽', USD: '$', EUR: '€', CNY: '¥' };

// Строка позиции: тикер, название, цена, стоимость, прибыль и доля
const PositionRow: React.FC<{
  item: Position;
  share: number;
  currency: string;
  hidden: boolean;
  /** Пересчёт суммы из рублей в валюту просмотра; null — курс не пришёл */
  convert?: (rub: number) => number | null;
  /** Валюта просмотра: нужна, чтобы подписи в строке были в той же валюте */
  viewCurrency?: string;
}> = ({ item, share, currency, hidden, convert, viewCurrency }) => {
  const up = item.yieldProfit >= 0;
  const digits = item.quantity % 1 === 0 ? 0 : 2;
  const cur = item.currency || currency;
  const out = viewCurrency || currency;
  // Стоимость и прибыль позиции переводим в валюту просмотра.
  // Цену за штуку оставляем в валюте бумаги: $150 за акцию — так её и продают.
  const conv = (rub: number, d: number): string => {
    if (!convert || out === 'RUB') return money(rub, d, out);
    const v = convert(rub);
    return v === null ? money(rub, d, 'RUB') : money(v, d, out);
  };

  return (
    <View style={[s.row, item.blocked && { opacity: 0.6 }]}>
      <View style={s.rowTop}>
        <View style={s.tickerBadge}>
          <Text style={s.tickerText} numberOfLines={1}>
            {badgeText(item)}
          </Text>
        </View>

        <View style={s.rowMiddle}>
          <Text style={s.rowName} numberOfLines={1}>
            {displayName(item)}
          </Text>
          <Text style={s.rowSub} numberOfLines={1}>
            {fmt(item.quantity, digits)} шт · {money(item.currentPrice, 2, cur)} ·{' '}
            {instrumentLabel(item.type)}
            {item.blocked ? ' · заблок.' : ''}
          </Text>
        </View>

        <View style={s.rowRight}>
          <Text style={s.rowValue}>{hidden ? '•••••' : item.fxMissing ? '—' : conv(item.totalValue, 0)}</Text>
          <Text style={[s.rowDelta, { color: up ? C.green : C.red }]} numberOfLines={1}>
            {up ? '+' : ''}
            {hidden ? '•••••' : item.fxMissing ? 'курс?' : conv(item.yieldProfit, 0)} · {hidden ? '•••' : signedPct(item.yieldPercent)}
          </Text>
        </View>
      </View>

      {/* Доля позиции — тонкая полоска на всю ширину строки */}
      <View style={s.shareTrack}>
        <View
          style={[
            s.shareFill,
            {
              width: `${Math.min(Math.max(share * 100, 2), 100)}%`,
              backgroundColor: up ? C.green : C.red,
            },
          ]}
        />
      </View>
      <Text style={s.shareLabel}>{hidden ? '•••' : `${fmt(share * 100, 1)}%`} портфеля</Text>
    </View>
  );
};

type Props = {
  data: Portfolio;
  token: string;
  demo: boolean;
  refreshing: boolean;
  updatedAt: number | null;
  fromCache?: boolean;
  offline?: boolean;
  history: HistoryResult | null;
  historyLoading: boolean;
  period: ChartPeriod;
  onPeriodChange: (p: ChartPeriod) => void;
  prefs: Prefs;
  onPrefs: (patch: Partial<Prefs>) => void;
  needsLoad: boolean;
  onRefresh: () => void;
  onReconnect: () => void;
  /** Позиция, которую надо открыть сразу (переход из аналитики по кольцу) */
  openPosition?: Position | null;
  /** Вызывается, когда переход выполнен и App может его сбросить */
  onOpenPositionHandled?: () => void;
};

export const PortfolioScreen: React.FC<Props> = ({
  data,
  token,
  demo,
  refreshing,
  updatedAt,
  fromCache = false,
  offline = false,
  history,
  historyLoading,
  period,
  onPeriodChange,
  prefs,
  onPrefs,
  needsLoad,
  onRefresh,
  onReconnect,
  openPosition = null,
  onOpenPositionHandled,
}) => {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const chartWidth = Math.max(width - 64, 100);
  const [selected, setSelected] = useState<Position | null>(null);

  // Переход из аналитики: открываем карточку выбранной бумаги и просим App
  // сбросить «заказ», чтобы он не сработал повторно при возврате на вкладку
  useEffect(() => {
    if (!openPosition) return;
    setSelected(openPosition);
    onOpenPositionHandled?.();
  }, [openPosition, onOpenPositionHandled]);
  // Поиск хранится только на экране: не сохраняется в настройках и не пишет на диск при каждой букве
  const [query, setQuery] = useState('');
  const showBlockedFilter = prefs.showBlocked;

  // Валюта, в которой показана стоимость портфеля. По тапу по сумме
  // переключается ₽ → $ → € → ¥ и обратно. Курсы — те же, что для пересчёта
  // позиций (Мосбиржа), поэтому цифры сходятся с портфелем.
  const [viewCurrency, setViewCurrency] = useState<ViewCurrency>('RUB');
  const [rates, setRates] = useState<Record<string, number> | null>(null);
  const [ratesTry, setRatesTry] = useState(0);

  useEffect(() => {
    if (viewCurrency === 'RUB' || rates || !token || demo) return;
    let alive = true;
    void fetchRubRates(token)
      .then((r) => {
        if (alive) setRates(r);
      })
      .catch(() => {
        // Курс не пришёл — повторим через минуту, иначе сумма останется рублёвой
        if (alive) setTimeout(() => setRatesTry((n) => n + 1), 60_000);
      });
    return () => {
      alive = false;
    };
  }, [viewCurrency, rates, token, demo, ratesTry]);

  const cycleCurrency = useCallback(() => {
    setViewCurrency((prev) => {
      const i = CURRENCIES.indexOf(prev);
      return CURRENCIES[(i + 1) % CURRENCIES.length];
    });
  }, []);

  // Пересчёт в выбранную валюту: сумма в рублях / сколько рублей за единицу
  const inView = useCallback(
    (rub: number): number | null => {
      if (viewCurrency === 'RUB') return rub;
      const rate = rates?.[viewCurrency];
      if (!rate || rate <= 0) return null;
      return rub / rate;
    },
    [viewCurrency, rates],
  );

  // Сортировка с учётом предпочтений пользователя
  const sorted = useMemo(() => {
    const arr = [...data.positions];
    arr.sort((a, b) => {
      switch (prefs.sortBy) {
        case 'name':
          return a.name.localeCompare(b.name, 'ru');
        case 'yield':
          return b.yieldPercent - a.yieldPercent;
        case 'type':
          return a.type.localeCompare(b.type) || b.totalValue - a.totalValue;
        case 'value':
        default:
          return b.totalValue - a.totalValue;
      }
    });
    return arr;
  }, [data.positions, prefs.sortBy]);

  // Фильтры: поиск, заблокированные, мелкие, плюс/минус
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sorted.filter(
      (p) =>
        (showBlockedFilter || !p.blocked) &&
        p.totalValue >= prefs.hideBelow &&
        (q === '' || p.ticker.toLowerCase().includes(q) || p.name.toLowerCase().includes(q)) &&
        (prefs.profitFilter === 'all' ||
          (prefs.profitFilter === 'profit' && p.yieldPercent > 0) ||
          (prefs.profitFilter === 'loss' && p.yieldPercent < 0)),
    );
  }, [sorted, showBlockedFilter, prefs.hideBelow, query, prefs.profitFilter]);

  const hiddenCount = sorted.length - visible.length;

  // Сглаженная линия для показа; начало и конец периода берём из сырых данных
  const smooth = useMemo(() => (history ? smoothPoints(history.points, 5) : null), [history]);

  const up = data.totalYield >= 0;

  // Открытая позиция берётся из свежих данных, чтобы цифры обновлялись вместе с портфелем
  const selectedLive = selected
    ? data.positions.find((p) => p.figi === selected.figi && p.currency === selected.currency) ?? selected
    : null;

  if (selected && selectedLive) {
    return (
      <PositionDetail
        token={token}
        accountId={data.accountId}
        position={selectedLive}
        demo={demo}
        currency={data.currency}
        hidden={prefs.hideBalances}
        taxRate={prefs.taxRate}
        onBack={() => setSelected(null)}
      />
    );
  }

  return (
    <ScrollView
      contentContainerStyle={[s.page, { paddingBottom: 28 + insets.bottom }]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={C.accent}
          colors={[C.accent]}
          progressBackgroundColor={C.card}
        />
      }
    >
      {demo && (
        <View style={s.demoBanner}>
          <Text style={s.demoText}>Демо-режим · данные вымышленные</Text>
        </View>
      )}
      {offline && (
        <View style={s.demoBanner}>
          <Text style={s.demoText}>Нет сети · показан последний сохранённый портфель</Text>
        </View>
      )}
      <Text style={s.label}>Стоимость портфеля</Text>
      <Pressable onPress={cycleCurrency} accessibilityRole="button" accessibilityLabel="Сменить валюту стоимости">
        <Text
          style={s.bigValue}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
          accessibilityRole="text"
        >
          {prefs.hideBalances
            ? '•••••'
            : (() => {
                const v = inView(data.totalValue);
                // Курс ещё не пришёл — показываем рубли, чтобы не было прочерка
                if (v === null) return money(data.totalValue, 2, 'RUB');
                return money(v, 2, viewCurrency);
              })()}
        </Text>
      </Pressable>
      <Text style={s.hint}>
        {prefs.hideBalances
          ? 'Нажмите на сумму, чтобы сменить валюту'
          : inView(data.totalValue) === null
            ? 'Курс не получен — показываем в рублях'
            : `Валюта: ${CURRENCY_SIGN[viewCurrency]} · нажмите на сумму, чтобы сменить`}
      </Text>

      <View style={s.heroRow}>
        <Pill value={data.yieldPercent} />
        <Text style={[s.heroProfit, { color: up ? C.green : C.red }]} numberOfLines={1}>
          {up ? '+' : ''}
          {prefs.hideBalances
            ? '•••••'
            : (() => {
                const v = inView(data.totalYield);
                if (v === null) return money(data.totalYield, 2, 'RUB');
                return money(v, 2, viewCurrency);
              })()}{' '}
          · всего, с покупки
        </Text>
      </View>

      <View style={s.chartCard}>
        {demo ? (
          <Text style={s.emptyHint}>График появится после подключения токена</Text>
        ) : smooth && history && smooth.length > 1 ? (
          <HistoryChart
            points={smooth}
            width={chartWidth}
            height={150}
            currency={data.currency}
            startValue={history.points[0].value}
            endValue={history.points[history.points.length - 1].value}
            periodLabel={periodLabel(period)}
          />
        ) : historyLoading ? (
          <Text style={s.emptyHint}>Считаем историю портфеля…</Text>
        ) : (
          <Text style={s.emptyHint}>История не загрузилась</Text>
        )}
        <View style={s.chartAxis}>
          <Text style={s.axisText}>
            {history && history.missing > 0 ? `без цен: ${history.missing} · ` : ''}
            {updatedAt ? `${fromCache ? 'из кэша · ' : ''}обновлено ${clock(updatedAt)}` : '—'}
          </Text>
        </View>
        <View style={s.periodRowEq}>
          {PERIODS.map((p) => (
            <Pressable
              key={p}
              onPress={() => onPeriodChange(p)}
              style={[s.periodEq, period === p && s.periodBtnActive]}
              accessibilityRole="button"
              accessibilityLabel={`Период: ${periodLabel(p)}`}
            >
              <Text style={[s.periodText, period === p && s.periodTextActive]} numberOfLines={1} adjustsFontSizeToFit>{periodLabel(p)}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={s.sectionHead}>
        <Text style={s.sectionTitle}>Позиции</Text>
        <Text style={s.sectionSub}>
          {visible.length}
          {hiddenCount > 0 ? ` · скрыто ${hiddenCount}` : ''}
        </Text>
      </View>

      {/* Поиск по тикеру или названию */}
      <TextInput
        style={s.searchInput}
        placeholder="Поиск: тикер или название"
        placeholderTextColor={C.dim}
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        autoCorrect={false}
        clearButtonMode="while-editing"
      />

      {/* Быстрые фильтры: всё / плюс / минус */}
      <View style={s.filterRow}>
        {(
          [
            ['all', 'Все'],
            ['profit', 'В плюсе'],
            ['loss', 'В минусе'],
          ] as const
        ).map(([key, label]) => (
          <Pressable
            key={key}
            onPress={() => onPrefs({ profitFilter: key })}
            style={[s.chipBtn, prefs.profitFilter === key && s.chipBtnActive]}
          >
            <Text style={[s.chipText, prefs.profitFilter === key && s.chipTextActive]}>{label}</Text>
          </Pressable>
        ))}
      </View>

      {needsLoad && (
        <View style={s.empty}>
          <Text style={s.emptyText}>Портфель не загружен</Text>
          <Text style={s.emptyHint}>Потяните вниз, чтобы обновить</Text>
        </View>
      )}

      {!needsLoad &&
        visible.map((p) => (
          <Pressable
            key={`${p.figi}-${p.currency}`}
            style={s.card}
            onPress={() => setSelected(p)}
            accessibilityRole="button"
            accessibilityLabel={`Открыть ${p.name}`}
          >
            <PositionRow
              item={p}
              share={data.totalValue > 0 ? p.totalValue / data.totalValue : 0}
              currency={data.currency}
              hidden={prefs.hideBalances}
              convert={inView}
              viewCurrency={viewCurrency}
            />
          </Pressable>
        ))}

      {!needsLoad && visible.length === 0 && (
        <View style={s.empty}>
          <Text style={s.emptyText}>
            {query || prefs.profitFilter !== 'all' ? 'Ничего не найдено' : 'Позиций нет'}
          </Text>
          <Text style={s.emptyHint}>
            {query || prefs.profitFilter !== 'all'
              ? 'Сбросьте фильтры или поиск'
              : 'Купите бумагу, проверьте фильтры в настройках или токен'}
          </Text>
          {!demo && (
            <Pressable style={[s.btn, s.btnGhost, s.emptyBtn]} onPress={onReconnect}>
              <Text style={s.btnGhostText}>Переподключиться</Text>
            </Pressable>
          )}
        </View>
      )}

      {prefs.cryptoEnabled && (
        <CryptoSection
          currency={prefs.cryptoCurrency}
          initialDays={prefs.cryptoDays}
          customCoins={prefs.cryptoCoins}
          onCoinsChange={(coins) => onPrefs({ cryptoCoins: coins })}
          hiddenBase={prefs.cryptoHiddenBase}
          onHiddenBaseChange={(ids) => onPrefs({ cryptoHiddenBase: ids })}
        />
      )}

      {/* Справочные данные — внизу экрана, как на вкладке «Цель»:
          вверху эта подпись мешала смотреть на цифры */}
      <Text style={s.footer}>{DISCLAIMER_SHORT}</Text>
    </ScrollView>
  );
};

// ============================================================================

// ==============================================================================

// ==============================================================================

// ==============================================================================
// 11. src/screens/AnalyticsScreen.tsx
// ==============================================================================

// Экран «Аналитика»: структура портфеля, отрасли, доход, календарь дивидендов
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { DividendForecast, IncomeSummary, UpcomingDividend } from '../api/client';
import type { Portfolio, Position, Prefs, Slice } from '../types';
import { C, PALETTE } from '../theme';
import { fmt, money, signedPct } from '../utils/format';
import { Donut } from '../components/ui';
import { DividendTable } from '../components/DividendTable';
import { PayoutCalendar } from '../components/PayoutCalendar';
import { IncomeChart } from '../components/IncomeChart';
import { LiquidGlass } from '../components/glass/LiquidGlass';
import { displayName, isCashPosition } from '../utils/instruments';
import { useBackHandler } from '../components/useBackHandler';
import { s } from '../styles';
import { DISCLAIMER_SHORT } from '../legal';

type View3 = 'positions' | 'sectors' | 'income' | 'calendar';

const SECTOR_RU: Record<string, string> = {
  financial: 'Финансы',
  energy: 'Энергетика',
  it: 'IT',
  consumer: 'Потребительский сектор',
  telecom: 'Телеком',
  materials: 'Материалы',
  industrials: 'Промышленность',
  real_estate: 'Недвижимость',
  healthcare: 'Здравоохранение',
  utilities: 'Коммунальные услуги',
  transport: 'Транспорт',
  other: 'Прочее',
};

const sectorName = (x?: string): string => {
  if (!x) return 'Не указано';
  // API может отдавать real-estate, real_estate или RealEstate
  const key = x
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .replace(/[-\s]+/g, '_');
  return SECTOR_RU[key] ?? x;
};





const PositionCard: React.FC<{ title: string; item: Position | null }> = ({ title, item }) => {
  if (!item) return null;
  return (
    <View style={s.card}>
      <Text style={s.statLabel}>{title}</Text>
      <View style={s.bestRow}>
        <Text style={s.bestName} numberOfLines={1}>
          {displayName(item)}
        </Text>
        <Text style={[s.bestPct, { color: item.yieldPercent >= 0 ? C.green : C.red }]}>
          {signedPct(item.yieldPercent)}
        </Text>
      </View>
    </View>
  );
};

const VIEWS: Array<{ v: View3; label: string }> = [
  { v: 'positions', label: 'Позиции' },
  { v: 'sectors', label: 'Отрасли' },
  { v: 'income', label: 'Доход' },
  { v: 'calendar', label: 'Календарь' },
];

type Props = {
  data: Portfolio;
  demo: boolean;
  income: IncomeSummary | null;
  incomeLoading: boolean;
  upcoming: UpcomingDividend[] | null; // null — календарь ещё грузится
  forecast: DividendForecast[] | null; // прогноз по истории выплат; null — ещё считается
  prefs: Prefs;
  /** Смена настроек прямо из аналитики — например, переключатель купонов в календаре */
  onPrefs?: (p: Prefs) => void;
  /** Открыть карточку бумаги: сюда переходим, если выбрали её на кольце */
  onOpenPosition?: (p: Position) => void;
};

export const AnalyticsScreen: React.FC<Props> = ({ data, demo, income, incomeLoading, upcoming, forecast, prefs, onPrefs, onOpenPosition }) => {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const donutSize = Math.max(Math.min(width - 48, 220), 140);
  const [view, setView] = useState<View3>(prefs.defaultAnalyticsView);
  // Стартовый вид применяем и при его смене в настройках: экран не перемонтируется,
  // поэтому useState прочитал бы значение только при первом открытии
  useEffect(() => {
    setView(prefs.defaultAnalyticsView);
  }, [prefs.defaultAnalyticsView]);
  const [picked, setPicked] = useState<number | null>(null);
  // «Назад» на Android: из секторов, дохода и календаря — на вид «Позиции»
  useBackHandler(view !== 'positions', () => {
    setPicked(null);
    setView('positions');
  });
  // «Глазик»: прятать денежные суммы, проценты и даты остаются видны
  const hidden = prefs.hideBalances;

  const sorted = useMemo(
    () => [...data.positions].sort((a, b) => b.totalValue - a.totalValue),
    [data.positions],
  );

  // Календарь — только дивиденды по акциям; купоны видны на вкладке «Цель»  // Объявленные выплаты и прогноз в одном списке по дате
  const calendarRows = useMemo(() => {
    if (upcoming === null || forecast === null) return null;
    const declaredSource = upcoming.filter(
      (d) => d.kind === 'dividend' || (d.kind === 'coupon' && prefs.calendarShowCoupons),
    );
    const declaredRows = declaredSource.map((d) => ({
      key: `d-${d.figi}-${d.t}`,
      t: d.t,
      ticker: d.ticker,
      name: d.name,
      total: d.total,
      perShare: d.perShare,
      currency: d.currency,
      quantity: d.quantity,
      kind: d.kind,
      isForecast: false,
    }));
    const forecastRows = (prefs.forecastEnabled ? forecast : []).map((f) => ({
      key: `f-${f.figi}-${f.t}`,
      t: f.t,
      ticker: f.ticker,
      name: f.name,
      total: f.total,
      perShare: f.perShare,
      currency: f.currency,
      quantity: f.quantity,
      // Прогноз строится только по дивидендам — купонного прогноза нет
      kind: 'dividend' as const,
      isForecast: true,
    }));
    return [...declaredRows, ...forecastRows].sort((a, b) => a.t - b.t);
  }, [upcoming, forecast, prefs.calendarShowCoupons, prefs.forecastEnabled]);

  // Сумма выплат по каждому году календаря (в рублях, до налога) — не показываем
  // отдельной таблицей, но итог по месяцам в календаре считается из этих же строк

  const positionSlices: Slice[] = useMemo(() => {
    const head = sorted.slice(0, 6);
    const tail = sorted.slice(6).reduce((acc, p) => acc + p.totalValue, 0);
    const base = head.map((p, i) => ({ label: displayName(p), value: p.totalValue, color: PALETTE[i % PALETTE.length] }));
    return tail > 0 ? [...base, { label: 'Прочее', value: tail, color: C.grey }] : base;
  }, [sorted]);

  const sectorSlices: Slice[] = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of data.positions) {
      if (p.totalValue <= 0) continue;
      const k = sectorName(p.sector);
      map.set(k, (map.get(k) ?? 0) + p.totalValue);
    }
    const sortedSectors = [...map.entries()].sort((a, b) => b[1] - a[1]);
    const head = sortedSectors.slice(0, 8);
    const tail = sortedSectors.slice(8).reduce((acc, [, value]) => acc + value, 0);
    const base = head.map(([label, value], i) => ({
      label,
      value,
      color: PALETTE[i % PALETTE.length],
    }));
    return tail > 0 ? [...base, { label: 'Прочее', value: tail, color: C.grey }] : base;
  }, [data.positions]);

  // Налог — это вычет, а не часть дохода. Кольцо показывает начисления до налога,
  // а «Итого после налогов» считается в карточке ниже, чтобы не складывать налог с доходом.
  const incomeSlices: Slice[] = useMemo(() => {
    if (!income) return [];
    return [
      { label: 'Дивиденды', value: income.dividends, color: C.green },
      { label: 'Купоны', value: income.coupons, color: C.accent },
    ].filter((x) => x.value > 0);
  }, [income]);

  const slices = view === 'positions' ? positionSlices : view === 'sectors' ? sectorSlices : incomeSlices;
  const sliceTotal = slices.reduce((acc, x) => acc + x.value, 0);
  const sel = picked !== null && picked < slices.length ? slices[picked] : null;

  // Какая бумага стоит за сегментом «Позиции»: сегмент — это позиция,
  // а последний «Прочее» — пачка мелких бумаг, для него карточку не открываем.
  const slicePositions = useMemo<Array<Position | null>>(() => {
    if (view !== 'positions') return [];
    const head = sorted.slice(0, 6);
    // «Прочее» — не одна бумага, карточку для него не открываем
    return sorted.length > 6 ? [...head, null] : head;
  }, [sorted, view]);

  // Данные обновились и выбранный сектор исчез — сбрасываем выбор
  useEffect(() => {
    if (picked !== null && picked >= slices.length) setPicked(null);
  }, [picked, slices.length]);

  const rated = useMemo(() => sorted.filter((p) => p.invested > 0 && p.quantity > 0), [sorted]);
  const best = rated.reduce<Position | null>((acc, p) => (!acc || p.yieldPercent > acc.yieldPercent ? p : acc), null);
  const worst = rated.reduce<Position | null>((acc, p) => (!acc || p.yieldPercent < acc.yieldPercent ? p : acc), null);
  // Вложено — только по бумагам: остаток рублей сюда не входит
  const investValue = data.positions
    .filter((p) => !isCashPosition(p.figi, p.ticker, p.name))
    .reduce((acc, p) => acc + p.invested, 0);
  const winnerColor = data.totalYield >= 0 ? C.green : C.red;

  return (
    <ScrollView contentContainerStyle={[s.page, { paddingBottom: 28 + insets.bottom }]}>
      <Text style={s.footer}>{DISCLAIMER_SHORT}</Text>
      <View style={s.statRow}>
        <View style={[s.card, s.statCard]}>
          <Text style={s.statLabel}>Прибыль</Text>
          <Text style={[s.statValue, { color: winnerColor }]} numberOfLines={1} adjustsFontSizeToFit>
            {hidden ? '•••••' : money(data.totalYield, 0, data.currency)}
          </Text>
        </View>
        <View style={[s.card, s.statCard]}>
          <Text style={s.statLabel}>Вложено</Text>
          <Text style={s.statValue} numberOfLines={1} adjustsFontSizeToFit>
            {hidden ? '•••••' : money(investValue, 0, data.currency)}
          </Text>
        </View>
      </View>

      <View style={s.periodRowEq}>
        {VIEWS.map((x) => (
          <Pressable
            key={x.v}
            onPress={() => {
              setView(x.v);
              setPicked(null);
            }}
            style={[s.periodEq, view === x.v && s.periodBtnActive]}
            accessibilityRole="button"
          >
            <Text style={[s.periodText, view === x.v && s.periodTextActive]} numberOfLines={1} adjustsFontSizeToFit>{x.label}</Text>
          </Pressable>
        ))}
      </View>

      {(view === 'positions' || view === 'sectors' || (view === 'income' && income && slices.length > 0)) && (
        <View style={[s.card, s.donutCard, { marginTop: 12 }]}>
          <View style={{ width: donutSize, height: donutSize, alignItems: 'center', justifyContent: 'center' }}>
            <Donut
              data={slices}
              size={donutSize}
              selected={picked}
              onPress={(i) => {
                if (i === null) {
                  setPicked(null);
                  return;
                }
                // Повторный тап по тому же сегменту снимает выбор
                if (picked === i) {
                  setPicked(null);
                  return;
                }
                setPicked(i);
              }}
            />
            <View style={{ position: 'absolute', alignItems: 'center', paddingHorizontal: 30 }}>
              {/* Тап в центр: выбран сегмент — открываем его бумагу, иначе снимаем выбор */}
              <Pressable
                onPress={() => {
                  if (picked !== null && view === 'positions' && onOpenPosition) {
                    const p = slicePositions[picked];
                    if (p) {
                      onOpenPosition(p);
                      return;
                    }
                  }
                  setPicked(null);
                }}
                style={{ alignItems: 'center' }}
                accessibilityRole="button"
                accessibilityLabel={sel ? 'Открыть позицию' : 'Распределение портфеля'}
              >
                <Text style={{ color: C.dim, fontSize: 12 }} numberOfLines={1}>
                  {sel ? sel.label : view === 'income' ? 'До налога' : 'Всего'}
                </Text>
                <Text style={{ color: C.text, fontSize: 16, fontWeight: '600' }} numberOfLines={1} adjustsFontSizeToFit>
                  {hidden ? '•••••' : sel ? money(sel.value, 0, data.currency) : money(sliceTotal, 0, data.currency)}
                </Text>
                {sel && sliceTotal > 0 && (
                  <Text style={{ color: C.dim, fontSize: 12 }}>{fmt((sel.value / sliceTotal) * 100, 1)}%</Text>
                )}
                {/* Доходность выбранной бумаги к её стоимости: (прибыль / вложено) */}
                {sel && view === 'positions' && slicePositions[picked ?? -1] && slicePositions[picked ?? -1]!.invested > 0 && (
                  <Text
                    style={{
                      color: slicePositions[picked ?? -1]!.yieldProfit >= 0 ? C.green : C.red,
                      fontSize: 11,
                      fontWeight: '600',
                      marginTop: 2,
                    }}
                    numberOfLines={1}
                  >
                    {hidden
                      ? '•••%'
                      : `${slicePositions[picked ?? -1]!.yieldProfit >= 0 ? '+' : ''}${fmt(
                          (slicePositions[picked ?? -1]!.yieldProfit / slicePositions[picked ?? -1]!.invested) * 100,
                          1,
                        )}%`}
                  </Text>
                )}
                {sel && view === 'positions' && onOpenPosition && (
                  <Text style={{ color: C.accent, fontSize: 11, marginTop: 4 }}>нажмите ещё раз</Text>
                )}
              </Pressable>
            </View>
          </View>

          <View style={s.legend}>
            {slices.map((sl, i) => (
              <Pressable
                key={`${sl.label}-${i}`}
                // Выбранная строка подсвечивается фоном, а не только цветом текста
                style={[s.legendRow, picked === i && { backgroundColor: C.accentSoft, borderRadius: 10 }]}
                onPress={() => {
                  if (picked === i) {
                    setPicked(null);
                    return;
                  }
                  // Строка, как и сегмент, сначала показывает бумагу — и только
                  // повторный тап по ней открывает карточку
                  setPicked(i);
                }}
              >
                <View style={[s.dot, { backgroundColor: sl.color }]} />
                <Text style={[s.legendLabel, picked === i && { color: C.accent }]} numberOfLines={1}>
                  {sl.label}
                </Text>
                <Text style={[s.legendValue, picked === i && { color: C.text }]}>
                  {hidden ? '•••••' : money(sl.value, 0, data.currency)} · {sliceTotal > 0 ? fmt((sl.value / sliceTotal) * 100, 1) : '0'}%
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {view === 'income' && (
        <View style={[s.card, { marginTop: 12 }]}>
          {demo ? (
            <Text style={s.emptyHint}>Доход доступен после подключения токена</Text>
          ) : incomeLoading ? (
            <Text style={s.emptyHint}>Загружаем доход за 12 месяцев…</Text>
          ) : !income ? (
            <Text style={s.emptyHint}>Доход не загрузился</Text>
          ) : (
            <>
              <Text style={s.statLabel}>За последние 12 месяцев</Text>
              <View style={s.infoRow}>
                <Text style={s.infoKey}>Дивиденды</Text>
                <Text style={[s.infoVal, { color: C.green }]}>{hidden ? '•••••' : money(income.dividends, 0, 'RUB')}</Text>
              </View>
              <View style={s.infoRow}>
                <Text style={s.infoKey}>Купоны</Text>
                <Text style={[s.infoVal, { color: C.accent }]}>{hidden ? '•••••' : money(income.coupons, 0, 'RUB')}</Text>
              </View>
              <View style={s.infoRow}>
                <Text style={s.infoKey}>Налоги удержано (все)</Text>
                <Text style={[s.infoVal, { color: C.red }]}>{hidden ? '•••••' : `−${money(income.taxes, 0, 'RUB')}`}</Text>
              </View>
              <View style={s.infoRow}>
                <Text style={s.infoKey}>Итого после налогов</Text>
                <Text style={s.infoVal}>
                  {hidden
                    ? '•••••'
                    // К «итогу» относятся только налоги с дивидендов и купонов:
                    // удержания с продаж бумаг к полученному доходу не относятся
                    : money(income.dividends + income.coupons - income.dividendTax - income.couponTax, 0, 'RUB')}
                </Text>
              </View>
            </>
          )}
        </View>
      )}

      {view === 'income' && income && income.months.length > 0 && (
        <LiquidGlass style={{ marginTop: 12, padding: 14 }} borderRadius={16} intensity={0.5}>
          <IncomeChart months={income.months} currency="RUB" hidden={hidden} />
        </LiquidGlass>
      )}

      {view === 'calendar' && (
        <View style={{ marginTop: 12 }}>
          {demo ? (
            <View style={s.card}>
              <Text style={s.emptyHint}>Календарь доступен после подключения токена</Text>
            </View>
          ) : (
            <>
              <PayoutCalendar
                rows={calendarRows}
                months={income?.months ?? null}
                portfolioValue={data.totalValue}
                currency="RUB"
                hidden={hidden}
                showCoupons={prefs.calendarShowCoupons}
                onToggleCoupons={onPrefs ? () => onPrefs({ ...prefs, calendarShowCoupons: !prefs.calendarShowCoupons }) : undefined}
                soonDays={prefs.calendarSoonDays}
              />
              <View style={s.sectionHead}>
                <Text style={s.sectionTitle}>Таблица выплат</Text>
              </View>
              <DividendTable
                rows={calendarRows ?? []}
                hidden={hidden}
                showCoupons={prefs.calendarShowCoupons}
                currency="RUB"
              />
            </>
          )}
        </View>
      )}

      {view === 'positions' && (
        <>
          <View style={s.sectionHead}>
            <Text style={s.sectionTitle}>Лучшая и худшая</Text>
          </View>
          {rated.length >= 2 ? (
            <>
              <PositionCard title="Лучшая позиция" item={best} />
              <PositionCard title="Худшая позиция" item={worst} />
            </>
          ) : rated.length === 1 ? (
            <PositionCard title="Единственная позиция" item={best} />
          ) : (
            <View style={s.empty}>
              <Text style={s.emptyText}>Пока нечего анализировать</Text>
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
};

// ============================================================================

// ==============================================================================

// ==============================================================================

// ==============================================================================
// 12. src/screens/SettingsScreen.tsx
// ==============================================================================

// Экран «Настройки»: токен, данные, внешний вид, порядок вкладок, документы
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  Share,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PERIOD_LIST, periodLabel, type AccentKey, type ChartPeriod, type Prefs, type Tab, type TextSize, type ThemeMode } from '../types';
import { ACCENTS, C } from '../theme';
import { s } from '../styles';
import { dateTime } from '../utils/format';
import { Dialog, LegalModal, type DialogButton } from '../components/Dialog';
import { WALLPAPERS } from '../components/Wallpaper';
import { PRIVACY_TEXT, PRIVACY_TITLE, SUPPORT_EMAIL, TERMS_TEXT, TERMS_TITLE } from '../legal';
import { openInRuStore } from '../native/rustore';
import {
  APK_URL,
  checkForUpdate,
  currentVersion,
  openUpdatePage,
  type LatestRelease,
} from '../api/updater';

const TAB_LABELS: Record<Tab, string> = {
  portfolio: 'Портфель',
  goal: 'Цель',
  analytics: 'Аналитика',
  settings: 'Настройки',
};

type Props = {
  token: string;
  demo: boolean;
  busy: boolean;
  accountName?: string;
  updatedAt: number | null;
  onSave: (token: string) => void;
  onClear: () => void;
  onDemo: () => void;
  onCheck: (token: string) => Promise<{ title: string; message: string }>;
  appVersion: string;
  prefs: Prefs;
  onPrefs: (patch: Partial<Prefs>) => void;
  onMoveTab: (index: number, dir: -1 | 1) => void;
  onClearCache: () => Promise<void>;
  onResetPrefs: () => void;
  onExportCsv: () => Promise<void> | void;
};

const Chips = <T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: Array<{ v: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
}) => (
  <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
    {options.map((o) => {
      const on = value === o.v;
      return (
        <Pressable
          key={String(o.v)}
          onPress={() => onChange(o.v)}
          style={[s.periodBtn, on && s.periodBtnActive]}
          accessibilityRole="button"
        >
          <Text style={[s.periodText, on && s.periodTextActive]}>{o.label}</Text>
        </Pressable>
      );
    })}
  </View>
);

const SwitchRow: React.FC<{ label: string; value: boolean; onChange: (v: boolean) => void }> = ({
  label,
  value,
  onChange,
}) => (
  <View style={[s.infoRow, { alignItems: 'center' }]}>
    <Text style={s.infoKey}>{label}</Text>
    <Switch
      value={value}
      onValueChange={onChange}
      trackColor={{ true: C.accent, false: C.line }}
      thumbColor="#FFFFFF"
    />
  </View>
);

const PERIOD_OPTIONS: Array<{ v: ChartPeriod; label: string }> = PERIOD_LIST.map((p) => ({ v: p, label: periodLabel(p) }));

const REFRESH_OPTIONS: Array<{ v: number; label: string }> = [
  { v: 30, label: '30 сек' },
  { v: 60, label: '1 мин' },
  { v: 120, label: '2 мин' },
];

const CRYPTO_CURRENCY_OPTIONS: Array<{ v: 'rub' | 'usd'; label: string }> = [
  { v: 'rub', label: '₽ Рубли' },
  { v: 'usd', label: '$ Доллары' },
];

const SOON_OPTIONS: Array<{ v: number; label: string }> = [
  { v: 7, label: '7 дн' },
  { v: 14, label: '14 дн' },
  { v: 30, label: '30 дн' },
];

const TAX_OPTIONS: Array<{ v: number; label: string }> = [
  { v: 13, label: '13%' },
  { v: 15, label: '15%' },
];

const TAB_START_OPTIONS: Array<{ v: Tab; label: string }> = (Object.keys(TAB_LABELS) as Tab[]).map((k) => ({
  v: k,
  label: TAB_LABELS[k],
}));

const CRYPTO_DAYS_OPTIONS: Array<{ v: Prefs['cryptoDays']; label: string }> = [
  { v: 7, label: '7 д' },
  { v: 30, label: '30 д' },
  { v: 90, label: '90 д' },
  { v: 180, label: '6 мес' },
  { v: 365, label: '1 год' },
];

const ANALYTICS_VIEW_OPTIONS: Array<{ v: 'positions' | 'sectors' | 'income' | 'calendar'; label: string }> = [
  { v: 'positions', label: 'Позиции' },
  { v: 'sectors', label: 'Отрасли' },
  { v: 'income', label: 'Доход' },
  { v: 'calendar', label: 'Календарь' },
];

const SMOOTHING_OPTIONS: Array<{ v: number; label: string }> = [
  { v: 0, label: 'Выкл' },
  { v: 5, label: 'Лёгкое' },
  { v: 10, label: 'Сильное' },
];

const CHART_HEIGHT_OPTIONS: Array<{ v: Prefs['chartHeight']; label: string }> = [
  { v: 'compact', label: 'Компактные' },
  { v: 'normal', label: 'Обычные' },
  { v: 'big', label: 'Крупные' },
];


// Official T-Invest site, opened from "Help"
export const INVEST_URL = 'https://www.tbank.ru/invest/';

// Developer's public profile in the T-Investments social feed
export const INVEST_PROFILE_URL = 'https://2w.ru/social-profile/Vertyshka1000/profile';

// How to issue a read-only token, shown in a dialog (no account access needed)
const TOKEN_HELP = [
  '1. Открой Т-Инвестиции: сайт tbank.ru → Инвестиции, войди в аккаунт.',
  '2. Профиль → Настройки → раздел «Токены для API».',
  '3. Выбери счёт и отметь права: только чтение — портфель, операции, рыночные данные.',
  '4. Нажми «Выпустить токен» и скопируй строку вида t.xxxx…',
  '5. Вставь её в поле «Read-only токен» выше и нажми «Сохранить и загрузить».',
  '',
  'Токен даёт только право читать: продать или купить что-то через него нельзя.',
  'Срок действия выбирай «без ограничений», иначе приложение перестанет обновляться.',
].join('\n');

// Donation: transfer by card number, shared via the system sheet for easy copying
const DONATE_CARD = '2200 1545 2317 8159';

const CUSTOM = -1;
const HIDE_OPTIONS: Array<{ v: number; label: string }> = [
  { v: 0, label: 'выкл' },
  { v: 500, label: '500 ₽' },
  { v: 1000, label: '1 000 ₽' },
  { v: 5000, label: '5 000 ₽' },
  { v: CUSTOM, label: 'Своя' },
];

const THEME_OPTIONS: Array<{ v: ThemeMode; label: string }> = [
  { v: 'dark', label: 'Тёмная' },
  { v: 'light', label: 'Светлая' },
  { v: 'system', label: 'Системная' },
  { v: 'glass', label: 'Стекло' },
];

const ACCENT_OPTIONS: Array<{ v: AccentKey; label: string }> = [
  { v: 'gold', label: 'Золотой' },
  { v: 'amber', label: 'Янтарный' },
  { v: 'copper', label: 'Медный' },
  { v: 'green', label: 'Зелёный' },
  { v: 'blue', label: 'Синий' },
  { v: 'purple', label: 'Фиолетовый' },
  { v: 'red', label: 'Красный' },
  { v: 'orange', label: 'Оранжевый' },
  { v: 'teal', label: 'Бирюзовый' },
  { v: 'pink', label: 'Розовый' },
  { v: 'lime', label: 'Лаймовый' },
  { v: 'indigo', label: 'Индиго' },
  { v: 'cyan', label: 'Голубой' },
  { v: 'magenta', label: 'Черевика' },
  { v: 'brown', label: 'Коричневый' },
  { v: 'steel', label: 'Стальной' },
];

// Готовые палитры-наборы (пресеты) убраны: тема и акцент выбираются отдельно

const TEXT_OPTIONS: Array<{ v: TextSize; label: string }> = [
  { v: 'small', label: 'Мелкий' },
  { v: 'normal', label: 'Обычный' },
  { v: 'large', label: 'Крупный' },
];

type DialogState = { title: string; message?: string; buttons: DialogButton[] } | null;

export const SettingsScreen: React.FC<Props> = ({
  token,
  demo,
  busy,
  accountName,
  updatedAt,
  onSave,
  onClear,
  onDemo,
  onCheck,
  appVersion,
  prefs,
  onPrefs,
  onMoveTab,
  onClearCache,
  onResetPrefs,
  onExportCsv,
}) => {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(token);
  const [visible, setVisible] = useState(false);
  const [checking, setChecking] = useState(false);
  const [dlg, setDlg] = useState<DialogState>(null);
  const [legal, setLegal] = useState<'privacy' | 'terms' | null>(null);

  // Состояние обновления через GitHub Releases
  const [latest, setLatest] = useState<LatestRelease | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);

  const runCheck = useCallback(async () => {
    setCheckingUpdate(true);
    setUpdateError(null);
    try {
      const rel = await checkForUpdate();
      setLatest(rel);
    } catch (e) {
      setUpdateError(e instanceof Error ? e.message : 'не удалось проверить обновление');
    } finally {
      setCheckingUpdate(false);
    }
  }, []);

  // Проверяем при открытии экрана — один раз
  useEffect(() => {
    void runCheck();
  }, [runCheck]);

  // RuStore: приложение больше не скачивает и не устанавливает APK само.
  // Открываем браузер — установку выполняет система или магазин.
  const onUpdatePress = useCallback(() => {
    if (!latest) {
      void runCheck();
      return;
    }
    setDlg({
      title: `Обновить до ${latest.version}?`,
      message: `Откроется браузер. Скачайте APK (${latest.sizeMb} МБ) и откройте его — Android подтвердит установку. Токен и настройки сохранятся.`,
      buttons: [
        { text: 'Отмена' },
        {
          text: 'Открыть страницу',
          onPress: () => {
            void openUpdatePage(latest ?? undefined).catch((e: unknown) => {
              setDlg({
                title: 'Не удалось открыть браузер',
                message: e instanceof Error ? e.message : 'Попробуйте позже',
                buttons: [{ text: 'Закрыть' }, { text: 'Открыть ссылку', onPress: () => void Linking.openURL(APK_URL) }],
              });
            });
          },
        },
      ],
    });
  }, [latest, runCheck]);

  // RuStore: карточка приложения в магазине — там обновление ставит магазин
  const onRuStorePress = useCallback(() => {
    void openInRuStore().then((ok) => {
      if (ok) return;
      setDlg({
        title: 'RuStore не открылся',
        message: 'Скорее всего магазин не установлен. Скачайте его с rustore.ru и попробуйте снова.',
        buttons: [
          { text: 'Закрыть' },
          { text: 'Сайт RuStore', onPress: () => void Linking.openURL('https://www.rustore.ru/') },
        ],
      });
    });
  }, []);

  useEffect(() => setDraft(token), [token]);

  const trimmed = draft.trim();
  const canSave = trimmed.length >= 20 && !busy;

  const presetHide = HIDE_OPTIONS.some((o) => o.v === prefs.hideBelow && o.v !== CUSTOM);
  // Режим «Своя» хранится отдельно: иначе поле исчезало бы, как только введённое число совпало с пресетом
  const [customHide, setCustomHide] = useState(!presetHide);
  const [hideDraft, setHideDraft] = useState(() => (presetHide ? '' : String(prefs.hideBelow || '')));
  const hideValue = customHide ? CUSTOM : prefs.hideBelow;

  const handleSave = () =>
    setDlg({
      title: 'Сохранить токен?',
      message:
        'Токен хранится только на этом устройстве в зашифрованном виде и никуда не отправляется, кроме серверов Т-Инвестиций.',
      buttons: [{ text: 'Отмена' }, { text: 'Сохранить', onPress: () => onSave(trimmed) }],
    });

  const handleCheck = async () => {
    if (!trimmed) return;
    setChecking(true);
    try {
      const r = await onCheck(trimmed);
      setDlg({ title: r.title, message: r.message, buttons: [{ text: 'Понятно' }] });
    } finally {
      setChecking(false);
    }
  };

  const handleClear = () =>
    setDlg({
      title: 'Удалить токен?',
      message: 'Приложение вернётся в демо-режим.',
      buttons: [{ text: 'Отмена' }, { text: 'Удалить', destructive: true, onPress: onClear }],
    });

  const handleClearCache = () =>
    setDlg({
      title: 'Очистить кэш?',
      message: 'Справочники инструментов загрузятся заново при следующем обновлении.',
      buttons: [
        { text: 'Отмена' },
        {
          text: 'Очистить',
          onPress: () => {
            void onClearCache();
          },
        },
      ],
    });

  const handleReset = () =>
    setDlg({
      title: 'Сбросить настройки?',
      message: 'Все настройки вернутся к значениям по умолчанию. Токен не удаляется.',
      buttons: [{ text: 'Отмена' }, { text: 'Сбросить', destructive: true, onPress: onResetPrefs }],
    });


  const handleDonate = () =>
    setDlg({
      title: 'Поддержать разработчика',
      message:
        `Перевод по номеру карты:

${DONATE_CARD}

Донат ни на что не влияет — приложение и так полностью бесплатно.`,
      buttons: [
        { text: 'Закрыть' },
        { text: 'Скопировать', onPress: () => void Share.share({ message: DONATE_CARD }) },
      ],
    });

  const handleExportCsv = () =>
    setDlg({
      title: 'Экспорт портфеля в CSV?',
      message: 'Список позиций откроется в системном меню «Поделиться» — можно отправить в таблицу или сохранить. Всё происходит на устройстве, без серверов.',
      buttons: [{ text: 'Отмена' }, { text: 'Экспорт', onPress: () => void onExportCsv() }],
    });

  return (
    <ScrollView
      contentContainerStyle={[s.page, { paddingBottom: 28 + insets.bottom }]}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <Text style={s.sectionTitle}>Подключение</Text>
      <Text style={s.hint}>
        Нужен токен только для чтения. Т-Инвестиции → Настройки → Токены для API → выпустить
        токен с доступом «только чтение». Приложение читает портфель и ничего не покупает и не
        продаёт.
      </Text>

      <View style={s.card}>
        <View style={s.inputHead}>
          <Text style={s.inputLabel}>Read-only токен</Text>
          <Pressable onPress={() => setVisible((v) => !v)} hitSlop={12}>
            <Text style={s.eye}>{visible ? 'скрыть' : 'показать'}</Text>
          </Pressable>
        </View>

        <TextInput
          style={s.input}
          value={draft}
          onChangeText={setDraft}
          placeholder="t.xxxxxxxxxxxxxxxxxxxxx"
          placeholderTextColor={C.grey}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          importantForAutofill="no"
          secureTextEntry={!visible}
          multiline={false}
        />

        <Pressable
          style={[s.btn, s.btnGhost, (!trimmed || checking) && s.btnDisabled]}
          disabled={!trimmed || checking}
          onPress={handleCheck}
        >
          {checking ? <ActivityIndicator color={C.text} /> : <Text style={s.btnGhostText}>Проверить токен</Text>}
        </Pressable>

        <Pressable style={[s.btn, s.btnPrimary, !canSave && s.btnDisabled]} disabled={!canSave} onPress={handleSave}>
          {busy ? <ActivityIndicator color={C.onAccent} /> : <Text style={s.btnPrimaryText}>Сохранить и загрузить</Text>}
        </Pressable>

        <Pressable style={[s.btn, s.btnGhost, !token && s.btnDisabled]} onPress={handleClear} disabled={!token}>
          <Text style={[s.btnGhostText, !token && { color: C.dim }]}>Удалить токен</Text>
        </Pressable>

        <Pressable style={[s.btn, s.btnGhost, demo && s.btnDisabled]} onPress={onDemo} disabled={demo}>
          <Text style={[s.btnGhostText, demo && { color: C.dim }]}>
            {demo ? 'Демо-режим включён' : 'Включить демо-режим'}
          </Text>
        </Pressable>
      </View>

      {/* Защита. Языка нет — приложение только на русском.
          Биометрии нет: отпечаток сам по себе токен не открывает, только
          мешал. Код из 6 цифр — единственный вход. */}
      <View style={[s.card, { marginTop: 12 }]}>
        <Text style={s.sectionTitle}>Защита</Text>
        <SwitchRow
          label="Спрашивать код при запуске"
          value={prefs.lockEnabled}
          onChange={(v) => onPrefs({ lockEnabled: v })}
        />
        <Text style={{ color: C.dim, fontSize: 12, marginTop: 8, lineHeight: 17 }}>
          Токен лежит под ключом телефона, код из 6 цифр — это вход в приложение.
          Без кода портфель не открыть, даже если скопировать файл настроек.
        </Text>
      </View>
      <Text style={s.sectionTitle}>Данные</Text>
      <View style={s.card}>
        <Text style={s.inputLabel}>Период графика по умолчанию</Text>
        <Chips options={PERIOD_OPTIONS} value={prefs.defaultPeriod} onChange={(v) => onPrefs({ defaultPeriod: v })} />

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Стартовая вкладка при открытии</Text>
        <Chips options={TAB_START_OPTIONS} value={prefs.defaultTab} onChange={(v) => onPrefs({ defaultTab: v })} />

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Стартовый вид аналитики</Text>
        <Chips
          options={ANALYTICS_VIEW_OPTIONS}
          value={prefs.defaultAnalyticsView}
          onChange={(v) => onPrefs({ defaultAnalyticsView: v })}
        />

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Сглаживание графика портфеля</Text>
        <Chips options={SMOOTHING_OPTIONS} value={prefs.chartSmoothing} onChange={(v) => onPrefs({ chartSmoothing: v })} />

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Высота графиков</Text>
        <Chips options={CHART_HEIGHT_OPTIONS} value={prefs.chartHeight} onChange={(v) => onPrefs({ chartHeight: v })} />

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Интервал автообновления</Text>
        <Chips
          options={REFRESH_OPTIONS}
          value={prefs.refreshIntervalSec}
          onChange={(v) => onPrefs({ refreshIntervalSec: v })}
        />

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Порог «скоро» в календаре выплат</Text>
        <Chips options={SOON_OPTIONS} value={prefs.calendarSoonDays} onChange={(v) => onPrefs({ calendarSoonDays: v })} />
        <SwitchRow label="Прогноз дивидендов в календаре" value={prefs.forecastEnabled} onChange={(v) => onPrefs({ forecastEnabled: v })} />
        <View style={{ height: 8 }} />
        <Text style={s.inputLabel}>Ставка НДФЛ для расчёта «нетто»</Text>
        <Chips options={TAX_OPTIONS} value={prefs.taxRate} onChange={(v) => onPrefs({ taxRate: v === 15 ? 15 : 13 })} />

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Скрывать позиции дешевле</Text>
        <Chips
          options={HIDE_OPTIONS}
          value={hideValue}
          onChange={(v) => {
            if (v === CUSTOM) {
              setCustomHide(true);
              // Поле показывает текущую сумму, чтобы её можно было поправить, а не набрать заново
              if (presetHide) setHideDraft(String(prefs.hideBelow || 2000));
              if (presetHide) onPrefs({ hideBelow: prefs.hideBelow || 2000 });
            } else {
              setCustomHide(false);
              setHideDraft('');
              onPrefs({ hideBelow: v });
            }
          }}
        />
        {customHide && (
          <View style={{ marginTop: 10 }}>
            <Text style={s.inputLabel}>Сумма в ₽</Text>
            <TextInput
              style={s.input}
              keyboardType="number-pad"
              value={hideDraft}
              onChangeText={(t) => {
                const digits = t.replace(/\D/g, '');
                // Поле показывает ровно то, что набрал пользователь: иначе
                // «0» и промежуточные нули схлопывались бы в пустую строку
                setHideDraft(digits);
                onPrefs({ hideBelow: Number(digits) || 0 });
              }}
              placeholder="например, 3000"
              placeholderTextColor={C.grey}
            />
          </View>
        )}

        <View style={{ height: 8 }} />
        <SwitchRow label="Показывать заблокированные" value={prefs.showBlocked} onChange={(v) => onPrefs({ showBlocked: v })} />
        <SwitchRow label="Обновлять при открытии" value={prefs.refreshOnOpen} onChange={(v) => onPrefs({ refreshOnOpen: v })} />
        <SwitchRow label="Автообновление" value={prefs.autoRefresh} onChange={(v) => onPrefs({ autoRefresh: v })} />
        <SwitchRow label="Показывать криптовалюты" value={prefs.cryptoEnabled} onChange={(v) => onPrefs({ cryptoEnabled: v })} />
        <SwitchRow label="Скрывать суммы (глазик)" value={prefs.hideBalances} onChange={(v) => onPrefs({ hideBalances: v })} />
        <SwitchRow
          label="Купоны в календаре выплат"
          value={prefs.calendarShowCoupons}
          onChange={(v) => onPrefs({ calendarShowCoupons: v })}
        />

        {prefs.cryptoEnabled && (
          <>
            <View style={{ height: 12 }} />
            <Text style={s.inputLabel}>Валюта котировок крипты</Text>
            <Chips
              options={CRYPTO_CURRENCY_OPTIONS}
              value={prefs.cryptoCurrency}
              onChange={(v) => onPrefs({ cryptoCurrency: v })}
            />

            <View style={{ height: 12 }} />
            <Text style={s.inputLabel}>Период графика крипты по умолчанию</Text>
            <Chips options={CRYPTO_DAYS_OPTIONS} value={prefs.cryptoDays} onChange={(v) => onPrefs({ cryptoDays: v })} />
          </>
        )}

        <View style={{ height: 8 }} />
        <Pressable style={[s.btn, s.btnGhost]} onPress={handleExportCsv} accessibilityRole="button">
          <Text style={s.btnGhostText}>Экспорт портфеля в CSV</Text>
        </Pressable>
      </View>

      <Text style={s.sectionTitle}>Внешний вид</Text>
      <View style={s.card}>
        <Text style={s.inputLabel}>Тема</Text>
        <Chips options={THEME_OPTIONS} value={prefs.themeMode} onChange={(v) => onPrefs({ themeMode: v })} />

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Акцентный цвет</Text>
        <View style={s.swatchRow}>
          {ACCENT_OPTIONS.map((a) => {
            const active = prefs.accent === a.v;
            return (
              <Pressable
                key={a.v}
                onPress={() => onPrefs({ accent: a.v })}
                accessibilityLabel={a.label}
                style={[s.swatchWrap, active && { borderColor: ACCENTS[a.v] }]}
              >
                <View style={[s.swatch, { backgroundColor: ACCENTS[a.v] }]} />
              </Pressable>
            );
          })}
        </View>

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Фон приложения</Text>
        <View style={s.swatchRow}>
          {WALLPAPERS.map((w) => {
            const active = prefs.wallpaper === w.id;
            return (
              <Pressable
                key={w.id}
                onPress={() => onPrefs({ wallpaper: w.id })}
                accessibilityLabel={w.label}
                style={[s.wallpaperTile, active && { borderColor: C.accent }]}
              >
                <Text style={[s.wallpaperTileText, active && { color: C.accent }]} numberOfLines={1}>
                  {w.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {prefs.wallpaper !== 'none' && (
          <Text style={s.hint}>
            Фон виден в тёмной и светлой теме. В теме «Стекло» вместо него — размытая подложка.
          </Text>
        )}

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Уведомления</Text>
        <SwitchRow
          label="Напоминать за 3 дня до выплаты"
          value={prefs.payoutNotify}
          onChange={(v) => onPrefs({ payoutNotify: v })}
        />
        <Text style={s.hint}>Дивиденды и купоны. Разрешение на уведомления спросит система.</Text>

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Размер текста</Text>
        <Chips options={TEXT_OPTIONS} value={prefs.textSize} onChange={(v) => onPrefs({ textSize: v })} />

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Сортировка позиций</Text>
        <Chips
          options={[
            { v: 'value' as const, label: 'По стоимости' },
            { v: 'yield' as const, label: 'По доходности' },
            { v: 'name' as const, label: 'По названию' },
            { v: 'type' as const, label: 'По типу' },
          ]}
          value={prefs.sortBy}
          onChange={(v) => onPrefs({ sortBy: v })}
        />

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Порядок вкладок</Text>
        {prefs.tabOrder.map((key, i) => (
          <View key={key} style={[s.infoRow, { alignItems: 'center' }]}>
            <Text style={s.infoKey}>{TAB_LABELS[key]}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                onPress={() => onMoveTab(i, -1)}
                disabled={i === 0}
                style={[s.periodBtn, i === 0 && s.btnDisabled]}
                accessibilityLabel={`Поднять ${TAB_LABELS[key]}`}
              >
                <Text style={s.periodText}>↑</Text>
              </Pressable>
              <Pressable
                onPress={() => onMoveTab(i, 1)}
                disabled={i === prefs.tabOrder.length - 1}
                style={[s.periodBtn, i === prefs.tabOrder.length - 1 && s.btnDisabled]}
                accessibilityLabel={`Опустить ${TAB_LABELS[key]}`}
              >
                <Text style={s.periodText}>↓</Text>
              </Pressable>
            </View>
          </View>
        ))}
      </View>
      <Text style={s.sectionTitle}>Обновление</Text>
      <View style={s.card}>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Установлено</Text>
          <Text style={s.infoVal}>{currentVersion()}</Text>
        </View>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Доступно</Text>
          <Text style={s.infoVal}>
            {checkingUpdate ? 'проверяю…' : latest ? latest.version : 'последняя'}
          </Text>
        </View>

        {latest && (
          <Text style={s.hint}>
            Новее на {latest.sizeMb} МБ. Откроется браузер со страницей релиза — APK скачивает
            система, приложение не просит право установки.
          </Text>
        )}

        {!latest && !checkingUpdate && updateError && (
          <Text style={s.description}>{updateError}</Text>
        )}

        {/* Одна кнопка на всё: проверить или открыть страницу релиза в браузере */}
        <Pressable
          style={[s.btn, s.btnPrimary, checkingUpdate && s.btnDisabled]}
          disabled={checkingUpdate}
          onPress={onUpdatePress}
        >
          {checkingUpdate ? (
            <ActivityIndicator color={C.onAccent} />
          ) : (
            <Text style={s.btnPrimaryText}>
              {latest ? `Обновить до ${latest.version}` : 'Проверить обновление'}
            </Text>
          )}
        </Pressable>

        <Text style={s.updateFootnote}>
          {latest
            ? 'Токен и настройки сохранятся. В RuStore новая версия приходит через магазин.'
            : 'Проверка выполняется автоматически при открытии настроек.'}
        </Text>

        {/* Карточка в RuStore: там обновление ставит сам магазин, без APK вручную */}
        <Pressable style={[s.btn, s.btnGhost]} onPress={onRuStorePress}>
          <Text style={s.btnGhostText}>Открыть в RuStore</Text>
        </Pressable>
      </View>

      {/* Помощь: инструкция по токену, ссылка на брокера и донат */}
      <Text style={s.sectionTitle}>Помощь</Text>
      <View style={s.card}>
        <Pressable style={[s.btn, s.btnGhost]} onPress={() => setDlg({ title: 'Как выпустить токен', message: TOKEN_HELP, buttons: [{ text: 'Понятно' }] })}>
          <Text style={s.btnGhostText}>Как выпустить токен Т-Инвестиций</Text>
        </Pressable>
        <Pressable style={[s.btn, s.btnGhost]} onPress={() => void Linking.openURL(INVEST_URL)}>
          <Text style={s.btnGhostText}>Открыть Т-Инвестиции</Text>
        </Pressable>
        <Pressable style={[s.btn, s.btnGhost]} onPress={() => void Linking.openURL(INVEST_PROFILE_URL)}>
          <Text style={s.btnGhostText}>Профиль разработчика в Т-Инвестициях</Text>
        </Pressable>
        <Pressable style={[s.btn, s.btnGhost]} onPress={handleDonate}>
          <Text style={s.btnGhostText}>Поддержать разработчика</Text>
        </Pressable>
      </View>

      <Text style={s.sectionTitle}>О приложении</Text>
      <View style={s.card}>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Версия</Text>
          <Text style={s.infoVal}>{appVersion}</Text>
        </View>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Платформа</Text>
          <Text style={s.infoVal}>Expo SDK 58</Text>
        </View>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>API</Text>
          <Text style={s.infoVal}>T-Invest</Text>
        </View>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Токен</Text>
          <Text style={s.infoVal}>{token ? 'сохранён' : 'не задан'}</Text>
        </View>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Счёт</Text>
          <Text style={s.infoVal} numberOfLines={1}>
            {demo || !accountName ? 'демо' : accountName}
          </Text>
        </View>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Обновлено</Text>
          <Text style={s.infoVal}>{dateTime(updatedAt)}</Text>
        </View>

        <Pressable style={[s.btn, s.btnGhost]} onPress={handleClearCache}>
          <Text style={s.btnGhostText}>Очистить кэш</Text>
        </Pressable>
        <Pressable style={[s.btn, s.btnGhost]} onPress={handleReset}>
          <Text style={s.btnGhostText}>Сбросить настройки</Text>
        </Pressable>
        <Pressable style={[s.btn, s.btnGhost]} onPress={() => setLegal('privacy')}>
          <Text style={s.btnGhostText}>{PRIVACY_TITLE}</Text>
        </Pressable>
        <Pressable style={[s.btn, s.btnGhost]} onPress={() => setLegal('terms')}>
          <Text style={s.btnGhostText}>{TERMS_TITLE}</Text>
        </Pressable>
        <Pressable style={[s.btn, s.btnGhost]} onPress={() => void Linking.openURL(`mailto:${SUPPORT_EMAIL}`)}>
          <Text style={s.btnGhostText}>Связаться с разработчиком</Text>
        </Pressable>
      </View>

      <Text style={s.footer}>
        Данные предоставляются Т-Инвестициями. Не является инвестиционной рекомендацией.
        Приложение не связано с Т-Банком и не является его официальным продуктом.
        Все данные хранятся только на устройстве. Токен отправляется только в API Т-Инвестиций.
        Запросы к CoinGecko не содержат персональных данных.
      </Text>

      <Dialog
        visible={dlg !== null}
        title={dlg?.title ?? ''}
        message={dlg?.message}
        buttons={dlg?.buttons ?? []}
        onClose={() => setDlg(null)}
      />
      <LegalModal
        visible={legal !== null}
        title={legal === 'privacy' ? PRIVACY_TITLE : TERMS_TITLE}
        paragraphs={legal === 'privacy' ? PRIVACY_TEXT : TERMS_TEXT}
        onClose={() => setLegal(null)}
      />
    </ScrollView>
  );
};

// ============================================================================

// ==============================================================================

// ==============================================================================

// ==============================================================================
// 13. App.tsx
// ==============================================================================

// Корневой файл приложения: состояние, загрузка, настройки, вкладки
import React, { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  Share,
  StatusBar,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as Updates from 'expo-updates';

import {
  ApiError,
  checkToken,
  clearDictionaries,
  describeError,
  fetchIncome,
  fetchPortfolio,
  fetchPortfolioHistory,
  fetchUpcomingDividends,
  fetchDividendForecast,
  type DividendForecast,
  type IncomeSummary,
  type UpcomingDividend,
} from './src/api/client';
import { getMockPortfolio } from './src/api/mock';
import { DEFAULT_PREFS, loadPrefs, loadSnapshot, loadToken, removeSnapshot, removeToken, savePrefs, saveSnapshot, saveToken } from './src/api/storage';
import { hasVault, lockSession, openToken, sealToken, verifyPin, wipeVault } from './src/api/vault';
import { OnboardingScreen, type OnboardingResult } from './src/screens/OnboardingScreen';
import { LockScreen } from './src/screens/LockScreen';
import { periodDays, type ChartPeriod, type HistoryResult, type Portfolio, type Position, type Prefs, type Tab } from './src/types';
import { buildPortfolioCsv } from './src/utils/csv';
import { ACCENTS, C } from './src/theme';
import { applyTheme, s } from './src/styles';
import { GlassBackdrop, GlassProvider } from './src/components/glass/GlassContext';
import { Wallpaper } from './src/components/Wallpaper';
import { cancelPayoutNotifications, schedulePayoutNotifications } from './src/native/notifications';
import { Icon, type IconName } from './src/components/Icon';
import { useMaterialYou } from './src/components/glass/useMaterialYou';
import { PortfolioScreen } from './src/screens/PortfolioScreen';
import { AnalyticsScreen } from './src/screens/AnalyticsScreen';
import { GoalScreen } from './src/screens/GoalScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { useBackHandler } from './src/components/useBackHandler';
import { currentVersion } from './src/api/updater';

const APP_VERSION = currentVersion();
const REFRESH_THROTTLE_MS = 10000;

// Иконки — из одного набора (Icon.tsx), а не глифы системного шрифта:
// ■ ◎ ◔ ⚙ рисуются разной толщиной и на разной высоте, из-за чего ряд «пляшет».
const TABS_DEF: Array<{ key: Tab; label: string; icon: IconName }> = [
  { key: 'portfolio', label: 'Портфель', icon: 'wallet' },
  { key: 'goal', label: 'Цель', icon: 'target' },
  { key: 'analytics', label: 'Аналитика', icon: 'chart' },
  { key: 'settings', label: 'Настройки', icon: 'settings' },
];

const EMPTY_PORTFOLIO: Portfolio = {
  totalValue: 0,
  totalYield: 0,
  yieldPercent: 0,
  currency: 'RUB',
  positions: [],
  accountId: '',
  accountName: '',
};

const TEXT_SCALE: Record<string, number> = { small: 0.88, normal: 1, large: 1.2 };

const Root: React.FC = () => {
  const scheme = useColorScheme();
  const [tab, setTab] = useState<Tab>(DEFAULT_PREFS.defaultTab);

  // «Назад» на Android: если открыта не главная вкладка — вернуться на «Портфель»;
  // когда вкладка уже первая, перехват выключен и система сворачивает приложение.
  useBackHandler(tab !== 'portfolio', () => setTab('portfolio'));
  // Бумага, которую надо открыть на вкладке «Портфель»: сюда приходит тап
  // по сегменту кольца в аналитике. App только передаёт заказ, экран сам
  // показывает карточку и просит сбросить.
  const [pendingPosition, setPendingPosition] = useState<Position | null>(null);
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [data, setData] = useState<Portfolio>(getMockPortfolio);
  const [demo, setDemo] = useState(true);
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(true);
  const [needsLoad, setNeedsLoad] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [accountName, setAccountName] = useState('');
  const [fromCache, setFromCache] = useState(false);
  const [offline, setOffline] = useState(false);
  const [period, setPeriod] = useState<ChartPeriod>(DEFAULT_PREFS.defaultPeriod);
  const [history, setHistory] = useState<HistoryResult | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [income, setIncome] = useState<IncomeSummary | null>(null);
  const [upcoming, setUpcoming] = useState<UpcomingDividend[] | null>(null);
  const [forecast, setForecast] = useState<DividendForecast[] | null>(null);
  const [incomeLoading, setIncomeLoading] = useState(false);

  // --- Защита: онбординг и замок ---
  // locked — приложение закрыто экраном кода. Стартуем закрытыми, чтобы не
  // мелькнуть портфелем до первого кадра.
  const [locked, setLocked] = useState(false);
  const [lockAttempts, setLockAttempts] = useState(0);
  // Токен после расшифровки: держим в памяти, чтобы не пересчитывать PBKDF2
  const tokenRef = useRef('');

  // Тема: тёмная/светлая/системная/стекло, акцент, размер текста — до отрисовки экранов
  const glass = prefs.themeMode === 'glass';
  const dark =
    prefs.themeMode === 'dark' || glass || (prefs.themeMode === 'system' && scheme !== 'light');
  // Material You (Android 12+): акцент берём из системных цветов обоев.
  // Если модуля нет или система не поддерживает — остаётся выбранный вручную ACCENTS.
  const materialYou = useMaterialYou(prefs.materialYou);
  const effectiveAccent = materialYou?.accent ?? ACCENTS[prefs.accent] ?? ACCENTS.gold;
  // Подложка стекла: контейнерный цвет Material You или сам акцент.
  const glassTint = materialYou?.accentContainer ?? effectiveAccent;
  const glassTarget = useRef<ComponentRef<typeof View> | null>(null);
  useMemo(() => {
    applyTheme(dark, effectiveAccent, TEXT_SCALE[prefs.textSize] ?? 1, glass);
  }, [dark, glass, effectiveAccent, prefs.textSize]);

  const requestId = useRef(0);
  const alive = useRef(true);
  const lastFetch = useRef<{ token: string; at: number } | null>(null);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const load = useCallback(async (current: string, opts: { silent?: boolean; force?: boolean } = {}) => {
    const last = lastFetch.current;
    if (!opts.force && current && last && last.token === current && Date.now() - last.at < REFRESH_THROTTLE_MS) {
      setFromCache(true);
      return;
    }

    const id = ++requestId.current;

    if (!current) {
      setData(getMockPortfolio());
      setDemo(true);
      setError(null);
      setUpdatedAt(null);
      setAccountName('');
      setFromCache(false);
      setOffline(false);
      return;
    }

    try {
      const portfolio = await fetchPortfolio(current);
      if (!alive.current || id !== requestId.current) return;
      setData(portfolio);
      setDemo(false);
      setNeedsLoad(false);
      setFromCache(false);
      setOffline(false);
      void saveSnapshot(portfolio);
      lastFetch.current = { token: current, at: Date.now() };
      setError(null);
      setUpdatedAt(Date.now());
      setAccountName(portfolio.accountName);
    } catch (e) {
      if (!alive.current || id !== requestId.current) return;
      const auth = e instanceof ApiError && e.isAuth;
      if (auth && !opts.silent) setTab('settings');

      // Сетевой сбой / лимиты: показываем последний удачно загруженный портфель.
      if (!auth) {
        const snap = await loadSnapshot();
        if (snap && alive.current && id === requestId.current) {
          setData(snap.portfolio);
          setDemo(false);
          setNeedsLoad(false);
          setUpdatedAt(snap.at);
          setFromCache(true);
          setOffline(true);
          setError(null);
          return;
        }
      }
      setOffline(false);
      setDemo(false);
      setNeedsLoad(true);
      setError(`Не удалось обновить портфель: ${describeError(e)}`);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [p, stored] = await Promise.all([loadPrefs(), loadToken()]);
      if (cancelled) return;
      setPrefs(p);
      setTab(p.defaultTab);
      setPeriod(p.defaultPeriod);
      // Токен теперь лежит в зашифрованном виде: пока не введён код,
      // расшифровать нечего, поэтому сразу ставим замок.
      const hasSealed = await hasVault();
      if (hasSealed && p.lockEnabled) {
        setLocked(true);
        setLoading(false);
        return;
      }
      setToken(stored);
      if (stored && !p.refreshOnOpen) {
        setDemo(false);
        setData(EMPTY_PORTFOLIO);
        setNeedsLoad(true);
      } else {
        await load(stored, { silent: true });
        // Ошибка загрузки обрабатывается в load(): там же поднимается офлайн-снимок.
      }
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  // Автообновление с настраиваемым интервалом и при возвращении в приложение
  useEffect(() => {
    if (demo || !token || !prefs.autoRefresh) return;
    const id = setInterval(() => {
      if (AppState.currentState === 'active') void load(token, { silent: true });
    }, prefs.refreshIntervalSec * 1000);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') void load(token, { silent: true });
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [demo, token, prefs.autoRefresh, prefs.refreshIntervalSec, load]);

  const updates = Updates.useUpdates();
  useEffect(() => {
    if (!__DEV__ && updates.isUpdatePending) void Updates.reloadAsync();
  }, [updates.isUpdatePending]);

  // Состав портфеля и 10-минутное «ведро» времени: по ним решаем, пора ли пересчитать историю
  const positionsKey = data.positions.map((p) => `${p.figi}:${p.quantity}`).join(',');
  const historyBucket = updatedAt ? Math.floor(updatedAt / 600000) : 0;
  // Повтор после ошибки: через 30 секунд, а не через следующие 10 минут
  const [historyRetry, setHistoryRetry] = useState(0);

  // График по операциям: при смене состава портфеля, периода или токена, и раз в 10 минут
  useEffect(() => {
    if (demo || !token || !data.accountId || data.accountId === 'DEMO') {
      setHistory(null);
      return;
    }
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    setHistoryLoading(true);
    fetchPortfolioHistory(token, data.accountId, data.positions, periodDays(period))
      .then((res) => {
        if (!cancelled) setHistory(res);
      })
      .catch(() => {
        if (cancelled) return;
        setHistory(null);
        retryTimer = setTimeout(() => setHistoryRetry((n) => n + 1), 30000);
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo, token, data.accountId, positionsKey, historyBucket, period, historyRetry]);

  // Доход за год и календарь дивидендов по акциям.
  // Зависим от состава портфеля, а не от всего объекта data: иначе каждое автообновление (раз в минуту) дёргало бы API заново.
  useEffect(() => {
    if (demo || !token || !data.accountId || data.accountId === 'DEMO') {
      setIncome(null);
      setUpcoming(null);
      setForecast(null);
      setIncomeLoading(false);
      return;
    }
    let cancelled = false;
    setIncomeLoading(true);
    setUpcoming(null);
    setForecast(null);
    fetchIncome(token, data.accountId)
      .then((r) => {
        if (!cancelled) setIncome(r);
      })
      .catch(() => {
        if (!cancelled) setIncome(null);
      })
      .finally(() => {
        if (!cancelled) setIncomeLoading(false);
      });
    fetchUpcomingDividends(token, data.positions)
      .catch(() => [] as UpcomingDividend[])
      .then((r) => {
        if (cancelled) return undefined;
        setUpcoming(r);
        // Напоминания за 3 дня до выплаты — только когда список обновлён
        if (prefs.payoutNotify) void schedulePayoutNotifications(r);
        else void cancelPayoutNotifications();
        return fetchDividendForecast(token, data.positions, r).catch(() => [] as DividendForecast[]);
      })
      .then((f) => {
        if (!cancelled && f) setForecast(f);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo, token, data.accountId, positionsKey]);

  useEffect(() => {
    setPeriod(prefs.defaultPeriod);
  }, [prefs.defaultPeriod]);

  // Переключатель напоминаний в настройках: выключили — снимаем запланированные
  useEffect(() => {
    if (!prefs.payoutNotify) void cancelPayoutNotifications();
  }, [prefs.payoutNotify]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load(token, { silent: true });
    } finally {
      setRefreshing(false);
    }
  }, [load, token]);

  const onSave = useCallback(
    async (value: string) => {
      const clean = value.trim();
      setBusy(true);
      try {
        // Сначала проверяем токен: неверный не сохраняем и не переключаем на «Позиции»
        await checkToken(clean);
        await saveToken(clean);
        setToken(clean);
        await load(clean, { force: true });
        setTab('portfolio');
      } catch (e) {
        setError(`Токен не сохранился: ${describeError(e)}`);
      } finally {
        setBusy(false);
      }
    },
    [load],
  );

  const onCheck = useCallback(async (value: string): Promise<{ title: string; message: string }> => {
    try {
      const res = await checkToken(value);
      if (!res.accounts) {
        return { title: 'Токен рабочий', message: 'Но на аккаунте нет брокерских счетов — показывать нечего.' };
      }
      return {
        title: 'Токен рабочий',
        message: `Найдено счетов: ${res.accounts}. Основной: ${res.account?.name || res.account?.id || '—'}`,
      };
    } catch (e) {
      return { title: 'Токен не работает', message: describeError(e) };
    }
  }, []);

  const onClear = useCallback(async () => {
    try {
      await removeToken();
    } catch {
      // хранилище может быть недоступно — состояние всё равно сбрасываем
    }
    // Шифрованная копия тоже уходит: иначе после сброса код всё ещё что-то открывает
    await wipeVault();
    void removeSnapshot();
    requestId.current++;
    lastFetch.current = null;
    setFromCache(false);
    setOffline(false);
    setNeedsLoad(false);
    setToken('');
    setData(getMockPortfolio());
    setDemo(true);
    setError(null);
    setUpdatedAt(null);
    setAccountName('');
  }, []);

  const onDemo = useCallback(() => {
    setData(getMockPortfolio());
    setDemo(true);
    setOffline(false);
    setNeedsLoad(false);
    setError(null);
    setUpdatedAt(null);
    setAccountName('');
  }, []);

  // --- Замок: разблокировка кодом ---
  // Код проверяется тегом на ключе устройства, токен достаётся из копии под тем
  // же ключом — мгновенно, без PBKDF2. Старая схема (код = ключ шифрования)
  // осталась запасной на случай, если копия не прочитается.
  const onUnlock = useCallback(
    async (pin: string): Promise<boolean> => {
      let plain: string | null = null;
      try {
        plain = await verifyPin(pin);
      } catch {
        plain = null;
      }
      if (plain === null) {
        try {
          plain = await openToken(pin);
        } catch {
          setLockAttempts((n) => n + 1);
          return false;
        }
      }
      tokenRef.current = plain;
      setToken(plain);
      setLocked(false);
      setLockAttempts(0);
      setDemo(false);
      // Загружаем портфель уже с расшифрованным токеном. Экран загрузки
      // включаем сами: без этого после кода висел старый пустой экран.
      setLoading(true);
      setError(null);
      try {
        await load(plain, { force: true });
      } finally {
        setLoading(false);
      }
      return true;
    },
    [load],
  );

  // Забыли код: стираем шифрованную копию и просим токен заново
  const onForgotPin = useCallback(async () => {
    await wipeVault();
    // Открытая копия в обычном хранилище тоже должна уйти, иначе код
    // не защищает токен: он читается из loadToken() при следующем запуске
    try {
      await removeToken();
    } catch {
      // хранилище недоступно — vault уже стёрт, этого достаточно
    }
    void removeSnapshot();
    lockSession();
    setLocked(false);
    setToken('');
    setData(getMockPortfolio());
    setDemo(true);
    setNeedsLoad(false);
    updatePrefsRef.current?.({ onboarded: false });
  }, []);

  // --- Онбординг: проверка токена и финиш ---
  const onCheckTokenForOnboarding = useCallback(async (value: string): Promise<boolean> => {
    const res = await checkToken(value);
    return res.accounts > 0;
  }, []);

  const onOnboardingDone = useCallback(
    async (r: OnboardingResult) => {
      // Код шифрует токен: без него данные на диске бесполезны
      if (r.token) {
        await sealToken(r.token, r.pin);
        tokenRef.current = r.token;
        await saveToken(r.token);
        setToken(r.token);
        setDemo(false);
      } else {
        // Демо: хранилища нет, замок не нужен
        await wipeVault();
        try {
          await removeToken();
        } catch {
          // нечего удалять — продолжаем
        }
        setDemo(true);
      }
      updatePrefsRef.current?.({
        onboarded: true,
        lang: r.lang,
        lockEnabled: r.token !== '',
      });
      setLocked(false);
      // Пока грузим портфель — экран загрузки, а не пустой экран
      setLoading(true);
      setError(null);
      try {
        if (r.token) await load(r.token, { force: true });
      } finally {
        setLoading(false);
      }
    },
    [load],
  );

  const updatePrefs = useCallback((patch: Partial<Prefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      void savePrefs(next);
      return next;
    });
  }, []);

  // Свежая ссылка на updatePrefs для обработчиков без зависимостей
  const updatePrefsRef = useRef<((p: Partial<Prefs>) => void) | null>(null);
  updatePrefsRef.current = updatePrefs;

  // Сброс настроек не должен выбрасывать в онбординг: пользователь уже настроил
  // приложение и токен на месте. Сохраняем статус прохождения и язык.
  const resetPrefs = useCallback(() => {
    setPrefs((prev) => {
      const next = { ...DEFAULT_PREFS, onboarded: prev.onboarded, lang: prev.lang };
      void savePrefs(next);
      return next;
    });
  }, []);

  // Portfolio export: CSV through the system share sheet, everything stays on the device
  const onExportCsv = useCallback(() => {
    const csv = buildPortfolioCsv(data, accountName || undefined);
    void Share.share({ message: csv, title: 'True Yieldi — портфель.csv' });
  }, [data, accountName]);

  const onClearCache = useCallback(async () => {
    await clearDictionaries();
    void removeSnapshot();
    setOffline(false);
    lastFetch.current = null;
  }, []);

  const onMoveTab = useCallback((index: number, dir: -1 | 1) => {
    setPrefs((prev) => {
      const order = [...prev.tabOrder];
      const j = index + dir;
      if (j < 0 || j >= order.length) return prev;
      [order[index], order[j]] = [order[j], order[index]];
      const next = { ...prev, tabOrder: order };
      void savePrefs(next);
      return next;
    });
  }, []);

  // План выплат на 12 месяцев (до налога) — основа прогноза цели. В демо-режиме плана нет.
  const planned = useMemo(() => {
    if (demo || !token || needsLoad || !data.accountId) return { gross: 0, count: 0 };
    if (upcoming === null) return null;
    // Цель считаем по ближайшим 12 месяцам, а не по всему календарю до 2035 года
    const horizon = Date.now() + 365 * 24 * 60 * 60 * 1000;
    const next = upcoming.filter((d) => d.t <= horizon);
    return { gross: next.reduce((acc, d) => acc + d.total, 0), count: next.length };
  }, [demo, token, needsLoad, data.accountId, upcoming]);

  const tabs = prefs.tabOrder
    .map((k) => TABS_DEF.find((t) => t.key === k))
    .filter((t): t is (typeof TABS_DEF)[number] => Boolean(t));

  // Первый запуск: приветствие, язык, соглашение, токен, код
  if (!prefs.onboarded) {
    return (
      <View style={s.root}>
        <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
        <OnboardingScreen onCheckToken={onCheckTokenForOnboarding} onDone={onOnboardingDone} />
      </View>
    );
  }

  // Замок: портфель закрыт, пока не введён код
  if (locked) {
    return (
      <View style={s.root}>
        <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
        <LockScreen
          onUnlock={onUnlock}
          biometricEnabled={prefs.biometricEnabled}
          attempts={lockAttempts}
          onForgot={onForgotPin}
        />
      </View>
    );
  }

  if (loading) {
    return (
      <View style={[s.root, s.center]}>
        <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
        <ActivityIndicator size="large" color={C.accent} />
        <Text style={s.loadingText}>Загрузка портфеля…</Text>
      </View>
    );
  }

  return (
    <View style={s.root}>
      {glass && <GlassBackdrop target={glassTarget} accent={effectiveAccent} />}
      {!glass && prefs.wallpaper !== 'none' && <Wallpaper id={prefs.wallpaper} accent={effectiveAccent} />}
      <GlassProvider
        enabled={glass}
        target={glassTarget}
        tint={glassTint}
        highlight="#FFFFFF"
        accent={effectiveAccent}
      >
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />

      <SafeAreaView edges={['top']} style={s.topSafe}>
        <View style={s.header}>
          <View style={s.logoMark} />
          <Text style={s.logo}>True Yieldi</Text>
          <View style={{ flex: 1 }} />
          <Pressable
            onPress={() => updatePrefs({ hideBalances: !prefs.hideBalances })}
            hitSlop={10}
            style={{ marginRight: 14 }}
            accessibilityRole="button"
            accessibilityLabel={prefs.hideBalances ? 'Показать суммы' : 'Скрыть суммы'}
          >
            <Text style={[s.statusText, { color: prefs.hideBalances ? C.accent : C.dim }]}>
              {prefs.hideBalances ? 'показать' : 'скрыть'}
            </Text>
          </Pressable>
          <Pressable
            onPress={onRefresh}
            disabled={demo || refreshing}
            hitSlop={10}
            style={{ flexDirection: 'row', alignItems: 'center' }}
            accessibilityRole="button"
            accessibilityLabel="Обновить портфель"
          >
            <View style={[s.statusDot, { backgroundColor: demo ? C.accent : C.green }]} />
            <Text style={s.statusText}>
              {demo ? 'Демо' : refreshing ? 'Обновление…' : 'Данные актуальны'}
            </Text>
          </Pressable>
        </View>

        {error && (
          <Pressable onPress={() => setError(null)} style={s.errorBar} accessibilityLabel="Закрыть сообщение об ошибке">
            <Text style={s.errorText} numberOfLines={3}>
              {error}
            </Text>
          </Pressable>
        )}
      </SafeAreaView>

      <View style={{ flex: 1 }}>
        {tab === 'portfolio' && (
          <PortfolioScreen
            data={data}
            token={token}
            demo={demo}
            refreshing={refreshing}
            updatedAt={updatedAt}
            fromCache={fromCache}
            offline={offline}
            history={history}
            historyLoading={historyLoading}
            period={period}
            onPeriodChange={setPeriod}
            prefs={prefs}
            onPrefs={updatePrefs}
            needsLoad={needsLoad}
            onRefresh={onRefresh}
            onReconnect={() => setTab('settings')}
            openPosition={pendingPosition}
            onOpenPositionHandled={() => setPendingPosition(null)}
          />
        )}
        {tab === 'goal' && (
          <GoalScreen
            data={data}
            income={income}
            incomeLoading={incomeLoading}
            planned={planned}
            prefs={prefs}
            onPrefs={updatePrefs}
            demo={demo}
          />
        )}
        {tab === 'analytics' && (
          <AnalyticsScreen
            data={data}
            demo={demo}
            income={income}
            incomeLoading={incomeLoading}
            upcoming={upcoming}
            forecast={forecast}
            prefs={prefs}
            onPrefs={updatePrefs}
            onOpenPosition={(p) => {
              // Тап по бумаге в кольце аналитики: переключаем вкладку и открываем её карточку
              setPendingPosition(p);
              setTab('portfolio');
            }}
          />
        )}
        {tab === 'settings' && (
          <SettingsScreen
            token={token}
            demo={demo}
            busy={busy}
            accountName={accountName}
            updatedAt={updatedAt}
            onSave={onSave}
            onClear={onClear}
            onDemo={onDemo}
            onCheck={onCheck}
            appVersion={APP_VERSION}
            prefs={prefs}
            onPrefs={updatePrefs}
            onMoveTab={onMoveTab}
            onClearCache={onClearCache}
            onResetPrefs={resetPrefs}
            onExportCsv={onExportCsv}
          />
        )}
      </View>

      <SafeAreaView edges={['bottom']} style={s.tabSafe}>
        <View style={s.tabBar} accessibilityRole="tablist">
          {tabs.map((item) => {
            const active = tab === item.key;
            return (
              <Pressable
                key={item.key}
                style={s.tabItem}
                hitSlop={6}
                onPress={() => setTab(item.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={item.label}
              >
                <View style={s.tabIconBox}>
                  {/* Один размер и одна толщина обводки у всех четырёх иконок */}
                  <Icon name={item.icon} size={22} strokeWidth={1.8} color={active ? C.accent : C.dim} />
                </View>
                <Text
                  style={[s.tabLabel, active && { color: C.accent }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </SafeAreaView>
      </GlassProvider>
    </View>
  );
};

export default function App(): React.ReactElement {
  return (
    <SafeAreaProvider>
      <Root />
    </SafeAreaProvider>
  );
}

// ============================================================================

// ==============================================================================

// ==============================================================================

// ==============================================================================
// 14. index.ts
// ==============================================================================

// Точка входа приложения: регистрируем корневой компонент
import { registerRootComponent } from 'expo';

import App from './App';

registerRootComponent(App);

// ============================================================================

// ==============================================================================

// ==============================================================================

// ==============================================================================
// 15. src/api/crypto.ts
// ==============================================================================

// Криптовалюты: котировки и графики из CoinGecko (без ключа), кэш 60 секунд.
// Любая монета: id берём из поиска CoinGecko (/search), например 'hamster-kombat'.
// Важно: days=max у бесплатного API теперь 401 — максимум 365 дней.
import axios from 'axios';

// Идентификатор монеты CoinGecko: 'bitcoin', 'ethereum' или любой из поиска
export type CoinId = string;

// Период графика в днях; 'max' убран — бесплатный API его больше не отдаёт
export type ChartRange = 7 | 30 | 90 | 180 | 365;

// Данные выбранной монеты для отображения имени
export interface CoinMeta {
  id: string;
  name: string;
  symbol: string;
}

export interface CoinQuote {
  id: CoinId;
  rub: number;
  usd: number;
  change24h: number;
}

export interface CoinChartPoint {
  t: number;
  price: number;
}

// stale = true: сеть недоступна, показано последнее успешное значение
export interface Cached<T> {
  data: T;
  stale: boolean;
}

const BASE = 'https://api.coingecko.com/api/v3';
const TTL_MS = 60_000;
const SEARCH_TTL_MS = 24 * 60 * 60 * 1000; // список монет почти не меняется
const TIMEOUT = 15_000;

interface Entry {
  at: number;
  value: unknown;
}
const cache = new Map<string, Entry>();

const cached = async <T>(key: string, ttl: number, fetcher: () => Promise<T>): Promise<Cached<T>> => {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return { data: hit.value as T, stale: false };
  try {
    const value = await fetcher();
    cache.set(key, { at: Date.now(), value });
    return { data: value, stale: false };
  } catch (e) {
    if (hit) return { data: hit.value as T, stale: true };
    throw e;
  }
};

// Котировки перечисленных монет (по умолчанию — базовые две)
export const fetchCoinQuotes = (ids: CoinId[] = ['bitcoin', 'ethereum']): Promise<Cached<CoinQuote[]>> =>
  cached(`quotes:${ids.join(',')}`, TTL_MS, async () => {
    const url = `${BASE}/simple/price?ids=${ids.join(',')}&vs_currencies=rub,usd&include_24hr_change=true`;
    const { data } = await axios.get<Record<string, Record<string, number>>>(url, { timeout: TIMEOUT });
    return ids.map((id) => ({
      id,
      rub: Number(data[id]?.rub) || 0,
      usd: Number(data[id]?.usd) || 0,
      change24h: Number(data[id]?.usd_24h_change ?? data[id]?.rub_24h_change) || 0,
    }));
  });

// Поиск монеты по названию или тикеру: «хамстер» → hamster-kombat
export const fetchCoinSearch = async (query: string): Promise<CoinMeta[]> => {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const r = await cached<CoinMeta[]>(`search:${q}`, SEARCH_TTL_MS, async () => {
    const { data } = await axios.get<{ coins?: Array<{ id?: string; name?: string; symbol?: string }> }>(
      `${BASE}/search?query=${encodeURIComponent(q)}`,
      { timeout: TIMEOUT },
    );
    return (data.coins ?? [])
      .filter((c): c is { id: string; name: string; symbol: string } =>
        typeof c.id === 'string' && c.id.length > 0 && typeof c.name === 'string' && typeof c.symbol === 'string')
      .slice(0, 8);
  });
  return r.data;
};

// Уплотнение длинного ряда до maxPoints точек (первая и последняя остаются).
export const downsample = (pts: CoinChartPoint[], maxPoints: number): CoinChartPoint[] => {
  // При maxPoints < 2 шаг делился на ноль, а пустое ведро роняло reduce
  if (maxPoints < 2) return pts.length > 0 ? [pts[0], pts[pts.length - 1]].filter((p, i, arr) => arr.indexOf(p) === i) : [];
  if (pts.length <= maxPoints) return pts;
  const out: CoinChartPoint[] = [];
  const step = (pts.length - 1) / (maxPoints - 1);
  // Каждое ведро даёт свой минимум и максимум, чтобы экстремумы не пропадали
  for (let i = 0; i < maxPoints; i++) {
    const from = Math.round(i * step);
    const to = Math.min(Math.round((i + 1) * step), pts.length - 1);
    const bucket = pts.slice(from, to + 1);
    if (bucket.length === 0) continue;
    const lo = bucket.reduce((a, p) => (p.price < a.price ? p : a));
    const hi = bucket.reduce((a, p) => (p.price > a.price ? p : a));
    out.push(...[lo, hi].sort((a, b) => a.t - b.t));
  }
  // Последняя точка уже могла попасть в последнее ведро — не дублируем
  const last = pts[pts.length - 1];
  if (out.length === 0 || out[out.length - 1].t !== last.t) out.push(last);
  return out;
};

// vsCurrency — валюта графика: 'rub' или 'usd'
export const fetchCoinChart = (
  id: CoinId,
  days: ChartRange,
  vsCurrency: 'rub' | 'usd' = 'rub',
): Promise<Cached<CoinChartPoint[]>> =>
  cached(`chart:${id}:${days}:${vsCurrency}`, TTL_MS, async () => {
    const url = `${BASE}/coins/${id}/market_chart?vs_currency=${vsCurrency}&days=${days}`;
    const { data } = await axios.get<{ prices?: Array<[number, number]> }>(url, { timeout: TIMEOUT });
    const pts = (data.prices ?? [])
      .filter(([t, price]) => Number.isFinite(t) && Number.isFinite(price) && price > 0)
      .map(([t, price]) => ({ t, price }))
      .sort((a, b) => a.t - b.t);
    // Длинные периоды дают тысячи точек: рисовать и трогать их тяжело
    return downsample(pts, 240);
  });

// ============================================================================

// ==============================================================================

// ==============================================================================
// 16. src/components/Crypto.tsx
// ==============================================================================

// Блок «Криптовалюты»: базовые Bitcoin и Ethereum плюс любые монеты из поиска
// CoinGecko (например, Hamster Kombat), интерактивный график с ценой под пальцем.
// Справочный текст — внизу блока.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GestureResponderEvent, PanResponder, Pressable, Text, TextInput, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';

import {
  type Cached,
  type ChartRange,
  type CoinChartPoint,
  type CoinId,
  type CoinMeta,
  type CoinQuote,
  fetchCoinChart,
  fetchCoinQuotes,
  fetchCoinSearch,
} from '../api/crypto';
import { C } from '../theme';
import { s } from '../styles';
import { money, moneyShort, signedPct } from '../utils/format';
import { Pill } from './ui';
import { CryptoDetailScreen } from './CryptoDetail';

/**
 * Цена монеты без округления до нуля. Обычные деньги режут копейки,
 * но у монетки за 0,4 ₽ это дало бы «0 ₽» — поэтому подбираем знаки после запятой.
 */
const priceText = (n: number, currency: string): string => {
  const abs = Math.abs(n);
  if (!Number.isFinite(abs) || abs === 0) return money(0, 2, currency);
  if (abs >= 1) return money(n, 2, currency);
  // 0,1–1 ₽ — 4 знака; 0,01–0,1 — 6; мельче — 8
  const digits = abs >= 0.1 ? 4 : abs >= 0.01 ? 6 : 8;
  return money(n, digits, currency);
};

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_CUSTOM = 8; // больше карточек котировок не влезает по смыслу
const BASE_COINS: CoinMeta[] = [
  { id: 'bitcoin', name: 'Bitcoin', symbol: 'BTC' },
  { id: 'ethereum', name: 'Ethereum', symbol: 'ETH' },
];
const RANGES: Array<{ v: ChartRange; label: string; days: number }> = [
  { v: 7, label: '7 д', days: 7 },
  { v: 30, label: '30 д', days: 30 },
  { v: 90, label: '90 д', days: 90 },
  { v: 180, label: '6 мес', days: 180 },
  { v: 365, label: '1 год', days: 365 },
];

export type CryptoCurrency = 'rub' | 'usd';
const CURRENCY_CODE: Record<CryptoCurrency, string> = { rub: 'RUB', usd: 'USD' };
const CURRENCY_WORD: Record<CryptoCurrency, string> = { rub: 'в ₽', usd: 'в $' };

// Подпись монеты: «Bitcoin · BTC» или, если меты нет, сам id
const coinTitle = (id: CoinId, metas: CoinMeta[]): string => {
  const m = metas.find((x) => x.id === id);
  return m ? `${m.name} · ${m.symbol.toUpperCase()}` : id;
};

// Change over the last ms milliseconds based on chart points
const changeSince = (pts: CoinChartPoint[], ms: number): number | null => {
  if (pts.length < 2) return null;
  const last = pts[pts.length - 1];
  const base = ms > 0 ? pts.find((p) => p.t >= last.t - ms) : pts[0];
  if (!base) return null;
  return base.price > 0 ? (last.price / base.price - 1) * 100 : null;
};

const pad2 = (x: number) => String(x).padStart(2, '0');
// Short date; a year alone is enough when the range spans several years
const shortDate = (t: number, yearsSpan: number): string => {
  const d = new Date(t);
  return yearsSpan >= 2 ? String(d.getFullYear()) : `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${String(d.getFullYear()).slice(2)}`;
};
const fullDate = (t: number): string => {
  const d = new Date(t);
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`;
};

// ---------- Chart with labels and a crosshair line under the finger ----------
// Один палец — цена на дату, два пальца — диапазон. И то и другое уходит в
// заголовок блока (сверху), а не под график с кнопками периодов.
export type CryptoHover = {
  point: CoinChartPoint | null;
  range: [CoinChartPoint, CoinChartPoint] | null;
};

const CryptoChart: React.FC<{
  points: CoinChartPoint[];
  width: number;
  height: number;
  currency: CryptoCurrency;
  onHover: (h: CryptoHover) => void;
  // Смена ключа сбрасывает выбранный диапазон (кнопка «сбросить» в заголовке)
  resetKey?: number;
}> = ({ points, width, height, currency, onHover, resetKey = 0 }) => {
  const [active, setActive] = useState<number | null>(null);
  const [range, setRange] = useState<[number, number] | null>(null);
  const code = CURRENCY_CODE[currency];
  // «Липкий» курсор: точка меняется, только когда палец ушёл достаточно далеко
  // от её центра. Дрожание пальца на ±2 px при удержании больше не мигает датой.
  const stickXRef = useRef<number | null>(null);
  const STICK_PX = 10;
  const JITTER_PX = 3;

  // Новые данные графика: индексы курсора и диапазона могут указывать мимо — сбрасываем
  React.useEffect(() => {
    setActive(null);
    setRange(null);
    stickXRef.current = null;
  }, [points]);

  // Кнопка «сбросить» в заголовке блока
  React.useEffect(() => {
    setRange(null);
  }, [resetKey]);

  // Точка и диапазон уходят в заголовок блока; эффект обязан сидеть до раннего return
  React.useEffect(() => {
    const point = active !== null && active < points.length ? points[active] : null;
    const rg =
      range && range[0] < points.length && range[1] < points.length
        ? ([points[range[0]], points[range[1]]] as [CoinChartPoint, CoinChartPoint])
        : null;
    onHover({ point, range: rg });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, range, points]);

  const hasGeom = width > 0 && height > 0 && points.length >= 2;
  const pad = { l: 6, r: 6, t: 18, b: 16 };
  const w = Math.max(width - pad.l - pad.r, 1);
  const h = Math.max(height - pad.t - pad.b, 1);

  const min = Math.min(...points.map((p) => p.price));
  const max = Math.max(...points.map((p) => p.price));
  const priceRange = max - min || 1;
  const t0 = points[0].t;
  const t1 = points[points.length - 1].t;
  const span = t1 - t0 || 1;
  const yearsSpan = span / (365 * DAY_MS);

  const xOf = (t: number) => pad.l + ((t - t0) / span) * w;
  const yOf = (v: number) => pad.t + h - ((v - min) / priceRange) * h;

  // Индекс точки, ближайшей к горизонтальной координате касания
  const indexAt = (x: number) => {
    const t = t0 + Math.min(Math.max((x - pad.l) / w, 0), 1) * span;
    let best = 0;
    for (let i = 1; i < points.length; i++)
      if (Math.abs(points[i].t - t) < Math.abs(points[best].t - t)) best = i;
    return best;
  };

  // Касание: панель отдаёт скролл экрана при движении вниз и включается
  // только когда палец пошёл вбок или работают два пальца
  const pan = useMemo(() => {
    const handle = (e: GestureResponderEvent) => {
      const ts = e.nativeEvent.touches;
      if (ts.length >= 2 && points.length > 1) {
        const a = indexAt(ts[0].locationX);
        const b = indexAt(ts[1].locationX);
        setRange([Math.min(a, b), Math.max(a, b)]);
        setActive(null);
        stickXRef.current = null;
      } else if (ts.length === 1 && points.length > 1 && width > 0) {
        const x = ts[0].locationX;
        const lastX = stickXRef.current;
        // Микродвижения пальца игнорируем совсем
        if (lastX !== null && Math.abs(x - lastX) < JITTER_PX) return;
        // Новая точка — только если палец вышел из «липкой» зоны текущей
        setActive((prev) => {
          if (prev !== null && prev < points.length) {
            const cx = xOf(points[prev].t);
            if (Math.abs(x - cx) < Math.max(STICK_PX, (w / points.length) * 0.5)) return prev;
          }
          stickXRef.current = x;
          return indexAt(x);
        });
        setRange(null);
      }
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (e, g) =>
        g.numberActiveTouches >= 2 ||
        (Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy)),
      onPanResponderGrant: (e) => {
        stickXRef.current = null;
        handle(e);
      },
      onPanResponderMove: handle,
      onPanResponderRelease: () => {
        stickXRef.current = null;
      },
      // Палец удерживается на графике: прокрутка экрана не отбирает касание,
      // поэтому вертикальное движение не мигает датой
      onPanResponderTerminationRequest: () => false,
      onPanResponderTerminate: () => {
        setActive(null);
        stickXRef.current = null;
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, width]);

  if (!hasGeom) return null;

  const up = points[points.length - 1].price >= points[0].price;
  const color = up ? C.green : C.red;
  const gid = up ? 'cryptoUp' : 'cryptoDown';

  const line = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(p.t).toFixed(1)} ${yOf(p.price).toFixed(1)}`)
    .join(' ');
  const bottom = (pad.t + h).toFixed(1);
  const area = `${line} L${(pad.l + w).toFixed(1)} ${bottom} L${pad.l} ${bottom} Z`;

  const maxIdx = points.reduce((b, p, i, a) => (p.price > a[b].price ? i : b), 0);
  const minIdx = points.reduce((b, p, i, a) => (p.price < a[b].price ? i : b), 0);
  const lastIdx = points.length - 1;

  // A price label never leaves the chart bounds
  const place = (v: number, x: number) => {
    const half = (moneyShort(v, code).length * 3.3);
    if (x - half < pad.l) return { x: pad.l, anchor: 'start' as const };
    if (x + half > width - pad.r) return { x: width - pad.r, anchor: 'end' as const };
    return { x, anchor: 'middle' as const };
  };
  const label = (v: number) => moneyShort(v, code);

  const cur = points[lastIdx];
  const act = active !== null && active < points.length ? points[active] : null;
  const curPos = place(cur.price, xOf(cur.t));
  const maxPos = place(max, xOf(points[maxIdx].t));
  const minPos = place(min, xOf(points[minIdx].t));
  const rangeFrom = range && range[0] < points.length ? points[range[0]] : null;
  const rangeTo = range && range[1] < points.length ? points[range[1]] : null;

  return (
    <View {...pan.panHandlers} style={{ width, height }} accessibilityLabel="График цены. Проведите пальцем, чтобы увидеть цену на дату; два пальца — диапазон">
      <Svg width={width} height={height} pointerEvents="none">
        <Defs>
          <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={color} stopOpacity={0.3} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Path d={area} fill={`url(#${gid})`} />
        <Path d={line} stroke={color} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />

        {/* Выбранный диапазон: подсветка и границы */}
        {rangeFrom && rangeTo && (
          <>
            <Rect
              x={xOf(rangeFrom.t)}
              y={pad.t}
              width={Math.max(xOf(rangeTo.t) - xOf(rangeFrom.t), 0)}
              height={h}
              fill={C.accent}
              fillOpacity={0.12}
            />
            <Path d={`M${xOf(rangeFrom.t).toFixed(1)} ${pad.t} L${xOf(rangeFrom.t).toFixed(1)} ${bottom}`} stroke={C.accent} strokeWidth={1.5} />
            <Path d={`M${xOf(rangeTo.t).toFixed(1)} ${pad.t} L${xOf(rangeTo.t).toFixed(1)} ${bottom}`} stroke={C.accent} strokeWidth={1.5} />
          </>
        )}

        {act && !range && active !== lastIdx && (
          <>
            <Path d={`M${xOf(act.t).toFixed(1)} ${pad.t} L${xOf(act.t).toFixed(1)} ${bottom}`} stroke={C.dim} strokeWidth={1} strokeDasharray="3 3" />
            <Circle cx={xOf(act.t)} cy={yOf(act.price)} r={4.5} fill={C.text} />
          </>
        )}

        {/* Period extremes: hidden while the finger is down, the header shows the exact value */}
        {max > min && !act && !range && maxIdx !== lastIdx && (
          <>
            <Circle cx={xOf(points[maxIdx].t)} cy={yOf(max)} r={3} fill={color} />
            <SvgText x={maxPos.x} y={Math.max(yOf(max) - 5, 10)} fill={C.dim} fontSize={10} textAnchor={maxPos.anchor}>
              {`макс ${label(max)}`}
            </SvgText>
          </>
        )}
        {max > min && !act && !range && minIdx !== lastIdx && (
          <>
            <Circle cx={xOf(points[minIdx].t)} cy={yOf(min)} r={3} fill={color} />
            <SvgText x={minPos.x} y={Math.min(yOf(min) + 14, height - 4)} fill={C.dim} fontSize={10} textAnchor={minPos.anchor}>
              {`мин ${label(min)}`}
            </SvgText>
          </>
        )}

        {/* Current price */}
        <Circle cx={xOf(cur.t)} cy={yOf(cur.price)} r={4} fill={color} />
        <SvgText x={curPos.x} y={Math.max(Math.min(yOf(cur.price) - 7, height - 18), 10)} fill={color} fontSize={11} fontWeight="700" textAnchor={curPos.anchor}>
          {label(cur.price)}
        </SvgText>

        {/* Start and end dates of the range */}
        <SvgText x={pad.l} y={height - 2} fill={C.dim} fontSize={10} textAnchor="start">
          {shortDate(t0, yearsSpan)}
        </SvgText>
        <SvgText x={width - pad.r} y={height - 2} fill={C.dim} fontSize={10} textAnchor="end">
          {shortDate(t1, yearsSpan)}
        </SvgText>
      </Svg>
    </View>
  );
};

export const CryptoSection: React.FC<{
  currency: CryptoCurrency;
  initialDays?: ChartRange;
  // Свои монеты из настроек и их изменение (добавление/удаление)
  customCoins?: CoinMeta[];
  onCoinsChange?: (coins: CoinMeta[]) => void;
  // Скрытые базовые монеты (bitcoin, ethereum) и их изменение
  hiddenBase?: CoinId[];
  onHiddenBaseChange?: (ids: CoinId[]) => void;
}> = ({ currency, initialDays, customCoins = [], onCoinsChange, hiddenBase = [], onHiddenBaseChange }) => {
  const { width } = useWindowDimensions();
  const [quotes, setQuotes] = useState<Cached<CoinQuote[]> | null>(null);
  const [quotesError, setQuotesError] = useState(false);
  // Стартуем с пустого выбора: монета появится из первого элемента списка,
  // а если пользователь всё убрал — останется пусто.
  const [coin, setCoin] = useState<CoinId>('');
  const [range, setRange] = useState<ChartRange>(initialDays ?? 365);
  const [chart, setChart] = useState<Cached<CoinChartPoint[]> | null>(null);
  const [chartError, setChartError] = useState(false);
  const [hover, setHover] = useState<CryptoHover>({ point: null, range: null });
  // Смена ключа сбрасывает диапазон в графике (кнопка «сбросить»)
  const [chartResetKey, setChartResetKey] = useState(0);

  // Поиск монеты: строка ввода, результаты, признак открытого поиска
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<CoinMeta[] | null>(null);
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchError, setSearchError] = useState(false);
  // Открытая полноэкранная карточка монеты (клик по карточке котировки)
  const [openId, setOpenId] = useState<string | null>(null);

  // Видимые монеты: базовые минус скрытые + выбранные пользователем
  const visibleBase = BASE_COINS.filter((b) => !hiddenBase.includes(b.id));
  const metas: CoinMeta[] = [...visibleBase, ...customCoins.filter((c) => !visibleBase.some((b) => b.id === c.id))];
  const metasKey = metas.map((m) => m.id).join(',');
  const hasCoin = metas.some((m) => m.id === coin);

  // Quotes: at once and then every 60 seconds (fetchCoinQuotes caches for 60 seconds too)
  useEffect(() => {
    let cancelled = false;
    const ids = metas.map((m) => m.id);
    // Все монеты убраны: с пустым списком в API не стучимся
    if (ids.length === 0) {
      setQuotes({ data: [], stale: false });
      setQuotesError(false);
      return;
    }
    const run = () => {
      fetchCoinQuotes(ids)
        .then((r) => {
          if (cancelled) return;
          setQuotes(r);
          setQuotesError(false);
        })
        .catch(() => {
          if (!cancelled) setQuotesError(true);
        });
    };
    run();
    const id = setInterval(run, 60_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
    // metas пересобирается при каждом рендере — зависим только от списка id
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metasKey]);

  // Chart of the selected coin, range and currency
  useEffect(() => {
    let cancelled = false;
    setChart(null);
    setChartError(false);
    setHover({ point: null, range: null });
    // Выбранная монета убрана — графика нет
    if (!metasKey.split(',').filter(Boolean).includes(coin)) return;
    fetchCoinChart(coin, range, currency)
      .then((r) => {
        if (!cancelled) setChart(r);
      })
      .catch(() => {
        if (!cancelled) setChartError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [coin, range, currency, metasKey]);

  // Поиск с задержкой: не стучимся в API на каждой букве
  useEffect(() => {
    const q = query.trim();
    if (!searchOpen || q.length < 2) {
      setFound(null);
      setSearchError(false);
      return;
    }
    let cancelled = false;
    setSearchBusy(true);
    setSearchError(false);
    const t = setTimeout(() => {
      fetchCoinSearch(q)
        .then((r) => {
          if (!cancelled) setFound(r);
        })
        .catch(() => {
          if (!cancelled) {
            setFound(null);
            setSearchError(true);
          }
        })
        .finally(() => {
          if (!cancelled) setSearchBusy(false);
        });
    }, 450);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query, searchOpen]);

  const addCoin = (m: CoinMeta) => {
    if (metas.some((x) => x.id === m.id)) {
      setCoin(m.id);
      setSearchOpen(false);
      setQuery('');
      return;
    }
    if (customCoins.length >= MAX_CUSTOM) return;
    onCoinsChange?.([...customCoins, m]);
    setCoin(m.id);
    setSearchOpen(false);
    setQuery('');
    setFound(null);
  };

  // Убрать монету: базовая — в скрытые, своя — совсем
  const removeCoin = (id: CoinId) => {
    const rest = metas.filter((m) => m.id !== id);
    if (BASE_COINS.some((b) => b.id === id)) onHiddenBaseChange?.([...hiddenBase, id]);
    else onCoinsChange?.(customCoins.filter((c) => c.id !== id));
    // Выбранная монета ушла — берём первую из оставшихся
    if (coin === id) setCoin(rest[0]?.id ?? '');
  };

  // Убрать все монеты разом: список пуст, поиск закрыт
  const removeAll = () => {
    onCoinsChange?.([]);
    onHiddenBaseChange?.(BASE_COINS.map((b) => b.id));
    setCoin('');
    setSearchOpen(false);
    setQuery('');
    setFound(null);
  };

  // Выбранная монета ушла из списка (убрали крестиком или кнопкой «Убрать все»)
  // — не держим биткоин в состоянии. Иначе после «Убрать все» и перезапуска
  // приложение снова стартует на биткоине, которого в списке нет.
  useEffect(() => {
    if (metas.length === 0) {
      if (coin !== '') setCoin('');
      return;
    }
    if (!metas.some((m) => m.id === coin)) setCoin(metas[0].id);
    // metas пересобирается каждый рендер — зависим от списка id и текущего выбора
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metasKey, coin]);

  const days = RANGES.find((r) => r.v === range)?.days ?? 365;
  const pts = chart?.data ?? [];
  const change = pts.length > 1 ? changeSince(pts, days * DAY_MS) : null;
  const chartWidth = Math.max(width - 64, 100);

  // The selected currency is the main number, the other one is a subtitle
  const main = (q: CoinQuote) => priceText(currency === 'usd' ? q.usd : q.rub, currency === 'usd' ? 'USD' : 'RUB');
  const secondary = (q: CoinQuote) => (currency === 'usd' ? money(q.rub, 0, 'RUB') : money(q.usd, 2, 'USD'));

  const changeColor = change === null ? C.dim : change >= 0 ? C.green : C.red;
  const rangeLabel = days >= 365 ? '1 год' : `${days} дней`;

  return (
    <>
      <Text style={s.sectionTitle}>Криптовалюты</Text>

      {!quotes && !quotesError && <Text style={s.hint}>Загружаем котировки…</Text>}
      {!quotes && quotesError && <Text style={s.hint}>Не удалось загрузить котировки CoinGecko</Text>}

      {quotes && (
        <>
          {quotes.stale && <Text style={s.hint}>Данные устарели: последнее обновление не удалось</Text>}
          <View style={s.statRow}>
            {/* Убранная монета не показывается, даже если котировка ещё в кэше */}
            {quotes.data.filter((q) => metas.some((m) => m.id === q.id)).map((q) => {
              const on = q.id === coin;
              const canRemove = BASE_COINS.some((b) => b.id === q.id)
                ? !!onHiddenBaseChange
                : !!onCoinsChange;
              return (
                <Pressable
                  key={q.id}
                  onPress={() => setOpenId(q.id)}
                  style={[s.card, s.statCard, on && { borderColor: C.accent }]}
                  accessibilityRole="button"
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text style={[s.statLabel, { flex: 1, marginBottom: 0 }]} numberOfLines={1}>
                      {coinTitle(q.id, metas)}
                    </Text>
                    {canRemove && (
                      <Pressable onPress={() => removeCoin(q.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Убрать ${q.id}`}>
                        <Text style={{ color: C.dim, fontSize: 15, paddingHorizontal: 2 }}>✕</Text>
                      </Pressable>
                    )}
                  </View>
                  <Text style={[s.statValue, { marginTop: 6 }]} numberOfLines={1} adjustsFontSizeToFit>
                    {main(q)}
                  </Text>
                  <Text style={[s.statHint, { marginTop: 4 }]}>{secondary(q)}</Text>
                  <View style={{ marginTop: 8, alignSelf: 'flex-start' }}>
                    <Pill value={q.change24h} />
                  </View>
                </Pressable>
              );
            })}
          </View>
        </>
      )}

      {/* Добавление любой монеты через поиск CoinGecko; «Убрать все» рядом */}
      {!searchOpen ? (
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 8, alignItems: 'center' }}>
          <Pressable onPress={() => setSearchOpen(true)} style={s.chipBtn} accessibilityRole="button">
            <Text style={s.chipText}>＋ Добавить монету</Text>
          </Pressable>
          {metas.length > 0 && (onCoinsChange || onHiddenBaseChange) && (
            <Pressable onPress={removeAll} style={s.chipBtn} accessibilityRole="button" accessibilityLabel="Убрать все монеты">
              <Text style={[s.chipText, { color: C.red }]}>Убрать все</Text>
            </Pressable>
          )}
          {hiddenBase.length > 0 && (
            <Pressable
              onPress={() => onHiddenBaseChange?.([])}
              style={s.chipBtn}
              accessibilityRole="button"
              accessibilityLabel="Вернуть Bitcoin и Ethereum"
            >
              <Text style={s.chipText}>Вернуть базовые</Text>
            </Pressable>
          )}
        </View>
      ) : (
        <View style={[s.card, { marginTop: 8 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TextInput
              style={[s.input, { flex: 1, marginBottom: 0 }]}
              value={query}
              onChangeText={setQuery}
              placeholder="Название или тикер, например hamster"
              placeholderTextColor={C.dim}
              autoFocus
              accessibilityLabel="Поиск монеты"
            />
            <Pressable onPress={() => { setSearchOpen(false); setQuery(''); }} hitSlop={8} accessibilityRole="button">
              <Text style={{ color: C.dim, fontSize: 15 }}>✕</Text>
            </Pressable>
          </View>
          {searchBusy && <Text style={s.emptyHint}>Ищем…</Text>}
          {!searchBusy && searchError && <Text style={s.emptyHint}>Поиск не удался: нет сети</Text>}
          {!searchBusy && !searchError && found !== null && found.length === 0 && query.trim().length >= 2 && (
            <Text style={s.emptyHint}>Ничего не найдено</Text>
          )}
          {!searchBusy && found && found.length > 0 && (
            <View style={{ marginTop: 6 }}>
              {found.map((m) => (
                <Pressable
                  key={m.id}
                  onPress={() => addCoin(m)}
                  style={[s.infoRow, { paddingVertical: 9 }]}
                  accessibilityRole="button"
                  accessibilityLabel={`Добавить ${m.name}`}
                >
                  <Text style={s.infoKey} numberOfLines={1}>
                    {m.name} · {m.symbol.toUpperCase()}
                  </Text>
                  <Text style={[s.infoVal, { color: C.accent }]}>добавить</Text>
                </Pressable>
              ))}
            </View>
          )}
          {customCoins.length >= MAX_CUSTOM && <Text style={s.emptyHint}>Максимум {MAX_CUSTOM} своих монет</Text>}
        </View>
      )}

      <View style={[s.chartCard, { marginTop: 10 }]}>
        {/* Заголовок: выбранная монета и период; выбранная дата — над графиком */}
        <Text style={s.axisText}>
          {metas.length === 0 ? 'Монет нет' : coinTitle(coin, metas)} · {rangeLabel} · {CURRENCY_WORD[currency]}{chart?.stale ? ' · данные устарели' : ''}
        </Text>

        {/* Выбранный диапазон двух пальцев — сверху, с кнопкой «сбросить» */}
        {hover.range ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
            <Text style={{ color: hover.range[1].price >= hover.range[0].price ? C.green : C.red, fontSize: 16, fontWeight: '600', flex: 1 }} numberOfLines={1}>
              {signedPct((hover.range[1].price / hover.range[0].price - 1) * 100)}
              <Text style={{ color: C.dim, fontSize: 12, fontWeight: '600' }}>
                {'  '}{fullDate(hover.range[0].t)} — {fullDate(hover.range[1].t)}
              </Text>
            </Text>
            <Pressable onPress={() => setChartResetKey((k) => k + 1)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Сбросить диапазон">
              <Text style={{ color: C.accent, fontSize: 13, fontWeight: '500' }}>сбросить</Text>
            </Pressable>
          </View>
        ) : hover.point ? (
          <Text style={{ color: C.text, fontSize: 16, fontWeight: '600', marginTop: 4 }}>
            {priceText(hover.point.price, CURRENCY_CODE[currency])}            <Text style={{ color: C.dim, fontSize: 12, fontWeight: '600' }}>  {fullDate(hover.point.t)}</Text>
          </Text>
        ) : (
          <Text style={{ color: changeColor, fontSize: 14, fontWeight: '600', marginTop: 4 }}>
            {change === null ? 'нет данных за период' : `за ${rangeLabel}: ${signedPct(change)}`}
          </Text>
        )}

        <View style={{ marginTop: 8 }}>
          {metas.length === 0 ? (
            <Text style={s.emptyHint}>Монет нет. Нажмите «Добавить монету» — например, хомстера</Text>
          ) : !hasCoin ? (
            <Text style={s.emptyHint}>Монета не выбрана</Text>
          ) : chartError && !chart ? (
            <Text style={s.emptyHint}>График не загрузился</Text>
          ) : !chart ? (
            <Text style={s.emptyHint}>Загружаем график…</Text>
          ) : pts.length > 1 ? (
            <CryptoChart points={pts} width={chartWidth} height={170} currency={currency} onHover={setHover} resetKey={chartResetKey} />
          ) : (
            <Text style={s.emptyHint}>Нет данных за период</Text>
          )}
        </View>
        <Text style={[s.axisText, { marginTop: 4 }]}>Палец по графику — цена на дату; два пальца — диапазон</Text>

        <View style={s.periodRowEq}>
          {RANGES.map((r) => (
            <Pressable
              key={String(r.v)}
              onPress={() => setRange(r.v)}
              style={[s.periodEq, range === r.v && s.periodBtnActive]}
              accessibilityRole="button"
            >
              <Text style={[s.periodText, range === r.v && s.periodTextActive]} numberOfLines={1} adjustsFontSizeToFit>{r.label}</Text>
            </Pressable>
          ))}
        </View>

        {/* Reference text always at the bottom of the block */}
        <Text style={[s.footer, { marginTop: 12, marginBottom: 0 }]}>
          Курсы справочные, источник — CoinGecko, обновление раз в минуту. Криптовалюты — высокорисковый актив,
          возможна полная потеря вложенных средств. Это не индивидуальная инвестиционная рекомендация.
        </Text>
      </View>

      {openId !== null && (
        <CryptoDetailScreen
          coinId={openId}
          metas={metas}
          currency={currency}
          initialDays={range}
          onClose={() => setOpenId(null)}
        />
      )}
    </>
  );
};

// ============================================================================

// ==============================================================================

// ==============================================================================
// 17. src/screens/PositionDetail.tsx
// ==============================================================================

// Детали позиции: график с подписями, доход (дивиденды или купоны), операции
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  fetchBondCoupons,
  fetchBondSchedule,
  fetchDividends,
  fetchPositionDetail,
  type BondSchedule,
  type PayoutItem,
  type PositionDetailData,
} from '../api/client';
import { PERIOD_LIST, periodDays, periodLabel, type ChartPeriod, type Position } from '../types';
import { C } from '../theme';
import { daysUntil, dateRu, fmt, money, signedPct } from '../utils/format';
import { badgeText, displayName, instrumentLabel } from '../utils/instruments';
import { Pill, Sparkline, CandleChart, type CandleHover } from '../components/ui';
import { useBackHandler } from '../components/useBackHandler';
import { s } from '../styles';
import { DISCLAIMER_SHORT } from '../legal';

const PERIODS = PERIOD_LIST;
const DAY = 24 * 60 * 60 * 1000;

// Подписи операций: налоги и выплаты на понятном языке
const OP_LABELS: Record<string, string> = {
  BUY: 'Покупка',
  BUY_CARD: 'Покупка',
  SELL: 'Продажа',
  SELL_CARD: 'Продажа',
  COUPON: 'Купон',
  DIVIDEND: 'Дивиденды',
  DIVIDEND_TAX: 'Налог с дивидендов',
  TAX_DIVIDEND: 'Налог с дивидендов',
  COUPON_TAX: 'Налог с купона',
  TAX_COUPON: 'Налог с купона',
  BROKER_FEE: 'Комиссия брокера',
  TAX: 'Налог',
  TAX_BENEFIT: 'Возврат налога',
  INPUT_SECURITIES: 'Зачисление бумаг',
  OUTPUT_SECURITIES: 'Списание бумаг',
  INPUT: 'Пополнение',
  OUTPUT: 'Вывод',
};

const dmy = (t: number): string => {
  const d = new Date(t);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
};

type Tab = 'price' | 'income' | 'ops';

type Props = {
  token: string;
  accountId: string;
  position: Position;
  demo: boolean;
  currency: string;
  // «Глазик»: скрыть суммы, относящиеся к деньгам пользователя
  hidden: boolean;
  // Ставка НДФЛ из настроек, %
  taxRate: number;
  onBack: () => void;
};

export const PositionDetail: React.FC<Props> = ({ token, accountId, position, demo, currency, hidden, taxRate, onBack }) => {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('price');
  const [period, setPeriod] = useState<ChartPeriod>(30);
  // «Назад» на Android: с вкладок «Доход» и «Операции» — на «Цену», из карточки — в портфель
  useBackHandler(true, () => {
    if (tab !== 'price') setTab('price');
    else onBack();
  });
  const [detail, setDetail] = useState<PositionDetailData | null>(null);
  const [payouts, setPayouts] = useState<PayoutItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  // Цена нужна только для масштаба свечей: через ref, чтобы автообновление не перезагружало график
  const priceRef = useRef(position.currentPrice);
  priceRef.current = position.currentPrice;

  const isBond = /bond/i.test(position.type);
  const isShare = /share/i.test(position.type);
  const cur = position.currency || currency; // валюта цены и выплат бумаги
  const baseCur = currency || 'RUB'; // суммы позиции считаются в рублях
  const digits = position.quantity % 1 === 0 ? 0 : 2;
  const avg = position.quantity > 0 ? position.invested / position.quantity : 0;
  const up = position.yieldProfit >= 0;
  const fx = Boolean(position.fxMissing); // курс валюты неизвестен — рублёвых сумм нет

  // График и операции
  useEffect(() => {
    if (demo || !accountId) return;
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    fetchPositionDetail(token, accountId, position.figi, periodDays(period), priceRef.current)
      .then((d) => {
        if (!cancelled) setDetail(d);
      })
      .catch(() => {
        if (!cancelled) {
          setDetail(null);
          setFailed(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, accountId, position.figi, period, demo]);

  // Дивиденды (акции) или купоны (облигации) за три года и год вперёд
  useEffect(() => {
    if (demo || (!isShare && !isBond)) return;
    let cancelled = false;
    setPayouts(null);
    const now = Date.now();
    const load = isBond ? fetchBondCoupons : fetchDividends;
    load(token, position.figi, now - 3 * 365 * DAY, now + 365 * DAY)
      .then((items) => {
        if (!cancelled) setPayouts(items);
      })
      .catch(() => {
        if (!cancelled) setPayouts([]);
      });
    return () => {
      cancelled = true;
    };
  }, [token, position.figi, demo, isShare, isBond]);

  const first = detail && detail.closes.length ? detail.closes[0].price : 0;
  const last = detail && detail.closes.length ? detail.closes[detail.closes.length - 1].price : 0;
  const chgRub = last - first;
  const chgPct = first > 0 ? (chgRub / first) * 100 : 0;

  // Hover state for candle chart
  const [candleHover, setCandleHover] = useState<CandleHover>({ candle: null, x: 0 });

  // Выплаты за последние 12 месяцев (факт) и в ближайший год (план)
  const now = Date.now();
  const paidYear = (payouts ?? []).filter((x) => x.t <= now && x.t >= now - 365 * DAY);
  const plannedYear = (payouts ?? []).filter((x) => x.t > now && x.t <= now + 365 * DAY);
  const paidSum = paidYear.reduce((a, x) => a + x.amount, 0);
  const yieldPct = position.currentPrice > 0 && position.quantity > 0 ? (paidSum / position.currentPrice) * 100 : 0;
  const plannedYieldPct =
    position.currentPrice > 0
      ? (plannedYear.reduce((a, x) => a + x.amount, 0) / position.currentPrice) * 100
      : 0;

  // Расписание облигации: погашение и ближайший купон
  const [bondSchedule, setBondSchedule] = useState<BondSchedule | null>(null);
  useEffect(() => {
    if (demo || !isBond || !position.figi) return;
    let cancelled = false;
    fetchBondSchedule(token, position.figi)
      .then((bs) => {
        if (!cancelled) setBondSchedule(bs);
      })
      .catch(() => {
        if (!cancelled) setBondSchedule(null);
      });
    return () => {
      cancelled = true;
    };
  }, [token, position.figi, demo, isBond]);

  const maturity = bondSchedule && bondSchedule.maturity > 0 ? bondSchedule.maturity : null;
  const daysToMaturity = maturity !== null ? daysUntil(maturity) : null;
  const nextCouponDays = bondSchedule?.nextCoupon
    ? daysUntil(bondSchedule.nextCoupon.date)
    : null;
  const nextCouponTotal = bondSchedule?.nextCoupon
    ? bondSchedule.nextCoupon.amount * position.quantity
    : 0;

  const tabBtn = (k: Tab, label: string) => (
    <Pressable
      key={k}
      onPress={() => setTab(k)}
      style={[s.periodEq, tab === k && s.periodBtnActive]}
      accessibilityRole="button"
    >
      <Text style={[s.periodText, tab === k && s.periodTextActive]} numberOfLines={1} adjustsFontSizeToFit>{label}</Text>
    </Pressable>
  );

  return (
    <ScrollView contentContainerStyle={[s.page, { paddingBottom: 28 + insets.bottom }]}>
      <Pressable onPress={onBack} hitSlop={12} style={{ paddingVertical: 10 }} accessibilityRole="button">
        <Text style={[s.eye, { fontSize: 14 }]}>← К позициям</Text>
      </Pressable>
      <Text style={s.footer}>{DISCLAIMER_SHORT}</Text>

      <View style={[s.rowTop, { marginBottom: 6 }]}>
        <View style={s.tickerBadge}>
          <Text style={s.tickerText} numberOfLines={1}>
            {badgeText(position)}
          </Text>
        </View>
        <View style={s.rowMiddle}>
          <Text style={s.rowName}>{displayName(position)}</Text>
          <Text style={s.rowSub}>
            {instrumentLabel(position.type)} · лот {position.lot}
            {position.blocked ? ' · заблок.' : ''}
          </Text>
        </View>
      </View>

      <Text style={s.bigValue} numberOfLines={1} adjustsFontSizeToFit>
        {money(position.currentPrice, 2, cur)}
      </Text>
      <View style={s.heroRow}>
        <Pill value={position.yieldPercent} />
        <Text style={[s.heroProfit, { color: up ? C.green : C.red }]}>
          {up ? '+' : ''}
          {hidden ? '•••••' : fx ? '—' : money(position.yieldProfit, 2, baseCur)} · всего, с покупки
        </Text>
      </View>

      {/* Для облигаций: срок до погашения и ближайший купон — справочные данные внизу экрана */}

      <View style={s.periodRowEq}>
        {tabBtn('price', 'Цена')}
        {tabBtn('income', isBond ? 'Купоны' : isShare ? 'Дивиденды' : 'Доход')}
        {tabBtn('ops', 'Операции')}
      </View>

      {tab === 'price' && (
        <>
          <View style={[s.chartCard, { marginTop: 12 }]}>
            <Text style={{ color: chgRub >= 0 ? C.green : C.red, fontSize: 14, fontWeight: '600' }}>
              за {periodLabel(period)}: {chgRub >= 0 ? '+' : ''}
              {money(chgRub, 2, cur)} ({signedPct(chgPct)})
            </Text>
            <Text style={s.axisText}>
              {first > 0 ? `от ${money(first, 2, cur)} до ${money(last, 2, cur)} · цена закрытия` : 'Цена закрытия по дням'}
            </Text>
            {/* Hover info for candle chart */}
            {candleHover.candle && (
              <View style={{ marginTop: 8, padding: 8, backgroundColor: C.card2, borderRadius: 8 }}>
                <Text style={{ color: C.text, fontSize: 13, fontWeight: '500' }}>
                  {candleHover.candle.t
                    ? detail?.interval === 'hour'
                      ? new Date(candleHover.candle.t).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
                      : new Date(candleHover.candle.t).toLocaleDateString('ru-RU', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })
                    : ''}
                </Text>
                <Text style={{ color: C.dim, fontSize: 12, marginTop: 2 }}>
                  O {money(candleHover.candle.open, 2, cur)}  H {money(candleHover.candle.high, 2, cur)}  L {money(candleHover.candle.low, 2, cur)}  C {money(candleHover.candle.close, 2, cur)}
                </Text>
              </View>
            )}
            <View style={{ marginTop: 8 }}>
              {demo ? (
                <Text style={s.emptyHint}>График доступен после подключения токена</Text>
              ) : loading && !detail ? (
                <ActivityIndicator color={C.accent} />
              ) : failed || !detail ? (
                <Text style={s.emptyHint}>Не удалось загрузить свечи</Text>
              ) : detail.candles.length > 1 ? (
                <CandleChart
                  candles={detail.candles}
                  width={Math.max(width - 64, 100)}
                  height={150}
                  interval={detail.interval}
                  onHover={setCandleHover}
                />
              ) : detail.closes.length > 1 ? (
                <Sparkline data={detail.closes.map((c) => c.price)} width={Math.max(width - 64, 100)} height={130} />
              ) : (
                <Text style={s.emptyHint}>Нет свечей за период</Text>
              )}
            </View>
            <View style={s.periodRowEq}>
              {PERIODS.map((p) => (
                <Pressable
                  key={p}
                  onPress={() => {
                    setPeriod(p);
                    setCandleHover({ candle: null, x: 0 });
                  }}
                  style={[s.periodEq, period === p && s.periodBtnActive]}
                  accessibilityRole="button"
                >
                  <Text style={[s.periodText, period === p && s.periodTextActive]} numberOfLines={1} adjustsFontSizeToFit>{periodLabel(p)}</Text>
                </Pressable>
              ))}
            </View>
          </View>

        </>
      )}

      {tab === 'income' && (
        <>
          <Text style={[s.sectionTitle, { marginTop: 12 }]}>
            {isBond ? 'Купоны и доходность' : isShare ? 'Дивиденды и доходность' : 'Доход'}
          </Text>
          {demo ? (
            <View style={s.card}>
              <Text style={s.emptyHint}>Доступно после подключения токена</Text>
            </View>
          ) : !isShare && !isBond ? (
            <View style={s.card}>
              <Text style={s.emptyHint}>Для этого типа бумаг выплаты не отображаются</Text>
            </View>
          ) : payouts === null ? (
            <View style={s.card}>
              <ActivityIndicator color={C.accent} />
            </View>
          ) : (
            <>
              <View style={s.card}>
                <View style={s.infoRow}>
                  <Text style={s.infoKey}>{isBond ? 'Купонов за 12 мес.' : 'Дивидендов за 12 мес.'}</Text>
                  <Text style={s.infoVal}>{hidden ? '•••••' : money(paidSum, 2, cur)}</Text>
                </View>
                <View style={s.infoRow}>
                  <Text style={s.infoKey}>Доходность за 12 мес.</Text>
                  <Text style={s.infoVal}>{fmt(yieldPct, 2)}%</Text>
                </View>
                <View style={s.infoRow}>
                  <Text style={s.infoKey}>Запланировано на год</Text>
                  <Text style={s.infoVal}>
                    {hidden ? '•••••' : money(plannedYear.reduce((a, x) => a + x.amount, 0), 2, cur)} · {fmt(plannedYieldPct, 2)}%
                  </Text>
                </View>
                <View style={s.infoRow}>
                  <Text style={s.infoKey}>После налога {taxRate}% (ориентировочно)</Text>
                  <Text style={s.infoVal}>{hidden ? '•••••' : money(paidSum * (1 - taxRate / 100), 2, cur)}</Text>
                </View>
              </View>

              <Text style={s.sectionTitle}>{isBond ? 'График купонов' : 'История выплат'}</Text>
              <View style={s.card}>
                {payouts.length === 0 ? (
                  <Text style={s.emptyHint}>Выплат в данных API не найдено</Text>
                ) : (
                  [...payouts]
                    .reverse()
                    .slice(0, 30)
                    .map((x, i) => (
                      <View key={`${x.t}-${i}`} style={s.infoRow}>
                        <Text style={s.infoKey}>
                          {dmy(x.t)}
                          {x.t > now ? ' · план' : ''}
                        </Text>
                        <Text style={[s.infoVal, { color: x.t > now ? C.dim : C.green }]}>
                          {money(x.amount, 2, x.currency)} на бумагу
                        </Text>
                      </View>
                    ))
                )}
              </View>
              <Text style={s.footer}>
                Налог удерживается брокером. Сумма после налога — ориентировочный расчёт по ставке {taxRate}%.
              </Text>
            </>
          )}
        </>
      )}

      {tab === 'ops' && (
        <>
          <Text style={[s.sectionTitle, { marginTop: 12 }]}>Операции за год</Text>
          <View style={s.card}>
            {demo ? (
              <Text style={s.emptyHint}>Доступно после подключения токена</Text>
            ) : !detail ? (
              <Text style={s.emptyHint}>{loading ? 'Загружаем операции…' : 'Операции не загрузились'}</Text>
            ) : detail.operations.length === 0 ? (
              <Text style={s.emptyHint}>Операций за последний год нет</Text>
            ) : (
              detail.operations.slice(0, 30).map((o, i) => (
                <View key={`${o.t}-${i}`} style={s.infoRow}>
                  <Text style={s.infoKey}>
                    {dmy(o.t)} · {OP_LABELS[o.kind] ?? o.kind.toLowerCase()}
                    {o.quantity > 0 ? ` · ${fmt(o.quantity, 0)} шт` : ''}
                  </Text>
                  <Text style={[s.infoVal, { color: o.payment >= 0 ? C.green : C.text }]}>
                    {hidden ? '•••••' : money(o.payment, 2, o.currency)}
                  </Text>
                </View>
              ))
            )}
          </View>
        </>
      )}
      {/* Справочные данные — всегда в самом низу экрана */}
      {isBond && (
        <View style={s.card}>
          <View style={s.infoRow}>
            <Text style={s.infoKey}>До погашения</Text>
            <Text style={s.infoVal}>
              {daysToMaturity !== null
                ? daysToMaturity > 0
                  ? `${daysToMaturity} дн · ${dateRu(maturity)}`
                  : 'погашена'
                : '—'}
            </Text>
          </View>
          <View style={s.infoRow}>
            <Text style={s.infoKey}>Купонов впереди</Text>
            <Text style={s.infoVal}>{bondSchedule ? bondSchedule.coupons.length : '—'}</Text>
          </View>
          {bondSchedule?.nextCoupon && (
            <View style={s.infoRow}>
              <Text style={s.infoKey}>Ближайший купон</Text>
              <Text style={s.infoVal}>
                {hidden ? '•••••' : money(nextCouponTotal, 2, cur)} ·{' '}
                {nextCouponDays !== null && nextCouponDays >= 0
                  ? `через ${nextCouponDays} дн`
                  : 'скоро'}
              </Text>
            </View>
          )}
          {yieldPct > 0 && (
            <View style={s.infoRow}>
              <Text style={s.infoKey}>Купонная доходность</Text>
              <Text style={s.infoVal}>{fmt(yieldPct, 2)}% годовых</Text>
            </View>
          )}
        </View>
      )}

      <Text style={s.sectionTitle}>Позиция</Text>
      <View style={s.card}>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Количество</Text>
          <Text style={s.infoVal}>{fmt(position.quantity, digits)} шт</Text>
        </View>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Средняя цена покупки</Text>
          <Text style={s.infoVal}>{hidden || fx ? '•••••' : money(avg, 2, baseCur)}</Text>
        </View>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Вложено</Text>
          <Text style={s.infoVal}>{hidden || fx ? '•••••' : money(position.invested, 0, baseCur)}</Text>
        </View>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Стоимость сейчас</Text>
          <Text style={s.infoVal}>{hidden || fx ? '•••••' : money(position.totalValue, 0, baseCur)}</Text>
        </View>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Прибыль (₽ и %)</Text>
          <Text style={[s.infoVal, { color: up ? C.green : C.red }]}>
            {up ? '+' : ''}
            {hidden || fx ? `••••• · ${signedPct(position.yieldPercent)}` : `${money(position.yieldProfit, 0, baseCur)} · ${signedPct(position.yieldPercent)}`}
          </Text>
        </View>
      </View>
    </ScrollView>
  );
};

// ============================================================================

// ==============================================================================

// ==============================================================================

// ==============================================================================
// 18. src/components/Dialog.tsx
// ==============================================================================

// Свои диалоги и окна вместо системных Alert: тёмная/светлая тема, акцент
import React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

import { C } from '../theme';

export type DialogButton = {
  text: string;
  onPress?: () => void;
  destructive?: boolean;
};

export const Dialog: React.FC<{
  visible: boolean;
  title: string;
  message?: string;
  buttons: DialogButton[];
  onClose: () => void;
}> = ({ visible, title, message, buttons, onClose }) => (
  <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
    {/* Затемняющая подложка — отдельный слой, а не стиль на Pressable:
        на Android фон с прозрачностью у тач-контейнера иногда не отрисовывается,
        и диалог повисал прозрачным поверх экрана. */}
    <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
      <Pressable
        style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.62)' }}
        onPress={onClose}
      />
      <View
        style={{
          backgroundColor: C.card,
          borderRadius: 18,
          padding: 18,
          borderWidth: 1,
          borderColor: C.line,
          elevation: 12,
          shadowColor: '#000',
          shadowOpacity: 0.45,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: 8 },
        }}
      >
        <Text style={{ color: C.text, fontSize: 17, fontWeight: '600', marginBottom: 6 }}>{title}</Text>
        {message ? <Text style={{ color: C.dim, fontSize: 14, lineHeight: 20 }}>{message}</Text> : null}
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 16, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          {buttons.map((b) => (
            <Pressable
              key={b.text}
              onPress={() => {
                onClose();
                b.onPress?.();
              }}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 10,
                borderRadius: 12,
                backgroundColor: b.destructive ? 'rgba(246,70,93,0.14)' : C.card2,
              }}
              accessibilityRole="button"
            >
              <Text style={{ color: b.destructive ? C.red : C.text, fontWeight: '500' }}>{b.text}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  </Modal>
);

// Полноэкранное окно с текстом документа (политика, соглашение)
export const LegalModal: React.FC<{
  visible: boolean;
  title: string;
  paragraphs: string[];
  onClose: () => void;
}> = ({ visible, title, paragraphs, onClose }) => (
  <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: 48 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12 }}>
        <Text style={{ color: C.text, fontSize: 18, fontWeight: '600', flex: 1 }}>{title}</Text>
        <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button">
          <Text style={{ color: C.accent, fontWeight: '500' }}>Закрыть</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }}>
        {paragraphs.map((t, i) => (
          <Text key={i} style={{ color: C.text, fontSize: 14, lineHeight: 21, marginBottom: 12 }}>
            {t}
          </Text>
        ))}
      </ScrollView>
    </View>
  </Modal>
);

// ============================================================================

// ==============================================================================

// ==============================================================================

// ==============================================================================
// 19. src/legal.ts
// ==============================================================================

// Тексты документов приложения.
//
// ВАЖНО: единственный источник правды для юридических текстов — этот файл.
// docs/*.md и docs/*.html генерируются из него скриптами:
//   node scripts/gen-legal-docs.js   → Markdown
//   node scripts/gen-legal-html.js   → HTML для GitHub Pages
// Править docs/ руками бессмысленно: при следующей генерации изменения затрутся.
export const SUPPORT_EMAIL = 'vertyshka999@yandex.ru';

// Дата вступления в силу — константой, а не строкой в каждом абзаце
const EFFECTIVE_DATE = '6 декабря 2026 г';
const REVISION = '3.1';
const APP_NAME = 'True Yieldi';

// Подзаголовок под названием документа
export const DOC_SUBTITLE = `Дата вступления в силу: ${EFFECTIVE_DATE}. Редакция ${REVISION}.`;

export const PRIVACY_TITLE = 'Политика конфиденциальности';

// Каждый элемент — отдельный абзац. Первые слова абзаца — заголовок пункта,
// генераторы делают из него <h2> и подзаголовок в Markdown.
export const PRIVACY_TEXT: string[] = [
  '1. Общие положения. Настоящая Политика определяет порядок обращения с данными в приложении '
    + `${APP_NAME} (далее — «Приложение»). Приложение работает на устройстве Пользователя и не имеет `
    + 'собственного сервера для централизованного хранения или сбора персональных данных Пользователей. '
    + 'Разработчик не получает удалённый доступ к данным, которые остаются на устройстве Пользователя, '
    + 'если Пользователь сам не передаёт их третьим сервисам.',

  '2. Какие данные не собираются на серверах Разработчика. В текущей архитектуре Разработчик не '
    + 'осуществляет централизованный сбор, хранение или продажу персональных данных Пользователей, '
    + 'включая имя и фамилию, паспортные данные, номер телефона, адрес электронной почты, геолокацию, '
    + 'список контактов, историю использования Приложения и биометрические данные. Если архитектура '
    + 'Приложения изменится и появится серверный сбор данных, настоящая Политика будет обновлена до '
    + 'начала такого сбора.',

  '3. Какие данные хранятся на устройстве. На устройстве Пользователя могут храниться read-only токен '
    + 'Т-Инвестиций в защищённом хранилище Android (SecureStore) с шифрованием средствами ОС; настройки '
    + 'Приложения (тема, акцент, размер шрифта, порядок вкладок) в локальном хранилище; кэш запросов к '
    + 'API только для ускорения работы. Эти данные остаются под контролем Пользователя. Пользователь '
    + 'может удалить токен и кэш через настройки Приложения.',

  '4. Передача данных третьим сервисам. Токен Т-Инвестиций передаётся только в API Т-Инвестиций '
    + '(invest-public-api.tbank.ru) для получения данных портфеля — аналогично работе через личный '
    + 'кабинет брокера. Для получения курсов криптовалют Приложение обращается к CoinGecko '
    + '(api.coingecko.com). Для проверки обновлений — к GitHub (api.github.com). Эти запросы не содержат '
    + 'токена Т-Инвестиций и не содержат персональных данных Пользователя, за исключением технических '
    + 'данных, необходимых для сетевого взаимодействия (например, IP-адрес), которые обрабатываются '
    + 'соответствующими сервисами по их собственным политикам. Разработчик не получает и не хранит эти '
    + 'технические данные. Приложение не контролирует политики сторонних сервисов. Пользователю '
    + 'рекомендуется ознакомиться с ними отдельно.',

  '5. Сторонние компоненты и будущие модули. Приложение может содержать сторонние компоненты, '
    + 'необходимые для его функционирования. Если в будущем в Приложение будут внедрены рекламные, '
    + 'аналитические или иные модули, обрабатывающие данные Пользователя, настоящая Политика будет '
    + 'обновлена до начала их использования. Такие модули могут обрабатывать технические данные '
    + '(например, идентификаторы устройства, IP-адрес, сведения о взаимодействии с Приложением) в '
    + 'соответствии с политиками соответствующих поставщиков. Актуальная редакция Политики всегда '
    + 'доступна в Приложении.',

  '6. Правовые основания. Обращение с данными осуществляется на основании согласия Пользователя, '
    + 'выраженного в добровольном предоставлении токена и использовании Приложения, а также в '
    + 'соответствии с Федеральным законом № 152-ФЗ «О персональных данных» в той мере, в какой он '
    + 'применим. Поскольку в текущей архитектуре Разработчик не осуществляет централизованную обработку '
    + 'персональных данных на своих серверах, Разработчик не выступает оператором персональных данных в '
    + 'отношении данных, остающихся на устройстве. Если в будущем появится серверный сбор данных, '
    + 'Политика будет обновлена до начала такого сбора.',

  '7. Права Пользователя. Пользователь вправе в любой момент удалить токен через «Настройки» → '
    + '«Удалить токен»; очистить кэш через «Настройки» → «Очистить кэш»; отозвать токен и управлять '
    + 'доступом в личном кабинете Т-Инвестиций; удалить Приложение и все локальные данные средствами '
    + 'устройства. Разработчик не может восстановить удалённые данные, поскольку они хранятся только на '
    + 'устройстве Пользователя.',

  '8. Безопасность. Токен хранится в защищённом хранилище, изолированном средствами Android. '
    + 'Приложение не передаёт токен третьим лицам, кроме API Т-Инвестиций, и не ведёт логи токена. '
    + 'Разработчик не гарантирует абсолютную защиту данных в случае компрометации устройства, '
    + 'вредоносного ПО, получения доступа третьими лицами, а также иных обстоятельств вне контроля '
    + 'Приложения. Пользователь самостоятельно отвечает за безопасность устройства и конфиденциальность '
    + 'токена.',

  '9. Дети. Приложение не предназначено для лиц младше 18 лет. Разработчик не собирает данные '
    + 'несовершеннолетних. Если Пользователю стало известно, что несовершеннолетний использует '
    + 'Приложение, он должен удалить локальные данные и прекратить использование.',

  '10. Изменения Политики. Актуальная версия Политики всегда доступна в Приложении («Настройки» → '
    + '«Политика конфиденциальности»). Продолжая использовать Приложение после изменения Политики, '
    + 'Пользователь принимает её новую редакцию.',

  `11. Контакты. Вопросы по обработке данных: ${SUPPORT_EMAIL}. Срок ответа — 30 календарных дней с `
    + 'момента запроса.',
];

export const TERMS_TITLE = 'Пользовательское соглашение';

export const TERMS_TEXT: string[] = [
  '1. Принятие условий. Настоящее Пользовательское соглашение (далее — «Соглашение») регулирует '
    + `использование приложения ${APP_NAME} (далее — «Приложение»). Устанавливая, открывая, запуская или `
    + 'иным образом используя Приложение, Пользователь подтверждает, что ознакомился с настоящим '
    + 'Соглашением и Политикой конфиденциальности, принимает их безоговорочно, действует добровольно и на '
    + 'свой риск, а также является дееспособным лицом, достигшим 18 лет. Если Пользователь не согласен с '
    + 'любым условием — он обязан не использовать Приложение и удалить его.',

  '2. Назначение Приложения. Приложение предоставляет справочную и информационную информацию о составе '
    + 'инвестиционного портфеля, рыночных данных и ориентировочных расчётах, получаемых через публичные '
    + 'API Т-Инвестиций и иные открытые источники. Приложение не является инвестиционным советником, '
    + 'брокером, депозитарием, управляющей компанией, доверительным управляющим, агентом, поверенным, '
    + 'финансовым или налоговым консультантом, профессиональным участником рынка ценных бумаг. Приложение '
    + 'не осуществляет управление ценными бумагами, не совершает сделок, не выставляет заявки, не '
    + 'передаёт поручения брокеру и не имеет права торговли.',

  '3. Отсутствие фидуциарных обязанностей. Разработчик не является и не принимает на себя обязанности '
    + 'действовать в интересах Пользователя, выявлять его инвестиционный профиль, цели, опыт, финансовое '
    + 'положение или ограничения. Никакие отношения доверительного управления, агентирования, поручения '
    + 'или консультирования не возникают. Разработчик не обязан предоставлять Пользователю индивидуальные '
    + 'рекомендации или предупреждать о каждом риске конкретной сделки.',

  '4. Не является инвестиционной рекомендацией. Всё, что отображает Приложение — стоимость портфеля, '
    + 'доходность, дивиденды, купоны, аналитика, прогнозы выплат, графики, расчёты и любые иные '
    + 'показатели — носит исключительно информационный и ориентировочный характер. Это не индивидуальная '
    + 'инвестиционная рекомендация в смысле Федерального закона № 39-ФЗ «О рынке ценных бумаг», не '
    + 'налоговая консультация, не финансовый совет и не побуждение к совершению сделок. Решения о покупке, '
    + 'продаже, удержании или иных действиях с активами Пользователь принимает самостоятельно, '
    + 'добровольно и под свою ответственность.',

  '5. Риски. Инвестиции связаны с риском полной или частичной потери средств. Прошлая доходность не '
    + 'гарантирует доходности в будущем. Стоимость активов может расти и падать. Криптовалюты и '
    + 'производные инструменты являются особо высокорискованными активами. Пользователь понимает и '
    + 'принимает, что данные в Приложении могут быть неточными, неполными, устаревшими или задержанными; '
    + 'рыночные данные могут отличаться от данных брокера; расчёты могут содержать ошибки; сторонние API '
    + 'могут работать некорректно, изменяться или быть недоступными; Приложение может содержать '
    + 'программные ошибки. Разработчик не несёт ответственности за любые убытки, прямой или косвенный '
    + 'ущерб, упущенную выгоду, возникшие в результате использования или невозможности использования '
    + 'Приложения, включая убытки от решений, принятых на основе отображаемых данных.',

  '6. Точность данных. Все расчёты выполняются автоматически на устройстве Пользователя. Разработчик не '
    + 'гарантирует точность, полноту, актуальность, достоверность или бесперебойность предоставляемых '
    + 'данных. Фактические данные об активах, сделках, налогах, выплатах и иных операциях определяются по '
    + 'официальным документам брокера, налоговых органов и иных уполномоченных источников. Данные '
    + 'Приложения не могут использоваться как доказательство, основание для налоговой отчётности, '
    + 'бухгалтерского учёта, судебных или административных процедур. Пользователь обязан самостоятельно '
    + 'проверять любые данные в официальных источниках до принятия решений.',

  '7. Источники данных и сторонние сервисы. Приложение может использовать публичные API Т-Инвестиций '
    + 'для получения данных портфеля, CoinGecko для курсов криптовалют, GitHub для проверки обновлений и '
    + 'иные открытые источники. Разработчик не контролирует и не отвечает за содержание, доступность, '
    + 'изменения, перебои, условия использования и политики сторонних сервисов. Использование сторонних '
    + 'сервисов регулируется их собственными правилами.',

  '8. Отсутствие торговли и токен. Приложение не совершает сделок, не даёт поручений брокеру, не '
    + 'управляет счётом Пользователя и не имеет права торговли. Для корректной работы требуется токен '
    + 'Т-Инвестиций только с правом чтения (read-only). Использование токена с правами торговли, вывода '
    + 'средств или иными расширенными правами запрещено. Пользователь самостоятельно несёт риск, если '
    + 'предоставил токен с избыточными правами.',

  '9. Ответственность Пользователя. Пользователь самостоятельно обеспечивает конфиденциальность своего '
    + 'токена, безопасность устройства и доступа к нему, несёт ответственность за последствия доступа '
    + 'третьих лиц к токену и за любые действия, совершённые с его устройством, соблюдает '
    + 'законодательство РФ и иные применимые нормы, самостоятельно исчисляет и уплачивает налоги. '
    + 'Пользователь не вправе использовать Приложение способом, нарушающим закон, права третьих лиц или '
    + 'работоспособность Приложения.',

  '10. Отношения с Т-Банком. Приложение не связано с Т-Банком (АО), не является его официальным '
    + 'продуктом, не одобрено, не спонсируется и не поддерживается им. «Т-Инвестиции» и связанные '
    + 'обозначения являются товарными знаками соответствующих правообладателей. Упоминание товарных '
    + 'знаков носит исключительно информационный характер.',

  '11. Предоставление «как есть». Приложение предоставляется «как есть» и «как доступно», без каких-либо '
    + 'явных или подразумеваемых гарантий, включая гарантии товарной пригодности, соответствия конкретной '
    + 'цели, точности, полноты, актуальности, бесперебойности или отсутствия ошибок. Пользователь '
    + 'использует Приложение на свой риск.',

  '12. Ограничение ответственности. В максимально допустимой законом степени Разработчик не несёт '
    + 'ответственности за любые убытки, возникшие в связи с использованием или невозможностью '
    + 'использования Приложения; ошибки, пропуски, неточности или задержки в данных; действия или '
    + 'бездействие третьих лиц, включая брокера, банки, сторонние API и сервисы; потерю данных, ущерб '
    + 'оборудованию, программному обеспечению или иным активам Пользователя; перерывы в работе, сбои, '
    + 'ошибки, вирусы или иные вредоносные элементы; упущенную выгоду, косвенные, штрафные или иные '
    + 'аналогичные убытки. Если Приложение предоставляется безвозмездно, встречное предоставление '
    + 'отсутствует, и ответственность ограничивается минимальной суммой, допустимой законом. Ничто в '
    + 'настоящем Соглашении не исключает и не ограничивает ответственность за умысел или грубую '
    + 'неосторожность, если закон запрещает такое ограничение, а также не ограничивает императивные права '
    + 'Пользователя как потребителя, установленные законодательством РФ.',

  '13. Обновления. Приложение может загружать и устанавливать обновления. Пользователь соглашается на '
    + 'получение таких обновлений. Разработчик не обязан обеспечивать поддержку устаревших версий, '
    + 'совместимость с любыми устройствами или сохранение функциональности.',

  '14. Изменения Соглашения. Разработчик вправе изменять условия Соглашения в любой момент. Актуальная '
    + 'версия доступна в Приложении. Продолжая использовать Приложение после изменений, Пользователь '
    + 'принимает новую редакцию. Если Пользователь не согласен — он обязан прекратить использование '
    + 'Приложения.',

  '15. Применимое право и споры. К Соглашению применяется право Российской Федерации. Споры разрешаются '
    + 'путём переговоров. Срок ответа на претензию — 30 календарных дней. При недостижении согласия спор '
    + 'разрешается в суде в порядке, предусмотренном законодательством РФ. Для потребителей подсудность '
    + 'определяется по правилам, установленным законодательством РФ. Для иных лиц — по месту нахождения '
    + 'Разработчика, если закон не требует иного.',

  '16. Прочие условия. Если какое-либо условие Соглашения будет признано недействительным или '
    + 'неисполнимым, остальные условия продолжают действовать. Соглашение вместе с Политикой '
    + 'конфиденциальности составляет полное соглашение сторон в отношении Приложения. Язык Соглашения — '
    + 'русский.',

  `17. Контакты. По вопросам, связанным с Соглашением: ${SUPPORT_EMAIL}.`,
];

// Короткий дисклеймер для экранов с ценами и аналитикой (требования RuStore и 39-ФЗ).
// Полные формулировки — в TERMS_TEXT выше; здесь даём то, что видно без перехода в документы.
export const DISCLAIMER_SHORT =
  'Справочные данные, не индивидуальная инвестиционная рекомендация. Инвестиции связаны с риском потери капитала, прошлая доходность не гарантирует будущей. Приложение не оказывает брокерские услуги и не связано с Т-Банком (АО).';

// ==============================================================================
// 20. src/api/goal.ts
// ==============================================================================

// Прогноз пассивного дохода. Все суммы — рубли. Доходы — НЕТТО (после НДФЛ 13%), налог учитывается один раз.
import type { IncomeSummary } from './client';

export const NDFL = 0.13; // ставка по умолчанию; в расчёте используется ставка из настроек
// Базовый горизонт: меньше 12 лет прогноз бессмысленно длинный, а год цели
// может быть и 2040 — тогда считаем ровно до него (но не больше 50 лет).
export const HORIZON_YEARS = 12;
export const MAX_HORIZON_YEARS = 50;
// Фолбэк, если ни фактических, ни плановых выплат нет: условная доходность 6% годовых до налога
export const FALLBACK_GROSS_YIELD = 0.06;

export interface PlannedIncome {
  gross: number; // ожидаемые выплаты на 12 месяцев, в рублях до налога
  count: number; // сколько выплат найдено
}

export interface GoalInput {
  value: number; // стоимость портфеля, ₽
  income: IncomeSummary | null; // факт за последние 12 месяцев
  planned: PlannedIncome | null; // план на следующие 12 месяцев (null — ещё грузится)
  target: number; // желаемый доход в год, нетто, ₽
  currentYear: number;
  goalYear: number;
  monthlyAdd: number; // пополнение в месяц, ₽
  inflationPct: number | null; // рост пополнений с инфляцией, % в год; null — пополнения постоянные
  taxRate: number; // ставка НДФЛ, %
  // Своя доходность портфеля, % годовых НЕТТО (после налога). null — по факту выплат.
  // Задаётся только на вкладке «Цель» и не влияет на другие экраны.
  yieldOverride?: number | null;
}

// plan — основа из объявленных выплат; fact — из операций за год; estimate — фолбэк 6%
export type Basis = 'plan' | 'fact' | 'estimate';

export interface YearPoint {
  year: number;
  income: number; // нетто-доход в этом году
  portfolio: number; // стоимость на начало года
}

export interface GoalPlan {
  points: YearPoint[];
  /** Сколько лет от текущего года покрывает прогноз (12…50) */
  horizon: number;
  basis: Basis;
  factNet: number | null; // факт за 12 месяцев, нетто (null — операций нет)
  plannedNet: number | null; // план на 12 месяцев, нетто (null — выплат нет)
  currentNet: number; // основа прогноза, нетто в год
  netYield: number; // доходность нетто в год (своя, если задана)
  manualYield: number | null; // своя доходность, % нетто; null — считаем по факту
  manualIncome: number | null; // доход по своей доходности в год, ₽; null — по факту
  progress: number; // currentNet / target, без округления
  reachIndex: number | null; // через сколько лет цель (0 — уже достигнута), null — в горизонте нет
  reachYear: number | null;
  yearsLeft: number;
  goalYearPast: boolean;
  shiftYears: number | null; // >0 — раньше года цели, <0 — позже
  requiredCapital: number | null; // капитал, при котором доход = цели, при текущей доходности
  requiredMonthly: number | null; // пополнение в месяц, чтобы успеть к году цели; 0 — уже хватает
}

const netOf = (gross: number, rate: number): number => gross * (1 - rate);

// Доход в году idx при данном пополнении: портфель растёт на доход и пополнения
const simulate = (value: number, yieldNet: number, monthly: number, infl: number, years: number): number[] => {
  const incomes: number[] = [];
  let portfolio = value;
  for (let i = 0; i <= years; i++) {
    incomes.push(portfolio * yieldNet);
    portfolio = portfolio + portfolio * yieldNet + monthly * 12 * Math.pow(1 + infl, i);
  }
  return incomes;
};

export const buildGoalPlan = (input: GoalInput): GoalPlan => {
  const { value, income, planned, target, currentYear, goalYear, monthlyAdd, inflationPct } = input;
  const safeValue = Number.isFinite(value) && value > 0 ? value : 0;
  const safeTarget = Number.isFinite(target) && target > 0 ? target : 0;
  // Коридор ±50 %: при меньшей базе степень уходила в отрицательные значения
  const inflRaw = inflationPct !== null && Number.isFinite(inflationPct) ? inflationPct / 100 : 0;
  const infl = Math.max(-0.5, Math.min(0.5, inflRaw));
  const add = Number.isFinite(monthlyAdd) && monthlyAdd > 0 ? monthlyAdd : 0;

  // Из выплаты вычитаем только налог с дивидендов/купонов. Налог с продажи бумаг
  // к пассивному доходу отношения не имеет и раньше занижал программу.
  const factNet =
    income && income.dividends + income.coupons > 0
      ? income.dividends - (income.dividendTax ?? 0) + income.coupons - (income.couponTax ?? 0)
      : null;
  const tax = (Number.isFinite(input.taxRate) && input.taxRate > 0 ? input.taxRate : 13) / 100;
  const plannedNet = planned && planned.count > 0 && planned.gross > 0 ? netOf(planned.gross, tax) : null;

  // Основа: факт за полный год надёжнее — объявленные выплаты могут быть ещё не все.
  // Если факта нет (например, новый счёт), берём объявленный план; если и его нет — условную доходность.
  let basis: Basis;
  let currentNet: number;
  if (factNet !== null) {
    basis = 'fact';
    currentNet = factNet;
  } else if (plannedNet !== null) {
    basis = 'plan';
    currentNet = plannedNet;
  } else {
    basis = 'estimate';
    currentNet = safeValue * netOf(FALLBACK_GROSS_YIELD, tax);
  }
  const netYield = safeValue > 0 ? currentNet / safeValue : 0;

  // Своя доходность: пользователь ввёл «ожидаю 8% нетто». Тогда прогноз идёт
  // по ней, а не по фактическим выплатам. basis помечаем отдельно, чтобы экран
  // честно сказал, откуда взята цифра.
  const manual =
    typeof input.yieldOverride === 'number' && Number.isFinite(input.yieldOverride) && input.yieldOverride > 0
      ? input.yieldOverride / 100
      : null;
  const useYield = manual ?? netYield;
  const manualIncome = manual !== null ? safeValue * manual : null;

  // Горизонт: минимум 12 лет, но если цель далёкая (например, 2045) — считаем
  // до неё, чтобы график не обрывался раньше нужной точки.
  const horizon = Math.max(HORIZON_YEARS, Math.min(Math.max(goalYear - currentYear, 0), MAX_HORIZON_YEARS));

  const incomes = simulate(safeValue, useYield, add, infl, horizon);
  const points: YearPoint[] = [];
  let portfolio = safeValue;
  for (let i = 0; i <= horizon; i++) {
    points.push({ year: currentYear + i, income: incomes[i], portfolio });
    portfolio = portfolio + incomes[i] + add * 12 * Math.pow(1 + infl, i);
  }

  const reachIdx = points.findIndex((p) => safeTarget > 0 && p.income >= safeTarget);
  const reachIndex = reachIdx === -1 ? null : reachIdx;
  const yearsLeft = goalYear - currentYear;
  const goalYearPast = yearsLeft < 0;
  const shiftYears = reachIndex === null ? null : yearsLeft - reachIndex;

  // Сколько капитала нужно при текущей доходности
  const requiredCapital = safeTarget > 0 && useYield > 0 ? safeTarget / useYield : null;

  // Минимальное пополнение в месяц, чтобы к году цели доход достиг цели (бисекция)
  let requiredMonthly: number | null = null;
  if (safeTarget > 0 && yearsLeft >= 1 && yearsLeft <= horizon && useYield > 0) {
    const enough = (m: number) => simulate(safeValue, useYield, m, infl, yearsLeft)[yearsLeft] >= safeTarget;
    if (enough(0)) {
      requiredMonthly = 0;
    } else if (enough(1e9)) {
      let lo = 0;
      let hi = 1e9;
      for (let k = 0; k < 60; k++) {
        const mid = (lo + hi) / 2;
        if (enough(mid)) hi = mid;
        else lo = mid;
      }
      requiredMonthly = Math.ceil(hi / 100) * 100;
    }
  }

  return {
    points,
    horizon,
    basis,
    factNet,
    plannedNet,
    currentNet,
    netYield: useYield,
    manualYield: manual !== null ? manual * 100 : null,
    manualIncome,
    progress: safeTarget > 0 ? currentNet / safeTarget : 0,
    reachIndex,
    reachYear: reachIndex === null ? null : currentYear + reachIndex,
    yearsLeft,
    goalYearPast,
    shiftYears,
    requiredCapital,
    requiredMonthly,
  };
};

// ============================================================================

// ==============================================================================

// ==============================================================================
// 21. src/api/updater.ts
// ==============================================================================

// Обновление через GitHub Releases.
//
// RuStore-модерация запрещает REQUEST_INSTALL_PACKAGES и установку APK изнутри
// приложения. Поэтому приложение только проверяет новую версию и открывает
// страницу релиза в браузере: скачивание и установку выполняет система/магазин.
import Constants from 'expo-constants';
import { Linking } from 'react-native';

// Публичный репозиторий с APK в Releases (обновления и юр. документы на GitHub Pages).
export const GITHUB_REPO = 'ZVertyshkaV/trueyieldi-releases';
export const APK_URL = `https://github.com/${GITHUB_REPO}/releases/latest`;

export interface LatestRelease {
  version: string;
  sizeMb: string;
  url: string;
  size: number;
}

export const currentVersion = (): string => Constants.expoConfig?.version ?? '0.0.0';

// Сравнение версий вида 1.2.10 > 1.2.9 (по числам, не по строкам)
export const isNewer = (remote: string, local: string): boolean => {
  const a = remote.replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
  const b = local.replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x > y;
  }
  return false;
};

// Возвращает данные о новой версии или null, если установлена последняя.
// Результат проверки кэшируем на 10 минут: экран настроек открывают часто,
// а у GitHub API лимит запросов.
let updateCache: { at: number; value: LatestRelease | null } | null = null;
const UPDATE_TTL_MS = 10 * 60 * 1000;

export const checkForUpdate = async (): Promise<LatestRelease | null> => {
  // Репозиторий не настроен — проверка недоступна, но это не ошибка для пользователя
  if (GITHUB_REPO.startsWith('YOUR_GITHUB_USER')) return null;
  if (updateCache && Date.now() - updateCache.at < UPDATE_TTL_MS) return updateCache.value;

  const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) throw new Error(`GitHub вернул ошибку ${res.status}`);
  const json = (await res.json()) as {
    tag_name?: string;
    assets?: Array<{ name: string; browser_download_url: string; size: number }>;
  };
  const version = (json.tag_name ?? '').replace(/^v/i, '');
  const apk = (json.assets ?? []).find((a) => a.name.toLowerCase().endsWith('.apk'));
  if (!version || !apk) throw new Error('В последнем релизе нет APK');
  const value: LatestRelease | null = isNewer(version, currentVersion())
    ? {
        version,
        size: apk.size,
        sizeMb: (apk.size / 1024 / 1024).toFixed(1),
        url: apk.browser_download_url,
      }
    : null;
  updateCache = { at: Date.now(), value };
  return value;
};

/**
 * Открывает страницу обновления в браузере.
 *
 * Так работают и RuStore, и Google Play: приложение не просит право установки
 * пакетов и не запускает системный установщик само. Для RuStore правильный путь —
 * опубликовать новую версию в магазине; для прямых сборок — скачать APK в браузере.
 */
export const openUpdatePage = async (release?: LatestRelease | null): Promise<void> => {
  const url = release?.url ?? APK_URL;
  const supported = await Linking.canOpenURL(url);
  if (!supported) throw new Error('Не удалось открыть браузер');
  await Linking.openURL(url);
};

// ==============================================================================
// 22. src/screens/GoalScreen.tsx
// ==============================================================================

// "Goal" screen: how much passive income (net, RUB per year) the portfolio brings and when
// it reaches the wanted amount. Large controls, clear blocks and honest captions.
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Line, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { IncomeSummary } from '../api/client';
import { buildGoalPlan, type GoalPlan, type PlannedIncome } from '../api/goal';
import type { Portfolio, Prefs } from '../types';
import { C } from '../theme';
import { s } from '../styles';
import { fmt, money, moneyShort, plural } from '../utils/format';
import { DISCLAIMER_SHORT } from '../legal';

const pad2 = (n: number): string => String(n).padStart(2, '0');

// ISO YYYY-MM-DD -> ДД.ММ.ГГГГ. Дата хранится без времени, поэтому парсим в полдень,
// чтобы часовой пояс не сдвинул день на ±1.
export const isoToDmy = (iso: string): string => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const d = new Date(`${iso}T12:00:00`);
  if (!Number.isFinite(d.getTime())) return '';
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`;
};

// ДД.ММ.ГГГГ -> ISO. Возвращает null для несуществующей даты (31.02 и т.п.).
export const dmyToIso = (text: string): string | null => {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(text.trim());
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return `${year}-${pad2(month)}-${pad2(day)}`;
};

// Маска ввода: оставляем только цифры и сами ставим точки.
export const maskDmy = (raw: string): string => {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  const parts = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean);
  return parts.join('.');
};

const dateFromToday = (yearsAhead: number): string => {
  const d = new Date();
  d.setFullYear(d.getFullYear() + yearsAhead);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};

type Props = {
  data: Portfolio;
  income: IncomeSummary | null;
  incomeLoading?: boolean;
  planned: PlannedIncome | null; // null — выплаты ещё грузятся
  prefs: Prefs;
  onPrefs: (patch: Partial<Prefs>) => void;
  demo: boolean;
};

const INFLATION_OPTIONS: Array<{ v: number | null; label: string }> = [
  { v: null, label: 'Выкл' },
  { v: 4, label: '4%' },
  { v: 6, label: '6%' },
  { v: 8, label: '8%' },
];

const years = (n: number) => `${n} ${plural(n, ['год', 'года', 'лет'])}`;
// Years ahead offered as preset chips
const YEAR_STEPS = [1, 2, 3, 5, 7, 10, 15, 20];

// ---------- Progress ring ----------
const ProgressRing: React.FC<{ progress: number; size: number }> = ({ progress, size }) => {
  const stroke = 12;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const percent = Math.floor(clamped * 100);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.line} strokeWidth={stroke} fill="none" />
        {clamped > 0 && (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={clamped >= 1 ? C.green : C.accent}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${circ * clamped} ${circ}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </Svg>
      <View style={{ position: 'absolute', alignItems: 'center' }}>
        <Text style={{ color: C.text, fontSize: 26, fontWeight: '600' }}>{percent}%</Text>
        <Text style={{ color: C.dim, fontSize: 12 }}>от цели</Text>
      </View>
    </View>
  );
};

// ---------- Forecast chart ----------
// Красивые деления оси Y: 2,5k, 5k, 7,5k, 10k, 12,5k … от меньшего к большему
export const niceTicks = (max: number, count = 5): number[] => {
  if (!(max > 0)) return [1000];
  const raw = max / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((x) => x >= raw) ?? 10 * mag;
  const top = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let v = step; v <= top + step * 1e-9; v += step) out.push(Number(v.toFixed(6)));
  return out;
};

// Подпись деления: 10k, 12.25k, 500 (точку оставляем, только если она есть)
export const fmtAxis = (v: number): string => {
  // Разряды через неразрывный пробел: «1 200 000» читается, «1200000» — нет.
  const grp = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
  if (v >= 1_000_000) {
    const m = v / 1_000_000;
    const t = m >= 10 ? m.toFixed(0) : m.toFixed(1).replace(/\.0$/, '');
    return `${t}\u00A0млн`;
  }
  if (v >= 1000) {
    const k = v / 1000;
    const t = k >= 100 ? k.toFixed(0) : k.toFixed(1).replace(/\.0$/, '');
    return `${t}\u00A0тыс`;
  }
  return grp(v);
};

const ForecastChart: React.FC<{ plan: GoalPlan; target: number; width: number; height: number; cur: string }> = ({
  plan,
  target,
  width,
  height,
  cur,
}) => {
  const pts = plan.points;
  // Выбранный год: тап по графику показывает сумму за этот год
  const [sel, setSel] = useState<number | null>(null);
  if (width <= 0 || height <= 0 || pts.length < 2) return null;

  // Left padding leaves room for the money labels on the Y axis
  const pad = { l: 74, r: 12, t: 14, b: 26 };
  const w = Math.max(width - pad.l - pad.r, 1);
  const h = Math.max(height - pad.t - pad.b, 1);
  const hasTarget = target > 0;
  const yTicks = niceTicks(Math.max(hasTarget ? target * 1.15 : 0, ...pts.map((p) => p.income), 1));
  const maxY = yTicks[yTicks.length - 1];

  const xOf = (i: number) => pad.l + (i / (pts.length - 1)) * w;
  const yOf = (v: number) => pad.t + h - (v / maxY) * h;
  const path = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)} ${yOf(p.income).toFixed(1)}`)
    .join(' ');

  const step = Math.max(1, Math.round((pts.length - 1) / 4));
  const labelIdx: number[] = [];
  for (let i = 0; i < pts.length - 1; i += step) labelIdx.push(i);
  // Последний год подписываем, если он не налезает на предыдущую подпись
  if (labelIdx.length === 0 || pts.length - 1 - labelIdx[labelIdx.length - 1] >= step * 0.6) {
    labelIdx.push(pts.length - 1);
  }

  // Money labels of the Y axis: top, middle, bottom and the target line
  const yLabels = yTicks.map((v) => ({ v, y: yOf(v) + 4 }));

  // Градиент под линией
  const gid = 'forecastFill';

  // Ближайший год к точке касания
  const pick = (x: number) => {
    const i = Math.round(((x - pad.l) / w) * (pts.length - 1));
    setSel(Math.max(0, Math.min(pts.length - 1, i)));
  };

  const selPoint = sel !== null ? pts[sel] : null;

  return (
    <View>
      <Svg width={width} height={height} onPress={(e) => pick(e.nativeEvent.locationX)}>
      <Defs>
        <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={C.accent} stopOpacity={0.25} />
          <Stop offset="1" stopColor={C.accent} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      {yLabels.map((l) => (
        <SvgText key={l.y} x={pad.l - 8} y={l.y} fill={C.dim} fontSize={11} textAnchor="end">
          {fmtAxis(l.v)}
        </SvgText>
      ))}
      {yTicks.map((v) => (
        <Line key={v} x1={pad.l} x2={width - pad.r} y1={yOf(v)} y2={yOf(v)} stroke={C.line} strokeWidth={1} />
      ))}
      {hasTarget && (
        <>
          <Line
            x1={pad.l}
            x2={width - pad.r}
            y1={yOf(target)}
            y2={yOf(target)}
            stroke={C.green}
            strokeDasharray="4 4"
            strokeWidth={1.5}
          />
          <SvgText x={width - pad.r} y={yOf(target) - 6} fill={C.green} fontSize={11} textAnchor="end">
            цель
          </SvgText>
        </>
      )}
      <Path d={`${path} L${width - pad.r} ${pad.t + h} L${pad.l} ${pad.t + h} Z`} fill={`url(#${gid})`} />
      <Path d={path} stroke={C.accent} strokeWidth={2.5} fill="none" strokeLinejoin="round" />
      {/* Подпись у последней точки: сколько пассивного дохода будет в целевом году */}
      {(() => {
        const last = pts[pts.length - 1];
        const lx = xOf(pts.length - 1);
        const ly = yOf(last.income);
        const label = `${fmtAxis(last.income)}/год`;
        const textW = label.length * 6.2;
        // Если выбран какой-то год, подпись конца не показываем — она бы налезала на плашку
        if (sel !== null) {
          return <Circle cx={lx} cy={ly} r={3.5} fill={C.accent} />;
        }
        return (
          <>
            <SvgText
              x={Math.min(lx, width - pad.r - textW)}
              y={Math.max(ly - 9, pad.t + 9)}
              fill={C.accent}
              fontSize={11}
              fontWeight="600"
              textAnchor="end"
            >
              {label}
            </SvgText>
            <Circle cx={lx} cy={ly} r={3.5} fill={C.accent} />
          </>
        );
      })()}
      {plan.reachIndex !== null && (
        <Circle cx={xOf(plan.reachIndex)} cy={yOf(pts[plan.reachIndex].income)} r={4.5} fill={C.green} />
      )}
      {labelIdx.map((i) => (
        <SvgText
          key={i}
          x={xOf(i)}
          y={height - 6}
          fill={sel === i ? C.accent : C.dim}
          fontSize={11}
          fontWeight={sel === i ? '600' : '400'}
          textAnchor={i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle'}
        >
          {String(pts[i].year)}
        </SvgText>
      ))}

      {/* Выбранный год: вертикальная линия, точка и плашка с суммой */}
      {sel !== null && selPoint && (() => {
        const px = xOf(sel);
        const py = yOf(selPoint.income);
        const lines = [
          `${selPoint.year} год`,
          `${money(selPoint.income, 0, cur)}/год`,
          `${money(selPoint.income / 12, 0, cur)}/мес`,
        ];
        const boxW = Math.max(...lines.map((t) => t.length)) * 6.4 + 18;
        const boxH = 58;
        const bx = Math.min(Math.max(px - boxW / 2, pad.l), width - pad.r - boxW);
        const by = py - boxH - 12 < pad.t ? py + 12 : py - boxH - 12;
        return (
          <>
            <Line x1={px} x2={px} y1={pad.t} y2={pad.t + h} stroke={C.accent} strokeWidth={1} strokeDasharray="3 3" />
            <Circle cx={px} cy={py} r={5} fill={C.accent} stroke={C.bg} strokeWidth={2} />
            <Rect x={bx} y={by} width={boxW} height={boxH} rx={9} fill={C.card2} stroke={C.line} strokeWidth={1} />
            {lines.map((t, k) => (
              <SvgText
                key={t}
                x={bx + 9}
                y={by + 18 + k * 16}
                fill={k === 0 ? C.dim : C.text}
                fontSize={k === 0 ? 10 : 12}
                fontWeight={k === 0 ? '400' : '600'}
              >
                {t}
              </SvgText>
            ))}
          </>
        );
      })()}
    </Svg>
      <Text style={s.axisText}>
        {sel === null
          ? 'Нажми на график — покажу доход в этом году.'
          : `Нажми в другом месте, чтобы посмотреть другой год.`}
      </Text>
    </View>
  );
};

const Row: React.FC<{ k: string; v: string; color?: string }> = ({ k, v, color }) => (
  <View style={s.infoRow}>
    <Text style={s.infoKey}>{k}</Text>
    <Text style={[s.infoVal, color ? { color } : null]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
      {v}
    </Text>
  </View>
);

export const GoalScreen: React.FC<Props> = ({ data, income, incomeLoading = false, planned, prefs, onPrefs, demo }) => {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const currentYear = new Date().getFullYear();

  const [targetDraft, setTargetDraft] = useState(String(prefs.goalIncome));
  const [addDraft, setAddDraft] = useState(prefs.goalMonthlyAdd ? String(prefs.goalMonthlyAdd) : '');
  // Своя доходность портфеля, % нетто. Пусто — считаем по фактическим выплатам
  const [yieldDraft, setYieldDraft] = useState(prefs.goalYield !== null ? String(prefs.goalYield) : '');

  const [yearDraft, setYearDraft] = useState('');
  const [customYear, setCustomYear] = useState(false);

  const [dateDraft, setDateDraft] = useState(prefs.goalDate ? isoToDmy(prefs.goalDate) : '');
  const [dateError, setDateError] = useState<string | null>(null);

  useEffect(() => setTargetDraft(String(prefs.goalIncome)), [prefs.goalIncome]);
  useEffect(() => setAddDraft(prefs.goalMonthlyAdd ? String(prefs.goalMonthlyAdd) : ''), [prefs.goalMonthlyAdd]);
  useEffect(() => setYieldDraft(prefs.goalYield !== null ? String(prefs.goalYield) : ''), [prefs.goalYield]);
  useEffect(() => {
    setDateDraft(prefs.goalDate ? isoToDmy(prefs.goalDate) : '');
    setDateError(null);
  }, [prefs.goalDate]);

  // Preset years in advance from today; the saved year is always among the chips
  const yearOptions = useMemo(() => {
    const base = YEAR_STEPS.map((n) => currentYear + n);
    if (!base.includes(prefs.goalYear)) base.push(prefs.goalYear);
    return base.sort((a, b) => a - b);
  }, [currentYear, prefs.goalYear]);
  const isPresetYear = YEAR_STEPS.includes(prefs.goalYear - currentYear);

  // "Custom" keeps its own input: a typed year equal to a preset must not hide the field
  useEffect(() => {
    if (isPresetYear) setCustomYear(false);
  }, [isPresetYear]);

  const commitYear = () => {
    const y = Number(yearDraft.replace(/\D/g, ''));
    // Выбор года — это режим «только год»: пользовательская дата больше не актуальна.
    if (y >= currentYear && y <= currentYear + 50) onPrefs({ goalYear: y, goalDate: null });
    setYearDraft('');
  };

  // Своя дата: сохраняем ISO-строку и синхронизируем год, чтобы прогноз
  // и «пополнение к …» считались по той же точке на шкале.
  const commitDate = () => {
    const iso = dmyToIso(dateDraft);
    if (!iso) {
      setDateError('Введите дату в формате ДД.ММ.ГГГГ');
      return;
    }
    const year = Number(iso.slice(0, 4));
    if (year < currentYear || year > currentYear + 50) {
      setDateError(`Год должен быть от ${currentYear} до ${currentYear + 50}`);
      return;
    }
    setDateError(null);
    onPrefs({ goalDate: iso, goalYear: year });
  };

  const applyPresetDate = (yearsAhead: number) => {
    const iso = dateFromToday(yearsAhead);
    setDateError(null);
    onPrefs({ goalDate: iso, goalYear: Number(iso.slice(0, 4)) });
  };

  const clearDate = () => {
    setDateError(null);
    onPrefs({ goalDate: null });
  };

  const goalDateText = prefs.goalDate ? isoToDmy(prefs.goalDate) : '';
  const goalTargetText = goalDateText ? `к ${goalDateText}` : `к ${prefs.goalYear}`;

  const loading = incomeLoading || planned === null;
  const plan = useMemo(
    () =>
      buildGoalPlan({
        value: data.totalValue,
        income: loading ? null : income,
        planned: loading ? null : planned,
        target: prefs.goalIncome,
        currentYear,
        goalYear: prefs.goalYear,
        monthlyAdd: prefs.goalMonthlyAdd,
        inflationPct: prefs.goalInflation,
        taxRate: prefs.taxRate,
        yieldOverride: prefs.goalYield,
      }),
    [data.totalValue, income, planned, loading, prefs.goalIncome, currentYear, prefs.goalYear, prefs.goalMonthlyAdd, prefs.goalInflation, prefs.taxRate, prefs.goalYield],
  );

  const cur = data.currency || 'RUB';
  const chartWidth = Math.max(width - 64, 0);
  const tenYear = plan.points[Math.min(10, plan.horizon)];
  const skipped = income?.skippedFx ?? 0;

  const basisText =
    plan.manualYield !== null
      ? `Основа: ваша доходность ${fmt(plan.manualYield, 1)}% нетто — ${money(plan.manualIncome ?? 0, 0, cur)} в год. Фактические выплаты не учитываются`
      : plan.basis === 'fact'
        ? `Основа: фактические выплаты за 12 месяцев (${money(plan.factNet ?? 0, 0, cur)} нетто)`
        : plan.basis === 'plan'
          ? `Основа: объявленные выплаты на 12 месяцев (${money(plan.plannedNet ?? 0, 0, cur)} нетто). Факта за год нет`
          : 'Основа: выплат не найдено, оценка по условной доходности 6% годовых до налога';

  let banner: { text: string; color: string };
  if (demo) {
    banner = { text: 'Демо-режим: прогноз на вымышленных данных', color: C.dim };
  } else if (loading) {
    banner = { text: 'Загружаем доходы и план выплат…', color: C.dim };
  } else if (prefs.goalIncome <= 0) {
    banner = { text: 'Укажите желаемый доход в год', color: C.dim };
  } else if (plan.reachIndex === null) {
    banner = { text: `В горизонте ${years(plan.horizon)} цель не достигается`, color: C.red };
  } else if (plan.reachIndex === 0) {
    banner = { text: 'Цель уже достигнута', color: C.green };
  } else if (plan.goalYearPast) {
    banner = { text: `Год цели прошёл, цель достижима через ${years(plan.reachIndex)}`, color: C.dim };
  } else if ((plan.shiftYears ?? 0) >= 0) {
    banner = {
      text: `Цель к ${plan.reachYear} — на ${years(plan.shiftYears ?? 0)} раньше ${prefs.goalYear}`,
      color: C.green,
    };
  } else {
    banner = {
      text: `Цель к ${plan.reachYear} — на ${years(-(plan.shiftYears ?? 0))} позже ${prefs.goalYear}`,
      color: C.red,
    };
  }

  const commitParams = () => {
    const patch: Partial<Prefs> = {};
    const t = Number(targetDraft.replace(/\s/g, '').replace(',', '.'));
    if (Number.isFinite(t) && t > 0) patch.goalIncome = Math.round(t);
    else setTargetDraft(String(prefs.goalIncome));
    const a = Number(addDraft.replace(/\s/g, '').replace(',', '.') || 0);
    patch.goalMonthlyAdd = Number.isFinite(a) && a >= 0 ? Math.round(a) : 0;
    // Своя доходность: пустое поле — вернуться к расчёту по факту
    const yRaw = yieldDraft.replace(/\s/g, '').replace(',', '.');
    if (yRaw === '') {
      patch.goalYield = null;
    } else {
      const y = Number(yRaw);
      if (Number.isFinite(y) && y > 0 && y <= 100) patch.goalYield = y;
      else setYieldDraft(prefs.goalYield !== null ? String(prefs.goalYield) : '');
    }
    if (Object.keys(patch).length > 0) onPrefs(patch);
  };

  return (
    <ScrollView contentContainerStyle={[s.page, { paddingBottom: 28 + insets.bottom }]}>
      {demo && (
        <View style={s.demoBanner}>
          <Text style={s.demoText}>Демо-режим · данные вымышленные</Text>
        </View>
      )}

      {/* Main block: goal and progress */}
      {/* Карточка цели — плотная тёмная плашка, без матовой дымки:
          на ней много мелкого серого текста, размытие его съедало. */}
      <View style={[s.card, { paddingVertical: 24, alignItems: 'center' }]}>
        <ProgressRing progress={plan.progress} size={168} />
        <Text style={[s.statLabel, { marginTop: 16 }]}>Пассивный доход сейчас, нетто</Text>
        <Text style={[s.bigValue, { fontSize: 28 }]} numberOfLines={1} adjustsFontSizeToFit>
          {money(plan.currentNet, 0, cur)}
        </Text>
        <Text style={[s.label, { marginTop: 4 }]}>Цель: {money(prefs.goalIncome, 0, cur)} в год</Text>

        {goalDateText ? (
          <View style={s.goalDateBadge}>
            <Text style={[s.goalDateBadgeIcon, { color: C.accent }]} accessibilityElementsHidden>
              ▣
            </Text>
            <View style={{ flex: 1 }}>
              <Text style={s.goalDateBadgeLabel}>Ваша дата цели</Text>
              <Text style={s.goalDateBadgeValue}>{goalDateText}</Text>
            </View>
            <Text style={s.goalDateBadgePhrase}>{'добавлено\nвами'}</Text>
          </View>
        ) : (
          <View style={s.goalDateEmpty}>
            <Text style={[s.goalDateEmptyText, { color: C.accent }]}>＋</Text>
            <Text style={s.goalDateEmptyText}>Свою дату цели можно указать в параметрах</Text>
          </View>
        )}

        <Text style={[s.updateFootnote, { color: banner.color }]}>{banner.text}</Text>
        {!loading && !demo && <Text style={s.updateFootnote}>{basisText}</Text>}
        {skipped > 0 && (
          <Text style={[s.hint, { color: C.red, textAlign: 'center' }]}>
            Не учтено выплат в валюте без курса: {skipped}. Доход может быть занижен.
          </Text>
        )}
      </View>

      {/* Parameters */}
      <Text style={s.sectionTitle}>Параметры цели</Text>
      <View style={s.card}>
        <Text style={s.inputLabel}>Желаемый доход, ₽ в год (после налога)</Text>
        <TextInput
          style={s.input}
          keyboardType="number-pad"
          value={targetDraft}
          onChangeText={setTargetDraft}
          onSubmitEditing={commitParams}
          placeholder="например, 150000"
          placeholderTextColor={C.dim}
        />

        <Text style={s.inputLabel}>Пополнение, ₽ в месяц</Text>
        <TextInput
          style={s.input}
          keyboardType="number-pad"
          value={addDraft}
          onChangeText={setAddDraft}
          onSubmitEditing={commitParams}
          placeholder="0"
          placeholderTextColor={C.dim}
        />

        {/* Доходность портфеля: только для этой вкладки, другие экраны не меняет */}
        <Text style={s.inputLabel}>Доходность портфеля, % в год (после налога)</Text>
        <TextInput
          style={s.input}
          keyboardType="decimal-pad"
          value={yieldDraft}
          onChangeText={setYieldDraft}
          onSubmitEditing={commitParams}
          placeholder={
            plan.manualYield === null && !loading
              ? `по факту ${fmt(plan.netYield * 100, 1)}%`
              : 'например, 8.5'
          }
          placeholderTextColor={C.dim}
        />
        <Text style={s.hint}>
          Пустое поле — прогноз по фактическим выплатам за 12 месяцев. Своя доходность
          меняет только эту вкладку.
        </Text>

        <Pressable style={[s.btn, s.btnPrimary]} onPress={commitParams} accessibilityRole="button">
          <Text style={s.btnPrimaryText}>Применить параметры</Text>
        </Pressable>

        <Text style={[s.inputLabel, { marginTop: 14 }]}>Год достижения</Text>
        <View style={s.periodRowWrap}>
          {yearOptions.map((y) => (
            <Pressable
              key={y}
              onPress={() => onPrefs({ goalYear: y, goalDate: null })}
              style={[s.periodThird, prefs.goalYear === y && !prefs.goalDate && s.periodBtnActive]}
              accessibilityRole="button"
            >
              <Text style={[s.periodText, prefs.goalYear === y && !prefs.goalDate && s.periodTextActive]} numberOfLines={1} adjustsFontSizeToFit>
                {y}
                <Text style={{ color: C.dim, fontSize: 11 }}> · {years(y - currentYear)}</Text>
              </Text>
            </Pressable>
          ))}
          <Pressable
            onPress={() => setCustomYear((v) => !v)}
            style={[s.periodThird, customYear && s.periodBtnActive]}
            accessibilityRole="button"
          >
            <Text style={[s.periodText, customYear && s.periodTextActive]}>Своя</Text>
          </Pressable>
        </View>
        {customYear && (
          <View style={{ marginTop: 10 }}>
            <Text style={s.inputLabel}>Свой год ({currentYear}–{currentYear + 50})</Text>
            <TextInput
              style={s.input}
              keyboardType="number-pad"
              value={yearDraft}
              onChangeText={setYearDraft}
              onSubmitEditing={commitYear}
              placeholder={String(currentYear + 4)}
              placeholderTextColor={C.dim}
            />
          </View>
        )}

        <Text style={[s.inputLabel, { marginTop: 14 }]}>Своя дата цели (необязательно)</Text>
        <TextInput
          style={s.input}
          keyboardType="number-pad"
          value={dateDraft}
          onChangeText={(t) => {
            setDateDraft(maskDmy(t));
            if (dateError) setDateError(null);
          }}
          onSubmitEditing={commitDate}
          placeholder="12.05.2026"
          placeholderTextColor={C.dim}
          maxLength={10}
          accessibilityLabel="Своя дата цели в формате день, месяц, год"
        />
        <View style={s.goalDatePresetRow}>
          <Pressable onPress={() => applyPresetDate(1)} style={s.periodBtn} accessibilityRole="button">
            <Text style={s.periodText}>Через год</Text>
          </Pressable>
          <Pressable onPress={() => applyPresetDate(3)} style={s.periodBtn} accessibilityRole="button">
            <Text style={s.periodText}>Через 3 года</Text>
          </Pressable>
          <Pressable onPress={() => applyPresetDate(5)} style={s.periodBtn} accessibilityRole="button">
            <Text style={s.periodText}>Через 5 лет</Text>
          </Pressable>
          {prefs.goalDate && (
            <Pressable onPress={clearDate} style={s.periodBtn} accessibilityRole="button">
              <Text style={[s.periodText, { color: C.red }]}>Убрать</Text>
            </Pressable>
          )}
        </View>
        {dateError && <Text style={[s.errorText, { marginTop: 6 }]}>{dateError}</Text>}
        <Pressable
          style={[s.btn, s.btnPrimary, { marginTop: 10 }]}
          onPress={commitDate}
          accessibilityRole="button"
        >
          <Text style={s.btnPrimaryText}>Сохранить дату</Text>
        </Pressable>
        <Text style={s.hint}>
          Дата видна отдельным бейджем вверху. Год из неё подставляется в прогноз, а сам
          день сохраняется и показывается в бейдже и параметрах.
        </Text>

        <Text style={[s.inputLabel, { marginTop: 14 }]}>Рост пополнений с инфляцией</Text>
        <View style={s.periodRowEq}>
          {INFLATION_OPTIONS.map((o) => (
            <Pressable
              key={o.label}
              onPress={() => onPrefs({ goalInflation: o.v })}
              style={[s.periodEq, prefs.goalInflation === o.v && s.periodBtnActive]}
              accessibilityRole="button"
            >
              <Text style={[s.periodText, prefs.goalInflation === o.v && s.periodTextActive]}>{o.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/* What we have and what is needed */}
      <Text style={s.sectionTitle}>Доход</Text>
      <View style={s.card}>
        <Row k="По плану на 12 месяцев, нетто" v={loading ? '…' : plan.plannedNet !== null ? money(plan.plannedNet, 0, cur) : 'нет выплат в плане'} />
        <Row k="Факт за 12 месяцев, нетто" v={loading ? '…' : plan.factNet !== null ? money(plan.factNet, 0, cur) : 'операций нет'} />
        <Row k="Доходность нетто" v={`${fmt(plan.netYield * 100, 2)}%`} />
        <Row k="Стоимость портфеля" v={money(data.totalValue, 0, cur)} />
      </View>

      <Text style={s.sectionTitle}>Что нужно</Text>
      <View style={s.card}>
        <Row
          k={`Капитал для цели при текущей доходности`}
          v={plan.requiredCapital !== null ? money(plan.requiredCapital, 0, cur) : '—'}
        />
        <Row
          k={`Пополнение в месяц, чтобы успеть ${goalTargetText}`}
          v={
            plan.requiredMonthly === null
              ? plan.goalYearPast
                ? 'год цели прошёл'
                : '—'
              : plan.requiredMonthly === 0
                ? 'не нужно'
                : money(plan.requiredMonthly, 0, cur)
          }
        />
        <Row k="Портфель через 10 лет" v={tenYear ? moneyShort(tenYear.portfolio, cur) : '—'} />
        <Row k="Доход через 10 лет, в год" v={tenYear ? money(tenYear.income, 0, cur) : '—'} />
      </View>

      {/* Forecast */}
      <Text style={s.sectionTitle}>Прогноз дохода по годам</Text>
      <View style={s.card}>
        <ForecastChart plan={plan} target={prefs.goalIncome} width={chartWidth} height={190} cur={cur} />
        <Text style={s.axisText}>
          Доход реинвестируется, цены активов не растут — осторожная оценка. Пополнения растут с инфляцией, если она задана.
        </Text>
      </View>
      <Text style={s.footer}>{DISCLAIMER_SHORT}</Text>
      <Text style={s.footer}>
        Налог 13% учтён один раз — в доходе. Плановые выплаты могут измениться. Расчёт ориентировочный и не является инвестиционной рекомендацией.
      </Text>
    </ScrollView>
  );
};
