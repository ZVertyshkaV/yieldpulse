// ============================================================================
// True Yieldi — ВЕСЬ КОД ПРИЛОЖЕНИЯ В ОДНОМ ФАЙЛЕ
// ============================================================================
//
// Приложение для просмотра портфеля Т-Инвестиций (T-Invest API).
// Стек: React Native 0.88.1 + Expo SDK 58.1.1 + TypeScript 6.
//
// ВАЖНО: секции разделены заголовками '// ====' и соответствуют
// отдельным файлам проекта. При правке в одном файле сохраняйте
// разбивку: каждая секция — это файл по указанному пути.
//
// ОГЛАВЛЕНИЕ:
//   1. src/types.ts                  — типы данных
//   2. src/theme.ts                  — цвета
//   3. src/utils/format.ts           — форматирование денег и дат
//   4. src/utils/instruments.ts      — типы инструментов
//   5. src/api/mock.ts               — демо-данные
//   6. src/api/storage.ts            — хранилище токена
//   7. src/api/client.ts             — ВЕСЬ СЕТЕВОЙ СЛОЙ T-INVEST
//   8. src/styles.ts                 — стили
//   9. src/components/ui.tsx         — Pill, Sparkline, Donut
//  10. src/screens/PortfolioScreen.tsx
//  11. src/screens/AnalyticsScreen.tsx
//  12. src/screens/SettingsScreen.tsx
//  13. App.tsx                       — корень приложения
//  14. index.ts                      — точка входа
//  15. src/api/crypto.ts             — CoinGecko: BTC/ETH, кэш 60 с
//  16. src/components/Crypto.tsx     — блок криптовалют
//  17. src/screens/PositionDetail.tsx — детали позиции

// ============================================================================
// 1. src/types.ts
// ============================================================================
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

export type Tab = 'portfolio' | 'analytics' | 'settings';

export type ChartPeriod = 7 | 30 | 90;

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
export type AccentKey = 'gold' | 'green' | 'blue' | 'purple' | 'red' | 'orange' | 'teal' | 'pink';
export type TextSize = 'small' | 'normal' | 'large';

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
  textSize: TextSize;
  tabOrder: Tab[];
}

// ============================================================================
// 2. src/theme.ts
// ============================================================================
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

// glass — полупрозрачные карточки с светлой обводкой (имитация «жидкого стекла»)
export const buildPalette = (dark: boolean, accent: string, glass = false): Palette => ({
  bg: glass ? '#070A12' : dark ? '#0B0E11' : '#F4F5F7',
  card: glass ? 'rgba(255,255,255,0.08)' : dark ? '#161A1E' : '#FFFFFF',
  card2: glass ? 'rgba(255,255,255,0.14)' : dark ? '#1E2329' : '#EEF0F3',
  line: glass ? 'rgba(255,255,255,0.25)' : dark ? '#262B33' : '#DDE1E6',
  text: dark ? '#EAECEF' : '#1A1D21',
  dim: dark ? '#848E9C' : '#6B7280',
  green: dark ? '#0ECB81' : '#0B9A63',
  red: dark ? '#F6465D' : '#E0364B',
  accent,
  accentSoft: hexToRgba(accent, 0.12),
  grey: dark ? '#4B5563' : '#9CA3AF',
});

export const C: Palette = buildPalette(true, ACCENTS.gold);

export const PALETTE = ['#FCD535', '#0ECB81', '#3B82F6', '#A855F7', '#F97316', '#14B8A6', '#EC4899', '#F6465D'];

// ============================================================================
// 3. src/utils/format.ts
// ============================================================================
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
// 4. src/utils/instruments.ts
// ============================================================================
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
  return INSTRUMENT_LABELS[type] ?? INSTRUMENT_LABELS[type.toUpperCase()] ?? 'Инструмент';
};

// Признак денежной позиции, которой нет в справочниках валют.
// Пример из реального портфеля: figi=RUB000UTSTOM, ticker=RUB000UTSTOM — остаток рублей.
export const isCashPosition = (figi?: string, ticker?: string, name?: string): boolean => {
  const f = (figi || '').toUpperCase();
  const t = (ticker || '').toUpperCase();
  const n = (name || '').toLowerCase();
  if (f === 'RUB000UTSTOM' || t === 'RUB000UTSTOM') return true;
  return n.includes('рубль') || n.includes('руб.');
};

// К какой секции диаграммы отнести инструмент
export const isCash = (type?: string): boolean => {
  const t = (type || '').toUpperCase().replace('INSTRUMENT_TYPE_', '');
  return t === 'CURRENCY' || t === 'BOND';
};

// ============================================================================
// 5. src/api/mock.ts
// ============================================================================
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
// 6. src/api/storage.ts
// ============================================================================
// Хранилище: токен — в защищённом хранилище, настройки — в AsyncStorage.
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { AccentKey, ChartPeriod, Prefs, Tab, TextSize, ThemeMode } from '../types';
import { ACCENTS } from '../theme';

const TOKEN_KEY = 'tinkoff_readonly_token';
const PREFS_KEY = 'prefs-v1';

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
  textSize: 'normal',
  tabOrder: ['portfolio', 'analytics', 'settings'],
};

const VALID_PERIODS: ChartPeriod[] = [7, 30, 90];
const VALID_TABS: Tab[] = ['portfolio', 'analytics', 'settings'];
const VALID_THEMES: ThemeMode[] = ['dark', 'light', 'system', 'glass'];
const VALID_TEXT: TextSize[] = ['small', 'normal', 'large'];

export const loadPrefs = async (): Promise<Prefs> => {
  const fallback = (): Prefs => ({ ...DEFAULT_PREFS, tabOrder: [...DEFAULT_PREFS.tabOrder] });
  try {
    const raw = await AsyncStorage.getItem(PREFS_KEY);
    if (!raw) return fallback();
    const parsed = JSON.parse(raw) as Partial<Prefs>;
    const p: Prefs = { ...DEFAULT_PREFS, ...parsed };

    if (!VALID_PERIODS.includes(p.defaultPeriod)) p.defaultPeriod = DEFAULT_PREFS.defaultPeriod;
    p.hideBelow = Number.isFinite(p.hideBelow) && p.hideBelow >= 0 ? Math.floor(p.hideBelow) : 0;
    p.showBlocked = Boolean(p.showBlocked);
    p.refreshOnOpen = Boolean(p.refreshOnOpen);
    p.autoRefresh = Boolean(p.autoRefresh);
    if (!VALID_THEMES.includes(p.themeMode)) p.themeMode = DEFAULT_PREFS.themeMode;
    if (!VALID_TEXT.includes(p.textSize)) p.textSize = DEFAULT_PREFS.textSize;
    if (!Object.prototype.hasOwnProperty.call(ACCENTS, p.accent)) p.accent = DEFAULT_PREFS.accent;

    // Вкладки должны быть ровно три, без дублей и с известными ключами.
    if (
      !Array.isArray(p.tabOrder) ||
      p.tabOrder.length !== VALID_TABS.length ||
      p.tabOrder.some((t) => !VALID_TABS.includes(t)) ||
      new Set(p.tabOrder).size !== VALID_TABS.length
    ) {
      p.tabOrder = [...DEFAULT_PREFS.tabOrder];
    }
    return p;
  } catch {
    return fallback();
  }
};

export const savePrefs = async (prefs: Prefs): Promise<void> => {
  try {
    await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Не удалось сохранить — настройки останутся до перезапуска
  }
};

// ============================================================================
// 7. src/api/client.ts  <<< ГЛАВНЫЙ ФАЙЛ: сеть и логика T-Invest
// ============================================================================
// Клиент T-Invest API (Т-Инвестиции)
// REST поверх gRPC-контрактов: POST {база}/{Сервис}/{Метод} с JSON-телом.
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

// Актуальный домен API. Старые адреса tinkoff.ru перенаправляют сюда,
// но напрямую надёжнее — без лишнего редиректа на каждом запросе.
//
// ВАЖНО про формат пути: /rest/{пакет}.{Сервис}/{Метод}
// Имя сервиса присоединяется к пакету через ТОЧКУ, а слэш стоит только перед
// именем метода.
//   верно:   /rest/tinkoff.public.invest.api.contract.v1.UsersService/GetAccounts
//   неверно: /rest/tinkoff.public.invest.api.contract.v1/UsersService/GetAccounts → 404
//
// Из-за этого нельзя пользоваться baseURL у axios: он всегда вставляет "/"
// между базой и путём, а нам нужен слэш ПОСЛЕ точки. Поэтому адрес собирается
// целиком в methodUrl(), а запросы идут по абсолютному URL.
export const API_HOST = 'https://invest-public-api.tbank.ru';
export const API_PREFIX = '/rest';
export const API_PACKAGE = 'tinkoff.public.invest.api.contract.v1';
const TIMEOUT = 20000;

// Полный адрес метода: {хост}{/rest}/{пакет}.{Сервис}/{Метод}
export const methodUrl = (service: string, method: string): string =>
  `${API_HOST}${API_PREFIX}/${API_PACKAGE}.${service}/${method}`;

// Ошибка, которую можно показать пользователю как есть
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

// Коды ошибок из официальной таблицы T-Invest API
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

// Превращаем любую ошибку в понятный русский текст
export const describeError = (e: unknown): string => {
  if (e instanceof ApiError) return e.message;
  if (axios.isAxiosError(e)) {
    const ax = e as AxiosError<{ message?: string; code?: number; description?: string }>;
    if (ax.code === 'ECONNABORTED' || /timeout/i.test(ax.message)) {
      return 'сервер не ответил вовремя — попробуйте ещё раз';
    }
    // Ошибка сети в RN почти всегда означает не «нет интернета», а сбой TLS/DNS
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

// Универсальный POST к любому сервису API по абсолютному адресу.
// Абсолютный URL обязателен: относительный путь axios склеил бы через "/",
// а T-Invest требует точку между пакетом и именем сервиса.
const post = async <T>(
  service: string,
  method: string,
  token: string,
  body: Record<string, unknown>,
): Promise<T> => {
  try {
    const res = await api.post<T>(methodUrl(service, method), body, {
      headers: authHeaders(token),
    });
    return res.data;
  } catch (e) {
    throw toApiError(e);
  }
};

// ---------- Счета ----------

export const fetchAccounts = async (token: string): Promise<Account[]> => {
  const data = await post<{ accounts?: Account[] }>('UsersService', 'GetAccounts', token, {});
  return (data.accounts ?? []).filter((a) => a && typeof a.id === 'string');
};

const isOpen = (a: Account) => !a.status || a.status === 'ACCOUNT_STATUS_OPEN';
const isFull = (a: Account) => a.accessLevel === 'ACCOUNT_ACCESS_LEVEL_FULL_ACCESS';

// Выбор счёта: только среди открытых. Закрытый счёт не показываем — ошибка была бы непонятной.
export const pickAccount = (accounts: Account[]): Account | null => {
  const open = accounts.filter(isOpen);
  if (!open.length) return null;
  return open.find(isFull) ?? open[0];
};

// ---------- Инструменты ----------

type InstrumentKind = 'share' | 'bond' | 'etf' | 'currency' | 'futures' | 'option';

const methodByKind: Record<InstrumentKind, { method: string; idField: string }> = {
  // Методы ...By на этом API недоступны (возвращают пустые поля или 400),
  // поэтому используем полные списки инструментов с кэшем в памяти.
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

type InstrumentMeta = {
  share?: InstrumentInfo;
  bond?: InstrumentInfo;
  etf?: InstrumentInfo;
  currency?: InstrumentInfo;
  future?: InstrumentInfo;
  option?: InstrumentInfo;
};

const metaToInfo = (kind: InstrumentKind, meta: InstrumentMeta): InstrumentInfo | null => {
  const key: keyof InstrumentMeta =
    kind === 'futures' ? 'future' : (kind as keyof InstrumentMeta);
  const raw = meta[key];
  if (!raw) return null;
  return {
    ticker: raw.ticker,
    name: raw.name,
    figi: raw.figi,
    uid: raw.uid,
    instrumentType: kind,
    lot: raw.lot,
    currency: raw.currency,
  };
};

// Кэш справочников: в памяти (промис, чтобы параллельные запросы не дублировались)
// и на диске (AsyncStorage) на 24 часа. Справочники большие (~2 МБ JSON),
// поэтому на диск сохраняем только нужные поля.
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
    // Хранилище недоступно или переполнено — работаем без дискового кэша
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
    // Сначала диск: если справочник свежий, сеть не нужна
    const stored = await readStoredDict(kind);
    if (stored && Date.now() - stored.savedAt < DICT_TTL_MS) {
      return buildDictMap(stored.items);
    }
    try {
      const items = await fetchDictionaryFromApi(token, kind);
      void writeStoredDict(kind, items);
      return buildDictMap(items);
    } catch (e) {
      // Сеть недоступна, но старый справочник на диске есть — он лучше, чем ничего
      if (stored) return buildDictMap(stored.items);
      throw e;
    }
  })();

  instrumentsCache.set(kind, { at: Date.now(), promise: request });
  // Неудачную загрузку не запоминаем: следующее обновление снова попросит справочник
  request.catch(() => {
    if (instrumentsCache.get(kind)?.promise === request) instrumentsCache.delete(kind);
  });
  return request;
};

// Подтягиваем тикер, название, лот и валюту, которых нет в ответе GetPortfolio.
// Берём из справочника — метод ...By на этом API отдаёт пустые значения.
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
    // Справочник недоступен — приложение покажет тикер из GetPortfolio
  }
  return null;
};

// ---------- Портфель ----------

const posCurrency = (p: RawPosition): string =>
  p.currentPrice?.currency || p.averagePositionPrice?.currency || 'RUB';

// Три буквы валюты → верхний регистр. API отдаёт "rub", приложению нужен "RUB".
const normalizeCurrency = (c?: string): string => {
  const v = (c || '').trim().toUpperCase();
  return v.length === 3 ? v : '';
};

// Валютные остатки приходят отдельными позициями, где currentPrice — цена одной единицы
// валюты в RUB. Используем их как курс, чтобы не складывать рубли с долларами напрямую.
// Если курс для валюты неизвестен — оставляем множитель 1 (дальше всё единообразно).
const buildFxToBase = (rawPositions: RawPosition[], base: string): Map<string, number> => {
  const rubPer = new Map<string, number>([['RUB', 1]]);
  for (const p of rawPositions) {
    if (kindByType(p.instrumentType) !== 'currency') continue;
    const code = (p.ticker || p.figi || '').toUpperCase().slice(0, 3);
    const price = quotationToNumber(p.currentPrice);
    if (/^[A-Z]{3}$/.test(code) && price > 0) rubPer.set(code, price);
  }
  const baseRate = rubPer.get(base) ?? 1;
  const out = new Map<string, number>();
  for (const [code, rate] of rubPer) out.set(code, rate / baseRate);
  return out;
};

const convertToBase = (pos: Position, fx: Map<string, number>, base: string): Position => {
  const k = fx.get(pos.currency) ?? 1;
  if (k === 1 && pos.currency === base) return pos;
  return {
    ...pos,
    currency: base,
    currentPrice: pos.currentPrice * k,
    totalValue: pos.totalValue * k,
    invested: pos.invested * k,
    yieldProfit: pos.yieldProfit * k,
  };
};

const buildPosition = (
  raw: RawPosition,
  info: InstrumentInfo | null,
): Position | null => {
  const quantity = quotationToNumber(raw.quantity);
  if (!quantity) return null;

  const currentPrice = quotationToNumber(raw.currentPrice);
  // Пустой/Missing FIFO приходит как {} → quotationToNumber даёт 0. В этом случае
  // обязательно берём обычную среднюю, иначе прибыль станет равной всей стоимости.
  const fifoPrice = quotationToNumber(raw.averagePositionPriceFifo);
  const avgPriceRaw = fifoPrice > 0 ? fifoPrice : quotationToNumber(raw.averagePositionPrice);
  const totalValue = quantity * currentPrice;

  // Прибыль: если API отдал expectedYield — берём его, иначе считаем от средней цены
  const apiYield = raw.expectedYield ? quotationToNumber(raw.expectedYield) : null;
  const yieldProfit =
    apiYield !== null && Number.isFinite(apiYield)
      ? apiYield
      : avgPriceRaw > 0
        ? totalValue - quantity * avgPriceRaw
        : 0;

  // Нет текущей цены — прибыль неизвестна: показываем 0, а не −100 %
  const priceKnown = currentPrice > 0;
  const profit = priceKnown ? yieldProfit : 0;
  // Вложено = текущая стоимость минус прибыль; без цены берём среднюю покупку
  const invested = priceKnown ? totalValue - profit : quantity * avgPriceRaw;

  const figi = raw.figi || raw.instrumentUid || '';
  const rawTicker = info?.ticker || raw.ticker || '';
  const ticker = rawTicker.toUpperCase();
  const name = info?.name || raw.name || rawTicker || figi || 'Без названия';

  // Остаток рублей приходит отдельной позицией без записи в справочниках
  const cash = isCashPosition(figi, rawTicker, name);
  const rubles = figi === 'RUB000UTSTOM' || rawTicker === 'RUB000UTSTOM';

  return {
    figi,
    ticker: ticker || figi.slice(0, 6).toUpperCase() || 'ASSET',
    name: rubles ? 'Рубли' : name,
    quantity,
    lot: info?.lot || 1,
    currentPrice,
    totalValue,
    invested: cash ? totalValue : Math.max(invested, 0),
    yieldProfit: cash ? 0 : profit,
    yieldPercent: cash || invested <= 0 ? 0 : (profit / invested) * 100,
    type: raw.instrumentType || (cash ? 'currency' : ''),
    currency: normalizeCurrency(info?.currency) || normalizeCurrency(posCurrency(raw)) || 'RUB',
    blocked: Boolean(raw.blocked),
    sector: info?.sector || '',
  };
};

// Сумма всех секций портфеля — запасной вариант, если totalAmountPortfolio пуст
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
  // Явно заданный accountId не требует лишнего GetAccounts: он всё равно будет
  // проверен самим GetPortfolio. Это убирает лишнюю точку отказа.
  let acc: Account;
  if (accountId) {
    acc = { id: accountId };
  } else {
    const account = pickAccount(await fetchAccounts(token));
    if (!account) throw new ApiError('Нет активных брокерских счетов');
    acc = account;
  }
  if (!acc.id) throw new ApiError('Не удалось определить счёт');

  const data = await post<PortfolioResponse>(
    'OperationsService',
    'GetPortfolio',
    token,
    { accountId: acc.id },
  );

  const rawPositions = data.positions ?? [];

  // Тикер/название/лот подтягиваем параллельно, но не роняем загрузку при ошибке
  let infos: Array<InstrumentInfo | null> = rawPositions.map(() => null);
  if (withInstruments) {
    infos = await Promise.all(
      rawPositions.map((p) => fetchInstrumentInfo(token, p)),
    );
  }

  const positions: Position[] = [];
  const byKey = new Map<string, Position>();

  rawPositions.forEach((p, i) => {
    const pos = buildPosition(p, infos[i]);
    if (!pos) return;
    // Один и тот же инструмент может прийти дважды (например, на разных режимах торгов)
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

  const section = sumSections(data);
  const base = normalizeCurrency(data.totalAmountPortfolio?.currency) || normalizeCurrency(section.currency) || 'RUB';
  const fx = buildFxToBase(rawPositions, base);
  // Все позиции переводим в одну валюту — иначе суммы по портфелю складывают рубли с долларами.
  const normalized = positions.map((p) => convertToBase(p, fx, base));

  const positionsTotal = normalized.reduce((acc, p) => acc + p.totalValue, 0);
  // totalAmountPortfolio — итог от брокера и источник правды. Секции и позиции
  // используем только если API не прислал итог. Раньше здесь был Math.max, который
  // при мультивалютности завышал стоимость.
  const apiTotal = quotationToNumber(data.totalAmountPortfolio);
  const totalValue = apiTotal > 0 ? apiTotal : Math.max(positionsTotal, 0);
  const totalYield = normalized.reduce((acc, p) => acc + p.yieldProfit, 0);
  const investedTotal = normalized.reduce((acc, p) => acc + p.invested, 0);

  return {
    totalValue: +totalValue.toFixed(2),
    totalYield: +totalYield.toFixed(2),
    yieldPercent: investedTotal > 0 ? +((totalYield / investedTotal) * 100).toFixed(2) : 0,
    currency: base,
    positions: normalized,
    accountId: acc.id,
    accountName: acc.name || acc.id,
  };
};

// Проверка токена без загрузки всего портфеля — быстро и безопасно
export const checkToken = async (token: string): Promise<{ accounts: number; account: Account | null }> => {
  if (!token.trim()) throw new ApiError('Токен пустой');
  const accounts = await fetchAccounts(token);
  return { accounts: accounts.length, account: pickAccount(accounts) };
};

// ---------- История портфеля (график) ----------
// Стоимость по дням восстанавливаем НАЗАД от сегодняшнего состояния:
// сегодня известны количество бумаг и остаток рублей (GetPortfolio),
// а операции за период (GetOperations) говорят, что менялось каждый день.
// Цены закрытия по дням берём из GetCandles.
// Не проверено на живом счёте: количество в операциях считаем штуками.

const CASH_FIGI = 'RUB000UTSTOM';
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_PARALLEL_CANDLES = 5;

const dayKey = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
const isoDate = (ms: number): string => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
const round2 = (v: number): number => Math.round(v * 100) / 100;

// Тип операции может прийти как OPERATION_TYPE_BUY или как BUY — приводим к короткому виду
const opKind = (type?: string): string => (type || '').toUpperCase().replace('OPERATION_TYPE_', '');

const SECURITY_PLUS = new Set(['BUY', 'BUY_CARD', 'INPUT_SECURITIES']);
// Погашение облигаций и экспирация опционов тоже уменьшают количество бумаг.
const SECURITY_MINUS = new Set(['SELL', 'SELL_CARD', 'OUTPUT_SECURITIES', 'REDEMPTION', 'CALL', 'PUT']);

interface RawOperation {
  figi?: string;
  instrumentUid?: string;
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
  // Отменённые и незавершённые операции в историю не берём
  return (data.operations ?? []).filter(
    (o) => o && (!o.state || o.state === 'OPERATION_STATE_EXECUTED'),
  );
};

const fetchDailyCloses = async (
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

// Выполняет fn для всех элементов, но не больше limit запросов одновременно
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
  const rawFrom = now - days * DAY_MS;
  // Операции и свечи должны начинаться с той же полуночи, что и сетка дней,
  // иначе операции первой половины первого дня теряются из расчёта.
  const from = Date.parse(dayKey(rawFrom) + 'T00:00:00Z');
  const ops = await fetchOperations(token, accountId, from, now);

  // Сетка дней: от начала периода до сегодня включительно
  const keys: string[] = [];
  for (let t = from; t <= now; t += DAY_MS) keys.push(dayKey(t));
  const n = keys.length;
  if (n < 2) return { points: [], missing: 0 };
  const indexOf = new Map(keys.map((k, i) => [k, i] as const));

  // Бумаги: всё, что сейчас в портфеле, плюс проданное за период
  const posByFigi = new Map<string, Position>();
  for (const p of positions) if (p.figi && p.figi !== CASH_FIGI) posByFigi.set(p.figi, p);
  const figis = new Set(posByFigi.keys());
  for (const o of ops) {
    const kind = opKind(o.operationType);
    if (o.figi && (SECURITY_PLUS.has(kind) || SECURITY_MINUS.has(kind))) figis.add(o.figi);
  }

  // Изменения за каждый день: бумаги (штуки), рубли и пополнения/выводы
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
    // Денежные движения только в рублях: валютные операции в этом расчёте не учитываем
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

  // Рубли: сегодня известны, назад вычитаем движения
  const cashNow = positions.find((p) => p.figi === CASH_FIGI)?.totalValue ?? 0;
  const cash = new Float64Array(n);
  cash[n - 1] = cashNow;
  for (let i = n - 1; i >= 1; i--) cash[i - 1] = cash[i] - cashChange[i];

  // Пополнения с начала периода (накопительно)
  const dep = new Float64Array(n);
  let depAcc = 0;
  for (let i = 0; i < n; i++) {
    depAcc += depChange[i];
    dep[i] = depAcc;
  }

  // Цены закрытия по каждой бумаге (с защитой: одна бумага не ломает весь график)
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

  figiList.forEach((figi, idx) => {
    const pos = posByFigi.get(figi);
    const change = qtyChange.get(figi) ?? new Float64Array(n);

    // Количество на конец каждого дня
    const qty = new Float64Array(n);
    qty[n - 1] = pos?.quantity ?? 0;
    for (let i = n - 1; i >= 1; i--) qty[i - 1] = qty[i] - change[i];
    if (!qty.some((q) => Math.abs(q) > 1e-9)) return; // в периоде не держали

    // Цена на каждый день: без свечи — последняя известная, до первой свечи — первая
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

    // Сверяем цену свечи с текущей ценой из портфеля: у облигаций свечи в % от номинала
    const lastPrice = prices[n - 1];
    const scale = pos && pos.currentPrice > 0 && lastPrice > 0 ? pos.currentPrice / lastPrice : 1;

    for (let i = 0; i < n; i++) total[i] += qty[i] * prices[i] * scale;
  });

  const points: HistoryPoint[] = keys.map((k, i) => ({
    t: Date.parse(k + 'T00:00:00Z'),
    value: round2(total[i]),
    // Вложено без прибыли: стоимость на старте периода плюс пополнения минус выводы
    invested: round2(total[0] + dep[i] - dep[0]),
  }));

  return { points, missing: missing.size };
};

// ---------- Детали позиции ----------
// Свечи бумаги и её операции (фильтр по figi). Операции берём за год.
export interface PositionOperation {
  t: number;
  kind: string;
  quantity: number;
  payment: number;
  currency: string;
}

export interface PositionDetailData {
  closes: Array<{ t: number; price: number }>;
  operations: PositionOperation[];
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
  const from = now - days * DAY_MS;
  const opsFrom = now - OPS_LOOKBACK_DAYS * DAY_MS;

  const [candleData, opsData] = await Promise.all([
    post<{ candles?: Array<{ time?: string; close?: Quotation }> }>(
      'MarketDataService',
      'GetCandles',
      token,
      { instrumentId: figi, from: isoDate(from), to: isoDate(now), interval: 'CANDLE_INTERVAL_DAY' },
    ),
    // FIGI может на самом деле быть UID (у бумаг без FIGI), поэтому фильтруем
    // операции локально, а не передаём фигу в поле figi запроса.
    post<{ operations?: RawOperation[] }>('OperationsService', 'GetOperations', token, {
      accountId,
      from: isoDate(opsFrom),
      to: isoDate(now),
    }),
  ]);

  const raw: Array<{ t: number; price: number }> = [];
  for (const c of candleData.candles ?? []) {
    const t = Date.parse(c.time ?? '');
    const price = quotationToNumber(c.close);
    if (Number.isFinite(t) && price > 0) raw.push({ t, price });
  }
  raw.sort((a, b) => a.t - b.t);

  // Как в истории: свечи облигаций в % от номинала — подгоняем под текущую цену
  const last = raw.length ? raw[raw.length - 1].price : 0;
  const scale = currentPrice > 0 && last > 0 ? currentPrice / last : 1;
  const closes = raw.map((p) => ({ t: p.t, price: p.price * scale }));

  const operations = (opsData.operations ?? [])
    .filter(
      (o) =>
        o &&
        (!o.state || o.state === 'OPERATION_STATE_EXECUTED') &&
        (!figi || o.figi === figi || o.instrumentUid === figi),
    )
    .map((o) => ({
      t: Date.parse(o.date ?? ''),
      kind: opKind(o.operationType),
      quantity: Math.abs(Number(o.quantity ?? 0)) || 0,
      payment: quotationToNumber(o.payment),
      currency: normalizeCurrency(o.payment?.currency) || 'RUB',
    }))
    .filter((o) => Number.isFinite(o.t))
    .sort((a, b) => b.t - a.t);

  return { closes, operations };
};

// ---------- Доход, дивиденды, купоны, календарь ----------
export interface IncomeSummary {
  dividends: number;
  coupons: number;
  taxes: number;
}

export interface PayoutItem {
  t: number;
  amount: number;
  currency: string;
}

export interface UpcomingDividend {
  figi: string;
  ticker: string;
  name: string;
  t: number;
  perShare: number;
  quantity: number;
  total: number;
  currency: string;
}

const YEAR_MS = 365 * DAY_MS;

// Доход за последние 12 месяцев по операциям счёта
export const fetchIncome = async (token: string, accountId: string): Promise<IncomeSummary> => {
  const now = Date.now();
  const ops = await fetchOperations(token, accountId, now - YEAR_MS, now);
  const out: IncomeSummary = { dividends: 0, coupons: 0, taxes: 0 };
  for (const o of ops) {
    const kind = opKind(o.operationType);
    const payment = o.payment && normalizeCurrency(o.payment.currency) === 'RUB' ? quotationToNumber(o.payment) : 0;
    if (kind.includes('TAX')) {
      if (payment < 0) out.taxes += Math.abs(payment);
    } else if (kind.startsWith('DIVIDEND') && payment > 0) {
      out.dividends += payment;
    } else if (kind.startsWith('COUPON') && payment > 0) {
      out.coupons += payment;
    }
  }
  out.dividends = round2(out.dividends);
  out.coupons = round2(out.coupons);
  out.taxes = round2(out.taxes);
  return out;
};

// Дивиденды по бумаге за период (дата выплаты, сумма на одну бумагу)
export const fetchDividends = async (token: string, figi: string, from: number, to: number): Promise<PayoutItem[]> => {
  const data = await post<{ dividends?: Array<{ paymentDate?: string; dividendNet?: MoneyValue }> }>(
    'InstrumentsService',
    'GetDividends',
    token,
    { instrumentId: figi, from: isoDate(from), to: isoDate(to) },
  );
  return (data.dividends ?? [])
    .map((d) => ({
      t: Date.parse(d.paymentDate ?? ''),
      amount: quotationToNumber(d.dividendNet),
      currency: normalizeCurrency(d.dividendNet?.currency) || 'RUB',
    }))
    .filter((d) => Number.isFinite(d.t) && d.amount > 0)
    .sort((a, b) => a.t - b.t);
};

// Купоны по облигации за период (дата купона, сумма на одну облигацию)
export const fetchBondCoupons = async (token: string, figi: string, from: number, to: number): Promise<PayoutItem[]> => {
  const data = await post<{ events?: Array<{ couponDate?: string; payOneBond?: MoneyValue }> }>(
    'InstrumentsService',
    'GetBondCoupons',
    token,
    { instrumentId: figi, from: isoDate(from), to: isoDate(to) },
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

// Ближайшие дивиденды по акциям портфеля (календарь на год вперёд)
export const fetchUpcomingDividends = async (token: string, positions: Position[]): Promise<UpcomingDividend[]> => {
  const now = Date.now();
  const shares = positions.filter((p) => /share/i.test(p.type) && p.figi && p.quantity > 0);
  // Неограниченный Promise.all по всем акциям легко упирается в лимиты API.
  const lists = await mapLimit(shares, 5, async (p) => {
      try {
        const items = await fetchDividends(token, p.figi, now, now + YEAR_MS);
        return items.map((d) => ({
          figi: p.figi,
          ticker: p.ticker,
          name: p.name,
          t: d.t,
          perShare: d.amount,
          quantity: p.quantity,
          total: round2(d.amount * p.quantity),
          currency: d.currency,
        }));
      } catch {
        return [];
      }
  });
  return lists.flat().filter((d) => d.t >= now).sort((a, b) => a.t - b.t);
};

// Очистка кэша справочников инструментов (кнопка «Очистить кэш»)
export const clearDictionaries = async (): Promise<void> => {
  const keys = ['share', 'bond', 'etf', 'currency', 'futures', 'option'].map((k) => DICT_KEY_PREFIX + k);
  try {
    await AsyncStorage.multiRemove(keys);
  } catch {
    // хранилище недоступно — кэш просто останется
  }
  instrumentsCache.clear();
};

// ============================================================================
// 8. src/styles.ts
// ============================================================================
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
  logo: { color: C.text, fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  statusDot: { width: 7, height: 7, borderRadius: 4, marginRight: 6 },
  statusText: { color: C.dim, fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.6 },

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
  bigValue: { color: C.text, fontSize: 34, fontWeight: '800', letterSpacing: -1, marginTop: 2 },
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
  periodRow: { flexDirection: 'row', marginTop: 12, gap: 8 },
  periodBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: C.card2,
    borderWidth: 1,
    borderColor: C.line,
  },
  periodBtnActive: { backgroundColor: C.accentSoft, borderColor: C.accent },
  periodText: { color: C.dim, fontSize: 12, fontWeight: '600' },
  periodTextActive: { color: C.accent },

  sectionHead: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 22,
    marginBottom: 10,
  },
  sectionTitle: { color: C.text, fontSize: 16, fontWeight: '700', marginTop: 6, marginBottom: 10 },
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
  tickerText: { color: C.accent, fontSize: 11, fontWeight: '800' },
  rowMiddle: { flex: 1, marginLeft: 12, marginRight: 8 },
  rowRight: { alignItems: 'flex-end', maxWidth: '44%' },
  rowName: { color: C.text, fontSize: 14.5, fontWeight: '600' },
  rowSub: { color: C.dim, fontSize: 11.5, marginTop: 2 },
  rowValue: { color: C.text, fontSize: 14.5, fontWeight: '700' },
  rowDelta: { fontSize: 11.5, marginTop: 2, fontWeight: '600' },
  shareTrack: {
    height: 3,
    backgroundColor: C.card2,
    borderRadius: 2,
    marginTop: 12,
    overflow: 'hidden',
  },
  shareFill: { height: 3, borderRadius: 2 },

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
  statValue: { color: C.text, fontSize: 19, fontWeight: '800' },
  statHint: { color: C.dim, fontSize: 13, fontWeight: '600' },

  bestRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bestName: { color: C.text, fontSize: 14, flex: 1, fontWeight: '600', marginRight: 8 },
  bestPct: { fontSize: 15, fontWeight: '800' },

  demoBanner: { backgroundColor: C.accentSoft, borderRadius: 10, padding: 9, marginBottom: 14 },
  demoText: { color: C.accent, fontSize: 12, fontWeight: '600' },

  hint: { color: C.dim, fontSize: 12.5, lineHeight: 18, marginBottom: 12 },
  inputHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 7,
  },
  inputLabel: { color: C.dim, fontSize: 12 },
  eye: { color: C.accent, fontSize: 12, fontWeight: '600' },
  input: {
    backgroundColor: C.card2,
    borderRadius: 11,
    paddingHorizontal: 13,
    paddingVertical: 12,
    color: C.text,
    fontSize: 13.5,
    borderWidth: 1,
    borderColor: C.line,
    marginBottom: 12,
  },

  btn: { borderRadius: 12, paddingVertical: 13, alignItems: 'center', marginTop: 8 },
  btnPrimary: { backgroundColor: C.accent },
  btnPrimaryText: { color: '#0B0E11', fontSize: 14.5, fontWeight: '800' },
  btnGhost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: C.line },
  btnGhostText: { color: C.text, fontSize: 14, fontWeight: '600' },
  btnDisabled: { opacity: 0.45 },

  infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7 },
  infoKey: { color: C.dim, fontSize: 13 },
  infoVal: { color: C.text, fontSize: 13, fontWeight: '600', maxWidth: '62%' },

  footer: { color: '#5A6472', fontSize: 11, lineHeight: 16, marginTop: 14 },

  tabSafe: { backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line },
  tabBar: { flexDirection: 'row', paddingTop: 8, paddingBottom: 6 },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  tabIcon: { fontSize: 17, color: C.dim, marginBottom: 3 },
  tabLabel: { fontSize: 11, color: C.dim, fontWeight: '600' },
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
// 9. src/components/ui.tsx
// ============================================================================
// Небольшие переиспользуемые компоненты интерфейса
import React, { useMemo, useState } from 'react';
import {
  GestureResponderEvent,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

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
  // Уникальный id градиента: два Sparkline на одном экране не должны делить заливку.
  const gid = React.useId().replace(/:/g, '');
  if (data.length < 2) return <View style={{ height }} />;

  const up = data[data.length - 1] >= data[0];
  const color = up ? C.green : C.red;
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

// Кольцевая диаграмма распределения
export const Donut: React.FC<{ data: Slice[]; size: number }> = ({ data, size }) => {
  const stroke = 18;
  const r = Math.max((size - stroke) / 2, 1);
  const circumference = 2 * Math.PI * r;
  const visible = data.filter((d) => d.value > 0);
  const total = visible.reduce((acc, d) => acc + d.value, 0);

  let offset = 0;

  return (
    <Svg width={size} height={size}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.card2} strokeWidth={stroke} fill="none" />
      {total > 0 &&
        visible.map((d, i) => {
          const dash = (d.value / total) * circumference;
          const el = (
            <Circle
              key={`${d.label}-${i}`}
              cx={size / 2}
              cy={size / 2}
              r={r}
              stroke={d.color}
              strokeWidth={stroke}
              fill="none"
              strokeDasharray={`${Math.max(dash - 2, 0.5)} ${circumference}`}
              strokeDashoffset={-offset}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          );
          offset += dash;
          return el;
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

  const pan = useMemo(() => {
    const track = (e: GestureResponderEvent) => {
      const ts = e.nativeEvent.touches;
      if (ts.length >= 2) {
        const a = indexAt(ts[0].locationX, width, n);
        const b = indexAt(ts[1].locationX, width, n);
        setRange([Math.min(a, b), Math.max(a, b)]);
        setActive(null);
      } else if (ts.length === 1) {
        setActive(indexAt(ts[0].locationX, width, n));
      }
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: (e) => e.nativeEvent.touches.length >= 2,
      onMoveShouldSetPanResponder: (e, g) =>
        e.nativeEvent.touches.length >= 2 || Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: track,
      onPanResponderMove: track,
      onPanResponderRelease: (e) => {
        if (e.nativeEvent.touches.length === 0) setActive(null);
      },
      onPanResponderTerminate: () => setActive(null),
    });
  }, [width, n]);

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

  const cur = active !== null ? points[active] : null;
  const rA = range ? points[range[0]] : null;
  const rB = range ? points[range[1]] : null;
  const rDiff = rA && rB ? rB.value - rA.value : 0;
  const rPct = rA && rA.value > 0 ? (rDiff / rA.value) * 100 : 0;

  let hint = 'Проведите пальцем по графику или двумя пальцами выберите диапазон';
  if (rA && rB) {
    hint = `${dmy(rA.t)} — ${dmy(rB.t)}: ${rDiff >= 0 ? '+' : ''}${money(rDiff, 0, currency)} (${signedPct(rPct)})`;
  } else if (cur) {
    hint = `${dmy(cur.t)} · стоимость ${money(cur.value, 0, currency)} · старт+пополнения ${money(cur.invested, 0, currency)}`;
  }

  return (
    <View>
      <Text style={{ color, fontSize: 14, fontWeight: '800' }}>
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
        <Text style={{ color: C.dim, fontSize: 11 }}>┅ стоимость на старте + пополнения</Text>
      </View>
    </View>
  );
};

const s = StyleSheet.create({
  pill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 7 },
  pillText: { fontSize: 12.5, fontWeight: '700' },
});

// ============================================================================
// 10. src/screens/PortfolioScreen.tsx
// ============================================================================
// Экран «Позиции»: стоимость, график, список бумаг и криптовалюты
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { ChartPeriod, HistoryResult, Portfolio, Position } from '../types';
import { C } from '../theme';
import { clock, fmt, money, plural, signedPct } from '../utils/format';
import { instrumentLabel } from '../utils/instruments';
import { HistoryChart, Pill, smoothPoints } from '../components/ui';
import { CryptoSection } from '../components/Crypto';
import { s } from '../styles';
import { PositionDetail } from './PositionDetail';

const PERIODS: ChartPeriod[] = [7, 30, 90];

// Строка позиции: тикер, название, цена, стоимость и прибыль
const PositionRow: React.FC<{ item: Position; share: number; currency: string }> = ({
  item,
  share,
  currency,
}) => {
  const up = item.yieldProfit >= 0;
  const digits = item.quantity % 1 === 0 ? 0 : 2;
  const cur = item.currency || currency;

  return (
    <View style={[s.row, item.blocked && { opacity: 0.6 }]}>
      <View style={s.rowTop}>
        <View style={s.tickerBadge}>
          <Text style={s.tickerText} numberOfLines={1}>
            {item.ticker.slice(0, 4)}
          </Text>
        </View>

        <View style={s.rowMiddle}>
          <Text style={s.rowName} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={s.rowSub} numberOfLines={1}>
            {fmt(item.quantity, digits)} шт · {money(item.currentPrice, 2, cur)} ·{' '}
            {instrumentLabel(item.type)}
            {item.blocked ? ' · заблок.' : ''}
          </Text>
        </View>

        <View style={s.rowRight}>
          <Text style={s.rowValue}>{money(item.totalValue, 0, cur)}</Text>
          <Text style={[s.rowDelta, { color: up ? C.green : C.red }]} numberOfLines={1}>
            {up ? '+' : ''}
            {money(item.yieldProfit, 0, cur)} · {signedPct(item.yieldPercent)}
          </Text>
        </View>
      </View>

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
  history: HistoryResult | null;
  historyLoading: boolean;
  period: ChartPeriod;
  onPeriodChange: (p: ChartPeriod) => void;
  showBlocked: boolean;
  hideBelow: number;
  needsLoad: boolean;
  onRefresh: () => void;
  onReconnect: () => void;
};

export const PortfolioScreen: React.FC<Props> = ({
  data,
  token,
  demo,
  refreshing,
  updatedAt,
  fromCache = false,
  history,
  historyLoading,
  period,
  onPeriodChange,
  showBlocked,
  hideBelow,
  needsLoad,
  onRefresh,
  onReconnect,
}) => {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const chartWidth = Math.max(width - 64, 100);
  // Храним не копию позиции, а ключ: после обновления портфеля детали покажут свежие данные.
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const sorted = useMemo(
    () => [...data.positions].sort((a, b) => b.totalValue - a.totalValue),
    [data.positions],
  );

  const visible = useMemo(
    () => sorted.filter((p) => (showBlocked || !p.blocked) && p.totalValue >= hideBelow),
    [sorted, showBlocked, hideBelow],
  );
  const hiddenCount = sorted.length - visible.length;

  // Сглаженная линия для показа; начало и конец периода берём из сырых данных
  const smooth = useMemo(() => (history ? smoothPoints(history.points, 5) : null), [history]);

  const up = data.totalYield >= 0;
  const selected = selectedKey
    ? data.positions.find((p) => `${p.figi}|${p.currency}` === selectedKey) ?? null
    : null;

  if (selected) {
    return (
      <PositionDetail
        token={token}
        accountId={data.accountId}
        position={selected}
        demo={demo}
        currency={data.currency}
        onBack={() => setSelectedKey(null)}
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

      <Text style={s.label}>Стоимость портфеля</Text>
      <Text
        style={s.bigValue}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
        accessibilityRole="text"
      >
        {money(data.totalValue, 2, data.currency)}
      </Text>

      <View style={s.heroRow}>
        <Pill value={data.yieldPercent} />
        <Text style={[s.heroProfit, { color: up ? C.green : C.red }]} numberOfLines={1}>
          {up ? '+' : ''}
          {money(data.totalYield, 2, data.currency)} · всего, с покупки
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
            periodLabel={`${period} дней`}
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
        <View style={s.periodRow}>
          {PERIODS.map((p) => (
            <Pressable
              key={p}
              onPress={() => onPeriodChange(p)}
              style={[s.periodBtn, period === p && s.periodBtnActive]}
              accessibilityRole="button"
              accessibilityLabel={`Период ${p} дней`}
            >
              <Text style={[s.periodText, period === p && s.periodTextActive]}>{p} д</Text>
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
            onPress={() => setSelectedKey(`${p.figi}|${p.currency}`)}
            accessibilityRole="button"
            accessibilityLabel={`Открыть ${p.name}`}
          >
            <PositionRow
              item={p}
              share={data.totalValue > 0 ? p.totalValue / data.totalValue : 0}
              currency={data.currency}
            />
          </Pressable>
        ))}

      {!needsLoad && visible.length === 0 && (
        <View style={s.empty}>
          <Text style={s.emptyText}>Позиций нет</Text>
          <Text style={s.emptyHint}>Купите бумагу, проверьте фильтры в настройках или токен</Text>
          {!demo && (
            <Pressable style={[s.btn, s.btnGhost, s.emptyBtn]} onPress={onReconnect}>
              <Text style={s.btnGhostText}>Переподключиться</Text>
            </Pressable>
          )}
        </View>
      )}

      <CryptoSection />
    </ScrollView>
  );
};

// ============================================================================
// 11. src/screens/AnalyticsScreen.tsx
// ============================================================================
// Экран «Аналитика»: структура портфеля, отрасли, доход, календарь дивидендов
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { IncomeSummary, UpcomingDividend } from '../api/client';
import type { Portfolio, Position, Slice } from '../types';
import { C, PALETTE } from '../theme';
import { dateTime, fmt, money, plural, signedPct } from '../utils/format';
import { isCashPosition } from '../utils/instruments';
import { Donut } from '../components/ui';
import { s } from '../styles';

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
  return SECTOR_RU[x.toLowerCase()] ?? x;
};

const dmy = (t: number): string => {
  const d = new Date(t);
  const p = (x: number) => String(x).padStart(2, '0');
  // Даты из API приходят как YYYY-MM-DD и парсятся как UTC — показываем их в UTC же,
  // иначе в часовых поясах западнее UTC дата выплаты сдвигается на день назад.
  return `${p(d.getUTCDate())}.${p(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`;
};

const PositionCard: React.FC<{ title: string; item: Position | null }> = ({ title, item }) => {
  if (!item) return null;
  return (
    <View style={s.card}>
      <Text style={s.statLabel}>{title}</Text>
      <View style={s.bestRow}>
        <Text style={s.bestName} numberOfLines={1}>
          {item.ticker} · {item.name}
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
  upcoming: UpcomingDividend[];
  upcomingLoading: boolean;
};

export const AnalyticsScreen: React.FC<Props> = ({
  data,
  demo,
  income,
  incomeLoading,
  upcoming,
  upcomingLoading,
}) => {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const donutSize = Math.max(Math.min(width - 96, 220), 120);
  const [view, setView] = useState<View3>('positions');
  const [picked, setPicked] = useState<number | null>(null);

  const sorted = useMemo(
    () => [...data.positions].sort((a, b) => b.totalValue - a.totalValue),
    [data.positions],
  );

  const positionSlices: Slice[] = useMemo(() => {
    const head = sorted.slice(0, 6);
    const tail = sorted.slice(6).reduce((acc, p) => acc + p.totalValue, 0);
    const base = head.map((p, i) => ({
      label: isCashPosition(p.figi, p.ticker, p.name) ? 'Рубли' : p.ticker,
      value: p.totalValue,
      color: PALETTE[i % PALETTE.length],
    }));
    return tail > 0 ? [...base, { label: 'Прочее', value: tail, color: C.grey }] : base;
  }, [sorted]);

  const sectorSlices: Slice[] = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of data.positions) {
      if (p.totalValue <= 0) continue;
      const k = sectorName(p.sector);
      map.set(k, (map.get(k) ?? 0) + p.totalValue);
    }
    return [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([label, value], i) => ({ label, value, color: PALETTE[i % PALETTE.length] }));
  }, [data.positions]);

  const incomeSlices: Slice[] = useMemo(() => {
    if (!income) return [];
    return [
      { label: 'Дивиденды', value: income.dividends, color: C.green },
      { label: 'Купоны', value: income.coupons, color: C.accent },
    ].filter((x) => x.value > 0);
  }, [income]);

  const slices = view === 'positions' ? positionSlices : view === 'sectors' ? sectorSlices : incomeSlices;
  const sliceTotal = slices.reduce((acc, x) => acc + x.value, 0);
  const sel = picked !== null ? slices[picked] : null;

  // Денежный остаток не является инвестицией: его нулевая доходность не должна
  // выигрывать в «Лучшая позиция» или проигрывать в «Худшая».
  const rated = useMemo(
    () =>
      sorted.filter(
        (p) =>
          p.invested > 0 &&
          p.quantity > 0 &&
          !isCashPosition(p.figi, p.ticker, p.name) &&
          !/CURRENCY/i.test(p.type),
      ),
    [sorted],
  );
  const best = rated.reduce<Position | null>((acc, p) => (!acc || p.yieldPercent > acc.yieldPercent ? p : acc), null);
  const worst = rated.reduce<Position | null>((acc, p) => (!acc || p.yieldPercent < acc.yieldPercent ? p : acc), null);
  const investValue = data.positions.reduce((acc, p) => acc + p.invested, 0);
  const winnerColor = data.totalYield >= 0 ? C.green : C.red;

  const now = Date.now();
  const soonCut = now + 14 * 24 * 60 * 60 * 1000;

  return (
    <ScrollView contentContainerStyle={[s.page, { paddingBottom: 28 + insets.bottom }]}>
      <View style={s.statRow}>
        <View style={[s.card, s.statCard]}>
          <Text style={s.statLabel}>Прибыль</Text>
          <Text style={[s.statValue, { color: winnerColor }]} numberOfLines={1} adjustsFontSizeToFit>
            {money(data.totalYield, 0, data.currency)}
          </Text>
        </View>
        <View style={[s.card, s.statCard]}>
          <Text style={s.statLabel}>Вложено</Text>
          <Text style={s.statValue} numberOfLines={1} adjustsFontSizeToFit>
            {money(investValue, 0, data.currency)}
          </Text>
        </View>
      </View>

      <View style={s.periodRow}>
        {VIEWS.map((x) => (
          <Pressable
            key={x.v}
            onPress={() => {
              setView(x.v);
              setPicked(null);
            }}
            style={[s.periodBtn, view === x.v && s.periodBtnActive]}
            accessibilityRole="button"
          >
            <Text style={[s.periodText, view === x.v && s.periodTextActive]}>{x.label}</Text>
          </Pressable>
        ))}
      </View>

      {(view === 'positions' || view === 'sectors' || (view === 'income' && income && slices.length > 0)) && (
        <View style={[s.card, s.donutCard, { marginTop: 12 }]}>
          <View style={{ width: donutSize, height: donutSize, alignItems: 'center', justifyContent: 'center' }}>
            <Donut data={slices} size={donutSize} />
            <View style={{ position: 'absolute', alignItems: 'center', paddingHorizontal: 30 }}>
              <Text style={{ color: C.dim, fontSize: 12 }} numberOfLines={1}>
                {sel ? sel.label : 'Всего'}
              </Text>
              <Text style={{ color: C.text, fontSize: 16, fontWeight: '800' }} numberOfLines={1} adjustsFontSizeToFit>
                {sel ? money(sel.value, 0, data.currency) : money(sliceTotal, 0, data.currency)}
              </Text>
              {sel && sliceTotal > 0 && (
                <Text style={{ color: C.dim, fontSize: 12 }}>{fmt((sel.value / sliceTotal) * 100, 1)}%</Text>
              )}
            </View>
          </View>

          <View style={s.legend}>
            {slices.map((sl, i) => (
              <Pressable key={`${sl.label}-${i}`} style={s.legendRow} onPress={() => setPicked(picked === i ? null : i)}>
                <View style={[s.dot, { backgroundColor: sl.color }]} />
                <Text style={[s.legendLabel, picked === i && { color: C.accent }]} numberOfLines={1}>
                  {sl.label}
                </Text>
                <Text style={s.legendValue}>
                  {money(sl.value, 0, data.currency)} · {sliceTotal > 0 ? fmt((sl.value / sliceTotal) * 100, 1) : '0'}%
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
          ) : incomeLoading && !income ? (
            <ActivityIndicator color={C.accent} />
          ) : !income ? (
            <Text style={s.emptyHint}>Доход не загрузился</Text>
          ) : (
            <>
              <Text style={s.statLabel}>За последние 12 месяцев</Text>
              <View style={s.infoRow}>
                <Text style={s.infoKey}>Дивиденды</Text>
                <Text style={[s.infoVal, { color: C.green }]}>{money(income.dividends, 0, 'RUB')}</Text>
              </View>
              <View style={s.infoRow}>
                <Text style={s.infoKey}>Купоны</Text>
                <Text style={[s.infoVal, { color: C.accent }]}>{money(income.coupons, 0, 'RUB')}</Text>
              </View>
              <View style={s.infoRow}>
                <Text style={s.infoKey}>Налоги удержано</Text>
                <Text style={[s.infoVal, { color: C.red }]}>−{money(income.taxes, 0, 'RUB')}</Text>
              </View>
              <View style={s.infoRow}>
                <Text style={s.infoKey}>Дивиденды + купоны (до налогов)</Text>
                <Text style={s.infoVal}>
                  {money(income.dividends + income.coupons, 0, 'RUB')}
                </Text>
              </View>
            </>
          )}
        </View>
      )}

      {view === 'calendar' && (
        <View style={{ marginTop: 12 }}>
          <Text style={s.sectionTitle}>Дивиденды по вашим акциям</Text>
          {demo ? (
            <View style={s.card}>
              <Text style={s.emptyHint}>Календарь доступен после подключения токена</Text>
            </View>
          ) : upcomingLoading && upcoming.length === 0 ? (
            <View style={s.card}>
              <ActivityIndicator color={C.accent} />
            </View>
          ) : upcoming.length === 0 ? (
            <View style={s.card}>
              <Text style={s.emptyHint}>
                В ближайший год по вашим акциям выплат в данных API не найдено
              </Text>
            </View>
          ) : (
            upcoming.map((d, i) => {
              const soon = d.t <= soonCut;
              const days = Math.max(0, Math.ceil((d.t - now) / (24 * 60 * 60 * 1000)));
              return (
                <View key={`${d.figi}-${d.t}-${i}`} style={[s.card, soon && { borderColor: C.accent }]}>
                  <View style={s.bestRow}>
                    <Text style={s.bestName} numberOfLines={1}>
                      {d.ticker} · {d.name}
                    </Text>
                    {soon && <Text style={{ color: C.accent, fontWeight: '800', fontSize: 12 }}>скоро</Text>}
                  </View>
                  <View style={s.infoRow}>
                    <Text style={s.infoKey}>{dmy(d.t)} · через {days} дн.</Text>
                    <Text style={s.infoVal}>
                      {money(d.total, 2, d.currency)} ({fmt(d.quantity, 0)} шт × {money(d.perShare, 2, d.currency)})
                    </Text>
                  </View>
                </View>
              );
            })
          )}
          <Text style={s.footer}>
            Даты и суммы по данным API Т-Инвестиций. Налог на дивиденды удерживается брокером.
          </Text>
        </View>
      )}

      {view === 'positions' && (
        <>
          <View style={s.sectionHead}>
            <Text style={s.sectionTitle}>Лучшая и худшая</Text>
          </View>
          <PositionCard title="Лучшая позиция" item={best} />
          <PositionCard title="Худшая позиция" item={worst} />
          {!best && (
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
// 12. src/screens/SettingsScreen.tsx
// ============================================================================
// Экран «Настройки»: токен, данные, внешний вид, порядок вкладок, документы
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { AccentKey, ChartPeriod, Prefs, Tab, TextSize, ThemeMode } from '../types';
import { C, ACCENTS } from '../theme';
import { s } from '../styles';
import { dateTime, fmt } from '../utils/format';
import { Dialog, LegalModal, type DialogButton } from '../components/Dialog';
import { PRIVACY_TEXT, PRIVACY_TITLE, SUPPORT_EMAIL, TERMS_TEXT, TERMS_TITLE } from '../legal';

const TAB_LABELS: Record<Tab, string> = {
  portfolio: 'Позиции',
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

const PERIOD_OPTIONS: Array<{ v: ChartPeriod; label: string }> = [
  { v: 7, label: '7 д' },
  { v: 30, label: '30 д' },
  { v: 90, label: '90 д' },
];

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
  { v: 'green', label: 'Зелёный' },
  { v: 'blue', label: 'Синий' },
  { v: 'purple', label: 'Фиолетовый' },
  { v: 'red', label: 'Красный' },
  { v: 'orange', label: 'Оранжевый' },
  { v: 'teal', label: 'Бирюзовый' },
  { v: 'pink', label: 'Розовый' },
];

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
}) => {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(token);
  const [visible, setVisible] = useState(false);
  const [checking, setChecking] = useState(false);
  const [dlg, setDlg] = useState<DialogState>(null);
  const [legal, setLegal] = useState<'privacy' | 'terms' | null>(null);

  useEffect(() => setDraft(token), [token]);

  const trimmed = draft.trim();
  const canSave = trimmed.length >= 20 && !busy;

  const isPreset = HIDE_OPTIONS.some((o) => o.v === prefs.hideBelow && o.v !== CUSTOM);
  const hideValue = isPreset ? prefs.hideBelow : CUSTOM;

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
          placeholderTextColor="#5A6472"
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
          {busy ? <ActivityIndicator color="#0B0E11" /> : <Text style={s.btnPrimaryText}>Сохранить и загрузить</Text>}
        </Pressable>

        <Pressable style={[s.btn, s.btnGhost, !token && s.btnDisabled]} onPress={handleClear} disabled={!token}>
          <Text style={[s.btnGhostText, !token && { color: C.dim }]}>Удалить токен</Text>
        </Pressable>

        <Pressable style={[s.btn, s.btnGhost]} onPress={onDemo} disabled={demo}>
          <Text style={[s.btnGhostText, demo && { color: C.dim }]}>
            {demo ? 'Демо-режим включён' : 'Включить демо-режим'}
          </Text>
        </Pressable>
      </View>

      <Text style={s.sectionTitle}>Данные</Text>
      <View style={s.card}>
        <Text style={s.inputLabel}>Период графика по умолчанию</Text>
        <Chips options={PERIOD_OPTIONS} value={prefs.defaultPeriod} onChange={(v) => onPrefs({ defaultPeriod: v })} />

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Скрывать позиции дешевле</Text>
        <Chips
          options={HIDE_OPTIONS}
          value={hideValue}
          onChange={(v) => {
            if (v === CUSTOM) onPrefs({ hideBelow: isPreset ? 2000 : prefs.hideBelow });
            else onPrefs({ hideBelow: v });
          }}
        />
        {!isPreset && (
          <View style={{ marginTop: 10 }}>
            <Text style={s.inputLabel}>Сумма в ₽</Text>
            <TextInput
              style={s.input}
              keyboardType="number-pad"
              value={prefs.hideBelow ? String(prefs.hideBelow) : ''}
              onChangeText={(t) => onPrefs({ hideBelow: Number(t.replace(/\D/g, '')) || 0 })}
              placeholder="например, 3000"
              placeholderTextColor="#5A6472"
            />
          </View>
        )}

        <View style={{ height: 8 }} />
        <SwitchRow label="Показывать заблокированные" value={prefs.showBlocked} onChange={(v) => onPrefs({ showBlocked: v })} />
        <SwitchRow label="Обновлять при открытии" value={prefs.refreshOnOpen} onChange={(v) => onPrefs({ refreshOnOpen: v })} />
        <SwitchRow label="Автообновление раз в минуту" value={prefs.autoRefresh} onChange={(v) => onPrefs({ autoRefresh: v })} />
      </View>

      <Text style={s.sectionTitle}>Внешний вид</Text>
      <View style={s.card}>
        <Text style={s.inputLabel}>Тема</Text>
        <Chips options={THEME_OPTIONS} value={prefs.themeMode} onChange={(v) => onPrefs({ themeMode: v })} />

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Акцентный цвет</Text>
        <Chips options={ACCENT_OPTIONS} value={prefs.accent} onChange={(v) => onPrefs({ accent: v })} />
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          {Object.values(ACCENTS).map((c) => (
            <View key={c} style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: c }} />
          ))}
        </View>

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Размер текста</Text>
        <Chips options={TEXT_OPTIONS} value={prefs.textSize} onChange={(v) => onPrefs({ textSize: v })} />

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
// 13. App.tsx
// ============================================================================
// Корневой файл приложения: состояние, загрузка, настройки, вкладки
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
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
  type IncomeSummary,
  type UpcomingDividend,
} from './src/api/client';
import { getMockPortfolio } from './src/api/mock';
import { DEFAULT_PREFS, loadPrefs, loadToken, removeToken, savePrefs, saveToken } from './src/api/storage';
import type { ChartPeriod, HistoryResult, Portfolio, Prefs, Tab } from './src/types';
import { ACCENTS, C } from './src/theme';
import { applyTheme, s } from './src/styles';
import { PortfolioScreen } from './src/screens/PortfolioScreen';
import { AnalyticsScreen } from './src/screens/AnalyticsScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';

const APP_VERSION = '1.2.0';
const REFRESH_THROTTLE_MS = 10000;
const AUTO_REFRESH_MS = 60000;

const TABS_DEF: Array<{ key: Tab; label: string; icon: string }> = [
  { key: 'portfolio', label: 'Позиции', icon: '\u25A0' },
  { key: 'analytics', label: 'Аналитика', icon: '\u25D4' },
  { key: 'settings', label: 'Настройки', icon: '\u2699' },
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
  const [tab, setTab] = useState<Tab>('portfolio');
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
  const [period, setPeriod] = useState<ChartPeriod>(DEFAULT_PREFS.defaultPeriod);
  const [history, setHistory] = useState<HistoryResult | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [income, setIncome] = useState<IncomeSummary | null>(null);
  const [incomeLoading, setIncomeLoading] = useState(false);
  const [upcoming, setUpcoming] = useState<UpcomingDividend[]>([]);
  const [upcomingLoading, setUpcomingLoading] = useState(false);

  // Тема: тёмная/светлая/системная/стекло, акцент, размер текста — до отрисовки экранов
  const glass = prefs.themeMode === 'glass';
  const dark =
    prefs.themeMode === 'dark' || glass || (prefs.themeMode === 'system' && scheme !== 'light');
  // Apply theme on every render with the current values. useMemo is for cached
  // computations, not for side effects that mutate the shared C/s objects.
  applyTheme(dark, ACCENTS[prefs.accent] ?? ACCENTS.gold, TEXT_SCALE[prefs.textSize] ?? 1, glass);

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
      return;
    }

    try {
      const portfolio = await fetchPortfolio(current);
      if (!alive.current || id !== requestId.current) return;
      setData(portfolio);
      setDemo(false);
      setNeedsLoad(false);
      setFromCache(false);
      lastFetch.current = { token: current, at: Date.now() };
      setError(null);
      setUpdatedAt(Date.now());
      setAccountName(portfolio.accountName);
    } catch (e) {
      if (!alive.current || id !== requestId.current) return;
      setError(`Не удалось обновить портфель: ${describeError(e)}`);
      if (e instanceof ApiError && e.isAuth && !opts.silent) {
        setTab('settings');
      }
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [p, stored] = await Promise.all([loadPrefs(), loadToken()]);
      if (cancelled) return;
      setPrefs(p);
      setPeriod(p.defaultPeriod);
      setToken(stored);
      if (stored && !p.refreshOnOpen) {
        setDemo(false);
        setData(EMPTY_PORTFOLIO);
        setNeedsLoad(true);
      } else {
        await load(stored, { silent: true });
      }
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  // Автообновление: раз в минуту и при возвращении в приложение
  useEffect(() => {
    if (demo || !token || !prefs.autoRefresh) return;
    const id = setInterval(() => {
      if (AppState.currentState === 'active') void load(token, { silent: true });
    }, AUTO_REFRESH_MS);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active' && prefs.refreshOnOpen) void load(token, { silent: true });
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [demo, token, prefs.autoRefresh, prefs.refreshOnOpen, load]);

  const updates = Updates.useUpdates();
  useEffect(() => {
    if (!__DEV__ && updates.isUpdatePending) void Updates.reloadAsync();
  }, [updates.isUpdatePending]);

  // Пересчитываем историю/доход только когда меняется состав портфеля, а не цены:
  // объект data обновляется каждую минуту, и старые зависимости запускали десятки
  // лишних запросов к API каждые 60 секунд.
  const accountId = data.accountId;
  const holdingsKey = useMemo(
    () => data.positions.map((p) => `${p.figi}:${p.quantity}`).join('|'),
    [data.positions],
  );
  const positionsRef = useRef(data.positions);
  positionsRef.current = data.positions;

  // График по операциям: при смене состава, периода или токена
  useEffect(() => {
    if (demo || !token || !accountId || accountId === 'DEMO') {
      setHistory(null);
      setHistoryLoading(false);
      return;
    }
    let cancelled = false;
    setHistory(null); // иначе старый график виден с новой подписью периода
    setHistoryLoading(true);
    fetchPortfolioHistory(token, accountId, positionsRef.current, period)
      .then((res) => {
        if (!cancelled) setHistory(res);
      })
      .catch(() => {
        if (!cancelled) setHistory(null);
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [demo, token, accountId, holdingsKey, period]);

  // Доход за год и календарь дивидендов по акциям
  useEffect(() => {
    if (demo || !token || !accountId || accountId === 'DEMO') {
      setIncome(null);
      setUpcoming([]);
      setIncomeLoading(false);
      setUpcomingLoading(false);
      return;
    }
    let cancelled = false;
    setIncomeLoading(true);
    setUpcomingLoading(true);
    fetchIncome(token, accountId)
      .then((r) => {
        if (!cancelled) setIncome(r);
      })
      .catch(() => {
        if (!cancelled) setIncome(null);
      })
      .finally(() => {
        if (!cancelled) setIncomeLoading(false);
      });
    fetchUpcomingDividends(token, positionsRef.current)
      .then((r) => {
        if (!cancelled) setUpcoming(r);
      })
      .catch(() => {
        if (!cancelled) setUpcoming([]);
      })
      .finally(() => {
        if (!cancelled) setUpcomingLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [demo, token, accountId, holdingsKey]);

  useEffect(() => {
    setPeriod(prefs.defaultPeriod);
  }, [prefs.defaultPeriod]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      // Ручное обновление должно игнорировать 10-секундный тrottle автообновления.
      await load(token, { silent: true, force: true });
    } finally {
      setRefreshing(false);
    }
  }, [load, token]);

  const onSave = useCallback(
    async (value: string) => {
      const clean = value.trim();
      setBusy(true);
      try {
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
      if (!res.account) {
        return { title: 'Токен рабочий', message: `Счетов найдено: ${res.accounts}, но все они закрыты или без доступа.` };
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
    requestId.current++;
    lastFetch.current = null;
    setFromCache(false);
    setNeedsLoad(false);
    setToken('');
    setData(getMockPortfolio());
    setDemo(true);
    setError(null);
    setUpdatedAt(null);
    setAccountName('');
  }, []);

  const onDemo = useCallback(() => {
    // Инвалидируем запрос в полёте, иначе он вернёт demo=false и затрёт выбор демо.
    requestId.current++;
    lastFetch.current = null;
    setData(getMockPortfolio());
    setDemo(true);
    setNeedsLoad(false);
    setError(null);
    setUpdatedAt(null);
    setAccountName('');
  }, []);

  const updatePrefs = useCallback((patch: Partial<Prefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      void savePrefs(next);
      return next;
    });
  }, []);

  const resetPrefs = useCallback(() => {
    setPrefs(DEFAULT_PREFS);
    void savePrefs(DEFAULT_PREFS);
  }, []);

  const onClearCache = useCallback(async () => {
    await clearDictionaries();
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

  const tabs = prefs.tabOrder
    .map((k) => TABS_DEF.find((t) => t.key === k))
    .filter((t): t is (typeof TABS_DEF)[number] => Boolean(t));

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
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />

      <SafeAreaView edges={['top']} style={s.topSafe}>
        <View style={s.header}>
          <View style={s.logoMark} />
          <Text style={s.logo}>True Yieldi</Text>
          <View style={{ flex: 1 }} />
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
              {demo ? 'демо' : refreshing ? 'обновляем…' : 'live · обновить'}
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
            history={history}
            historyLoading={historyLoading}
            period={period}
            onPeriodChange={setPeriod}
            showBlocked={prefs.showBlocked}
            hideBelow={prefs.hideBelow}
            needsLoad={needsLoad}
            onRefresh={onRefresh}
            onReconnect={() => setTab('settings')}
          />
        )}
        {tab === 'analytics' && (
          <AnalyticsScreen
            data={data}
            demo={demo}
            income={income}
            incomeLoading={incomeLoading}
            upcoming={upcoming}
            upcomingLoading={upcomingLoading}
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
                <Text style={[s.tabIcon, active && { color: C.accent }]}>{item.icon}</Text>
                <Text style={[s.tabLabel, active && { color: C.accent }]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </SafeAreaView>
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
// 14. index.ts
// ============================================================================
// Точка входа приложения: регистрируем корневой компонент
import { registerRootComponent } from 'expo';

import App from './App';

registerRootComponent(App);

// ============================================================================
// 15. src/api/crypto.ts
// ============================================================================
// Криптовалюты: котировки и графики из CoinGecko (без ключа), кэш 60 секунд.
import axios from 'axios';

export type CoinId = 'bitcoin' | 'ethereum';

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

// stale = true: сеть недоступна, показываем последнее успешное значение
export interface Cached<T> {
  data: T;
  stale: boolean;
}

const BASE = 'https://api.coingecko.com/api/v3';
const TTL_MS = 60_000;
const TIMEOUT = 15_000;

interface Entry {
  at: number;
  value: unknown;
}
const cache = new Map<string, Entry>();

const cached = async <T>(key: string, fetcher: () => Promise<T>): Promise<Cached<T>> => {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return { data: hit.value as T, stale: false };
  try {
    const value = await fetcher();
    cache.set(key, { at: Date.now(), value });
    return { data: value, stale: false };
  } catch (e) {
    if (hit) return { data: hit.value as T, stale: true };
    throw e;
  }
};

export const fetchCoinQuotes = (): Promise<Cached<CoinQuote[]>> =>
  cached('quotes', async () => {
    const url = `${BASE}/simple/price?ids=bitcoin,ethereum&vs_currencies=rub,usd&include_24hr_change=true`;
    const { data } = await axios.get<Record<string, Record<string, number>>>(url, { timeout: TIMEOUT });
    return (['bitcoin', 'ethereum'] as CoinId[]).map((id) => ({
      id,
      rub: Number(data[id]?.rub) || 0,
      usd: Number(data[id]?.usd) || 0,
      change24h: Number(data[id]?.rub_24h_change) || 0,
    }));
  });

export const fetchCoinChart = (id: CoinId, days: 7 | 30 | 90): Promise<Cached<CoinChartPoint[]>> =>
  cached(`chart:${id}:${days}`, async () => {
    const url = `${BASE}/coins/${id}/market_chart?vs_currency=rub&days=${days}`;
    const { data } = await axios.get<{ prices?: Array<[number, number]> }>(url, { timeout: TIMEOUT });
    return (data.prices ?? []).map(([t, price]) => ({ t, price }));
  });

// ============================================================================
// 16. src/components/Crypto.tsx
// ============================================================================
// Блок «Криптовалюты» на экране «Аналитика»: BTC и ETH в ₽ и $, график 7/30/90 дней
import React, { useEffect, useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';

import {
  type Cached,
  type CoinChartPoint,
  type CoinId,
  type CoinQuote,
  fetchCoinChart,
  fetchCoinQuotes,
} from '../api/crypto';
import { C } from '../theme';
import { s } from '../styles';
import { money, signedPct } from '../utils/format';
import { Pill, Sparkline } from './ui';

const DAY_MS = 24 * 60 * 60 * 1000;
const NAMES: Record<CoinId, string> = { bitcoin: 'Bitcoin · BTC', ethereum: 'Ethereum · ETH' };
const DAY_OPTIONS: Array<7 | 30 | 90> = [7, 30, 90];

// Изменение цены за последние ms миллисекунд по точкам графика
const changeSince = (pts: CoinChartPoint[], ms: number): number | null => {
  if (pts.length < 2) return null;
  const last = pts[pts.length - 1];
  const base = pts.find((p) => p.t >= last.t - ms) ?? pts[0];
  return base.price > 0 ? (last.price / base.price - 1) * 100 : null;
};

export const CryptoSection: React.FC = () => {
  const { width } = useWindowDimensions();
  const [quotes, setQuotes] = useState<Cached<CoinQuote[]> | null>(null);
  const [quotesError, setQuotesError] = useState(false);
  const [coin, setCoin] = useState<CoinId>('bitcoin');
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [chart, setChart] = useState<Cached<CoinChartPoint[]> | null>(null);
  const [chartError, setChartError] = useState(false);

  // Котировки: сразу и затем каждые 60 секунд (кэш в fetchCoinQuotes тоже на 60 секунд)
  useEffect(() => {
    let cancelled = false;
    const run = () => {
      fetchCoinQuotes()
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
  }, []);

  // График выбранной монеты и периода
  useEffect(() => {
    let cancelled = false;
    setChart(null);
    setChartError(false);
    fetchCoinChart(coin, days)
      .then((r) => {
        if (!cancelled) setChart(r);
      })
      .catch(() => {
        if (!cancelled) setChartError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [coin, days]);

  const change7 = chart ? changeSince(chart.data, days * DAY_MS) : null;

  return (
    <>
      <Text style={s.sectionTitle}>Криптовалюты</Text>
      <Text style={s.hint}>
        Курсы справочные, источник CoinGecko. Криптовалюты — высокорискованный актив, возможна полная потеря вложенных средств. Это не инвестиционная рекомендация.
      </Text>

      {!quotes && !quotesError && <Text style={s.hint}>Загружаем котировки…</Text>}
      {!quotes && quotesError && (
        <Text style={s.hint}>Не удалось загрузить котировки CoinGecko</Text>
      )}

      {quotes && (
        <>
          {quotes.stale && (
            <Text style={s.hint}>Данные устарели: последнее обновление не удалось</Text>
          )}
          <View style={s.statRow}>
            {quotes.data.map((q) => {
              const on = q.id === coin;
              return (
                <Pressable
                  key={q.id}
                  onPress={() => setCoin(q.id)}
                  style={[s.card, s.statCard, on && { borderColor: C.accent }]}
                  accessibilityRole="button"
                >
                  <Text style={s.statLabel}>{NAMES[q.id]}</Text>
                  <Text style={s.statValue} numberOfLines={1} adjustsFontSizeToFit>
                    {money(q.rub, 0, 'RUB')}
                  </Text>
                  <Text style={[s.statHint, { marginTop: 4 }]}>{money(q.usd, 2, 'USD')}</Text>
                  <View style={{ marginTop: 8, alignSelf: 'flex-start' }}>
                    <Pill value={q.change24h} />
                  </View>
                </Pressable>
              );
            })}
          </View>
        </>
      )}

      <View style={s.chartCard}>
        {chartError && !chart ? (
          <Text style={s.emptyHint}>График не загрузился</Text>
        ) : !chart ? (
          <Text style={s.emptyHint}>Загружаем график…</Text>
        ) : chart.data.length > 1 ? (
          <Sparkline
            data={chart.data.map((p) => p.price)}
            width={Math.max(width - 64, 100)}
            height={130}
          />
        ) : (
          <Text style={s.emptyHint}>Нет данных за период</Text>
        )}

        <View style={s.chartAxis}>
          <Text style={s.axisText}>
            {NAMES[coin]} · {days} дней
            {chart?.stale ? ' · данные устарели' : ''}
          </Text>
          <Text style={[s.axisText, { color: change7 === null ? C.dim : change7 >= 0 ? C.green : C.red }]}>
            за {days} дней: {change7 === null ? '—' : signedPct(change7)}
          </Text>
        </View>

        <View style={s.periodRow}>
          {DAY_OPTIONS.map((d) => (
            <Pressable
              key={d}
              onPress={() => setDays(d)}
              style={[s.periodBtn, days === d && s.periodBtnActive]}
              accessibilityRole="button"
            >
              <Text style={[s.periodText, days === d && s.periodTextActive]}>{d} д</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </>
  );
};

// ============================================================================
// 17. src/screens/PositionDetail.tsx
// ============================================================================
// Детали позиции: график с подписями, доход (дивиденды или купоны), операции
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  fetchBondCoupons,
  fetchDividends,
  fetchPositionDetail,
  type PayoutItem,
  type PositionDetailData,
} from '../api/client';
import type { ChartPeriod, Position } from '../types';
import { C } from '../theme';
import { fmt, money, signedPct } from '../utils/format';
import { instrumentLabel } from '../utils/instruments';
import { Pill, Sparkline } from '../components/ui';
import { s } from '../styles';

const PERIODS: ChartPeriod[] = [7, 30, 90];
const DAY = 24 * 60 * 60 * 1000;
const NDFL = 0.13;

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
  // Даты выплат из API — календарные (UTC), показываем их без сдвига пояса.
  return `${p(d.getUTCDate())}.${p(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`;
};

type Tab = 'price' | 'income' | 'ops';

type Props = {
  token: string;
  accountId: string;
  position: Position;
  demo: boolean;
  currency: string;
  onBack: () => void;
};

export const PositionDetail: React.FC<Props> = ({ token, accountId, position, demo, currency, onBack }) => {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('price');
  const [period, setPeriod] = useState<ChartPeriod>(30);
  const [detail, setDetail] = useState<PositionDetailData | null>(null);
  const [payouts, setPayouts] = useState<PayoutItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  // Экран деталей не является навигационным, поэтому системная «назад» на Android
  // должна возвращать к списку позиций, а не закрывать приложение.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);

  const isBond = /bond/i.test(position.type);
  const isShare = /share/i.test(position.type);
  const cur = position.currency || currency;
  const digits = position.quantity % 1 === 0 ? 0 : 2;
  const avg = position.quantity > 0 ? position.invested / position.quantity : 0;
  const up = position.yieldProfit >= 0;

  // График и операции
  useEffect(() => {
    if (demo || !accountId) return;
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    fetchPositionDetail(token, accountId, position.figi, period, position.currentPrice)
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
  }, [token, accountId, position.figi, position.currentPrice, period, demo]);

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

  // Выплаты за последние 12 месяцев (факт) и в ближайший год (план)
  const now = Date.now();
  const paidYear = (payouts ?? []).filter((x) => x.t <= now && x.t >= now - 365 * DAY);
  const plannedYear = (payouts ?? []).filter((x) => x.t > now && x.t <= now + 365 * DAY);
  // API возвращает дивиденд/купон НА ОДНУ бумагу. Доходность от этого не меняется,
  // а денежные итоги нужно умножить на количество бумаг в позиции.
  const paidPerShare = paidYear.reduce((a, x) => a + x.amount, 0);
  const plannedPerShare = plannedYear.reduce((a, x) => a + x.amount, 0);
  const paidSum = paidPerShare * position.quantity;
  const plannedSum = plannedPerShare * position.quantity;
  const yieldPct = position.currentPrice > 0 ? (paidPerShare / position.currentPrice) * 100 : 0;
  const plannedYieldPct = position.currentPrice > 0 ? (plannedPerShare / position.currentPrice) * 100 : 0;

  const tabBtn = (k: Tab, label: string) => (
    <Pressable
      key={k}
      onPress={() => setTab(k)}
      style={[s.periodBtn, tab === k && s.periodBtnActive]}
      accessibilityRole="button"
    >
      <Text style={[s.periodText, tab === k && s.periodTextActive]}>{label}</Text>
    </Pressable>
  );

  return (
    <ScrollView contentContainerStyle={[s.page, { paddingBottom: 28 + insets.bottom }]}>
      <Pressable onPress={onBack} hitSlop={12} style={{ paddingVertical: 10 }} accessibilityRole="button">
        <Text style={[s.eye, { fontSize: 14 }]}>← К позициям</Text>
      </Pressable>

      <View style={[s.rowTop, { marginBottom: 6 }]}>
        <View style={s.tickerBadge}>
          <Text style={s.tickerText} numberOfLines={1}>
            {position.ticker.slice(0, 4)}
          </Text>
        </View>
        <View style={s.rowMiddle}>
          <Text style={s.rowName}>{position.name}</Text>
          <Text style={s.rowSub}>
            {position.ticker} · {instrumentLabel(position.type)} · лот {position.lot}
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
          {money(position.yieldProfit, 2, cur)} · всего, с покупки
        </Text>
      </View>

      <View style={s.periodRow}>
        {tabBtn('price', 'Цена')}
        {tabBtn('income', isBond ? 'Купоны' : isShare ? 'Дивиденды' : 'Доход')}
        {tabBtn('ops', 'Операции')}
      </View>

      {tab === 'price' && (
        <>
          <View style={[s.chartCard, { marginTop: 12 }]}>
            <Text style={{ color: chgRub >= 0 ? C.green : C.red, fontSize: 14, fontWeight: '800' }}>
              за {period} дней: {chgRub >= 0 ? '+' : ''}
              {money(chgRub, 2, cur)} ({signedPct(chgPct)})
            </Text>
            <Text style={s.axisText}>
              {first > 0 ? `от ${money(first, 2, cur)} до ${money(last, 2, cur)} · цена закрытия` : 'Цена закрытия по дням'}
            </Text>
            <View style={{ marginTop: 8 }}>
              {demo ? (
                <Text style={s.emptyHint}>График доступен после подключения токена</Text>
              ) : loading && !detail ? (
                <ActivityIndicator color={C.accent} />
              ) : failed || !detail ? (
                <Text style={s.emptyHint}>Не удалось загрузить свечи</Text>
              ) : detail.closes.length > 1 ? (
                <Sparkline data={detail.closes.map((c) => c.price)} width={Math.max(width - 64, 100)} height={130} />
              ) : (
                <Text style={s.emptyHint}>Нет свечей за период</Text>
              )}
            </View>
            <View style={s.periodRow}>
              {PERIODS.map((p) => (
                <Pressable
                  key={p}
                  onPress={() => setPeriod(p)}
                  style={[s.periodBtn, period === p && s.periodBtnActive]}
                  accessibilityRole="button"
                >
                  <Text style={[s.periodText, period === p && s.periodTextActive]}>{p} д</Text>
                </Pressable>
              ))}
            </View>
          </View>

          <Text style={s.sectionTitle}>Позиция</Text>
          <View style={s.card}>
            <View style={s.infoRow}>
              <Text style={s.infoKey}>Количество</Text>
              <Text style={s.infoVal}>{fmt(position.quantity, digits)} шт</Text>
            </View>
            <View style={s.infoRow}>
              <Text style={s.infoKey}>Средняя цена покупки</Text>
              <Text style={s.infoVal}>{money(avg, 2, cur)}</Text>
            </View>
            <View style={s.infoRow}>
              <Text style={s.infoKey}>Вложено</Text>
              <Text style={s.infoVal}>{money(position.invested, 0, cur)}</Text>
            </View>
            <View style={s.infoRow}>
              <Text style={s.infoKey}>Стоимость сейчас</Text>
              <Text style={s.infoVal}>{money(position.totalValue, 0, cur)}</Text>
            </View>
            <View style={s.infoRow}>
              <Text style={s.infoKey}>Прибыль (₽ и %)</Text>
              <Text style={[s.infoVal, { color: up ? C.green : C.red }]}>
                {up ? '+' : ''}
                {money(position.yieldProfit, 0, cur)} · {signedPct(position.yieldPercent)}
              </Text>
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
                  <Text style={s.infoVal}>{money(paidSum, 2, cur)}</Text>
                </View>
                <View style={s.infoRow}>
                  <Text style={s.infoKey}>Доходность за 12 мес.</Text>
                  <Text style={s.infoVal}>{fmt(yieldPct, 2)}%</Text>
                </View>
                <View style={s.infoRow}>
                  <Text style={s.infoKey}>Запланировано на год</Text>
                  <Text style={s.infoVal}>
                    {money(plannedSum, 2, cur)} · {fmt(plannedYieldPct, 2)}%
                  </Text>
                </View>
                <View style={s.infoRow}>
                  <Text style={s.infoKey}>После налога 13% (ориентировочно)</Text>
                  <Text style={s.infoVal}>{money(paidSum * (1 - NDFL), 2, cur)}</Text>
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
                Налог удерживается брокером. Сумма после налога — ориентировочный расчёт по ставке 13%.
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
                    {money(o.payment, 2, o.currency)}
                  </Text>
                </View>
              ))
            )}
          </View>
        </>
      )}
    </ScrollView>
  );
};

// ============================================================================
// 18. src/components/Dialog.tsx
// ============================================================================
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
  <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <Pressable
      style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 24 }}
      onPress={onClose}
    >
      <Pressable
        onPress={() => undefined}
        style={{
          backgroundColor: C.card,
          borderRadius: 18,
          padding: 18,
          borderWidth: 1,
          borderColor: C.line,
        }}
      >
        <Text style={{ color: C.text, fontSize: 17, fontWeight: '800', marginBottom: 6 }}>{title}</Text>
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
              <Text style={{ color: b.destructive ? C.red : C.text, fontWeight: '700' }}>{b.text}</Text>
            </Pressable>
          ))}
        </View>
      </Pressable>
    </Pressable>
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
        <Text style={{ color: C.text, fontSize: 18, fontWeight: '800', flex: 1 }}>{title}</Text>
        <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button">
          <Text style={{ color: C.accent, fontWeight: '700' }}>Закрыть</Text>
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
// 19. src/legal.ts
// ============================================================================
// Тексты документов приложения. Перед публикацией их должен проверить юрист.
export const SUPPORT_EMAIL = 'support@example.com'; // TODO: заменить на настоящий адрес

export const PRIVACY_TITLE = 'Политика конфиденциальности';
export const PRIVACY_TEXT: string[] = [
  'Дата вступления в силу: 06.12.2026.',
  '1. Приложение True Yieldi работает на вашем устройстве. Разработчик не имеет собственного сервера для хранения ваших данных и не собирает персональные данные.',
  '2. Read-only токен Т-Инвестиций и настройки хранятся на устройстве. Токен находится в защищённом хранилище Android и не выгружается.',
  '3. Для получения портфеля приложение обращается к API Т-Инвестиций, используя ваш токен. Для курсов криптовалют — к CoinGecko; эти запросы не содержат персональных данных.',
  '4. Разработчик не продаёт, не передаёт и не публикует ваши данные третьим лицам.',
  '5. Вы можете в любой момент удалить токен («Удалить токен»), сбросить настройки («Сбросить настройки») и очистить кэш справочников («Очистить кэш») в разделе «Настройки».',
  '6. Отзыв токена и управление доступом выполняются в личном кабинете Т-Инвестиций.',
  '7. По вопросам обработки данных пишите: ' + SUPPORT_EMAIL + '.',
];

export const TERMS_TITLE = 'Пользовательское соглашение';
export const TERMS_TEXT: string[] = [
  'Дата вступления в силу: 06.12.2026.',
  '1. Приложение предоставляет справочные сведения о портфеле и рынке. Оно не является инвестиционной рекомендацией, индивидуальным инвестиционным советом или налоговой консультацией.',
  '2. Все расчёты (доходность, доход, налоги, прогнозы календаря выплат) носят ориентировочный характер. Окончательные данные — в личном кабинете брокера.',
  '3. Инвестиции связаны с риском потери средств. Прошлая доходность не гарантирует будущей. Криптовалюты — высокорискованный актив.',
  '4. Приложение не совершает сделок и не имеет права торговли. Для работы нужен токен только с правом чтения.',
  '5. Вы самостоятельно храните токен и отвечаете за его безопасность.',
  '6. Приложение не связано с Т-Банком и не является его официальным продуктом.',
  '7. Разработчик не отвечает за ошибки и перебои данных, предоставляемых сторонними сервисами.',
  '8. Использование приложения означает согласие с настоящим соглашением и Политикой конфиденциальности.',
  '9. Соглашение может изменяться. Актуальная версия доступна в приложении.',
  'Контакт: ' + SUPPORT_EMAIL + '.',
];
