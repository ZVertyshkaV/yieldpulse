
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
