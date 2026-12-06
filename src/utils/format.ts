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
  const neg = rounded < 0 || Object.is(rounded, -0);
  const fixed = Math.abs(rounded).toFixed(digits);
  const [int, frac] = fixed.split('.');
  const withSpaces = int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const body = digits > 0 ? `${withSpaces},${frac}` : withSpaces;
  // Минус — настоящий математический символ, а не дефис
  return (neg ? '\u2212' : '') + body;
};

const CURRENCY_SIGNS: Record<string, string> = {
  RUB: '\u20BD',
  USD: '$',
  EUR: '\u20AC',
  GBP: '\u00A3',
  CNY: '\u00A5',
  HKD: 'HK$',
  KZT: '\u20B8',
};

export const currencySign = (code?: string): string =>
  CURRENCY_SIGNS[(code || 'RUB').toUpperCase()] ?? (code || '');

export const money = (n: number, digits = 2, currency = 'RUB'): string =>
  `${fmt(n, digits)} ${currencySign(currency)}`.trim();

export const signedPct = (n: number): string => {
  const v = Number.isFinite(n) ? n : 0;
  return `${v > 0 ? '+' : ''}${fmt(v, 2)}%`;
};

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

// Склонение слова по числу: plural(5, ['позиция', 'позиции', 'позиций'])
export const plural = (n: number, forms: [string, string, string]): string => {
  const abs = Math.abs(Math.trunc(n)) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return forms[2];
  if (last > 1 && last < 5) return forms[1];
  if (last === 1) return forms[0];
  return forms[2];
};

// ============================================================================
