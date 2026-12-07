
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
//
// Повторяем запрос при сетевых сбоях и ошибках 5xx (кроме 401/403/404):
// до 3 попыток с паузой 400 → 900 → 2000 мс. Это сглаживает кратковременные
// обрывы мобильной сети и редкие 500 от брокера.
const RETRY_DELAYS = [400, 900, 2000];

const shouldRetry = (e: unknown): boolean => {
  if (e instanceof ApiError) {
    // Авторизацию и «не найдено» не повторяем — это не временная ошибка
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

// ---------- Счета ----------

export const fetchAccounts = async (token: string): Promise<Account[]> => {
  const data = await post<{ accounts?: Account[] }>('UsersService', 'GetAccounts', token, {});
  return (data.accounts ?? []).filter((a) => a && typeof a.id === 'string');
};

const isOpen = (a: Account) => !a.status || a.status === 'ACCOUNT_STATUS_OPEN';
const isFull = (a: Account) => a.accessLevel === 'ACCOUNT_ACCESS_LEVEL_FULL_ACCESS';

// Выбор счёта: сначала открытый с полным доступом, затем любой открытый, затем любой
export const pickAccount = (accounts: Account[]): Account | null => {
  if (!accounts.length) return null;
  const open = accounts.filter(isOpen);
  const pool = open.length ? open : accounts;
  return pool.find(isFull) ?? pool[0];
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

// ---------- Курсы валют к рублю ----------
// Берём последнюю цену валютных пар Мосбиржи (расчёты TOM), кэш 10 минут.
// Без курса позиции и выплаты в этой валюте не складываются с рублями — см. fxMissing.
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
    // Курсы не получены: останутся только рубли, валютные позиции помечаются fxMissing
  }
  if (Object.keys(rates).length > 1) fxCache = { at: Date.now(), rates };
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

  // Все деньги позиции переводим в рубли по текущему курсу. Цена за бумагу остаётся в валюте бумаги.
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

  // Тикер/название/лот подтягиваем параллельно, но не роняем загрузку при ошибке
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

  const positionsTotal = positions.reduce((acc, p) => acc + p.totalValue, 0);
  const section = sumSections(data);
  // totalAmountPortfolio — это сумма секций целиком, складывать его с ними нельзя (выйдет вдвое больше).
  // Он и есть итог, секции — запасной вариант, если API его не прислал
  const apiTotal = quotationToNumber(data.totalAmountPortfolio) || section.value;
  // Итог портфеля из API может не включать заблокированные бумаги —
  // берём максимальное из двух, чтобы вкладка не показывала меньшее число
  const totalValue = Math.max(apiTotal, positionsTotal, 0);
  const totalYield = positions.reduce((acc, p) => acc + p.yieldProfit, 0);
  // Остаток рублей не считаем вложенным: иначе он размывает доходность портфеля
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
  const from = now - days * DAY_MS;
  const ops = await fetchOperations(token, accountId, from, now);

  // Сетка дней: от начала периода до сегодня включительно
  const keys: string[] = [];
  for (let t = Date.parse(dayKey(from) + 'T00:00:00Z'); t <= now; t += DAY_MS) keys.push(dayKey(t));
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
  const rates = await fetchRubRates(token);

  figiList.forEach((figi, idx) => {
    const pos = posByFigi.get(figi);
    const change = qtyChange.get(figi) ?? new Float64Array(n);
    // Бумага в валюте → рубли по текущему курсу; без курса исключаем и отмечаем как недооценённую
    const posCur = pos?.currency || 'RUB';
    const rate = posCur === 'RUB' ? 1 : rates[posCur] ?? 0;
    if (rate === 0) {
      missing.add(figi);
      return;
    }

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

    for (let i = 0; i < n; i++) total[i] += qty[i] * prices[i] * scale * rate;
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
    post<{ operations?: RawOperation[] }>('OperationsService', 'GetOperations', token, {
      accountId,
      figi,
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

  return { closes, operations };
};

// ---------- Доход, дивиденды, купоны, календарь ----------
export interface IncomeSummary {
  dividends: number; // в рублях, до налога
  coupons: number; // в рублях, до налога
  taxes: number; // все удержанные налоги за период, ₽
  dividendTax: number; // налог именно с дивидендов, ₽
  couponTax: number; // налог именно с купонов, ₽
  skippedFx: number; // сколько операций не учтено: валюта без курса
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
  perShare: number; // на одну бумагу, в валюте выплаты
  quantity: number;
  total: number; // всего, в рублях
  currency: string; // валюта выплаты на бумагу
}

const YEAR_MS = 365 * DAY_MS;
// Если API отдаёт только dividendNet (уже после НДФЛ), восстанавливаем базу,
// чтобы цель не вычитала налог второй раз.
const DIVIDEND_TAX_RATE = 0.13;

// Доход за последние 12 месяцев по операциям счёта
export const fetchIncome = async (token: string, accountId: string): Promise<IncomeSummary> => {
  const now = Date.now();
  const ops = await fetchOperations(token, accountId, now - YEAR_MS, now);
  const rates = await fetchRubRates(token);
  const out: IncomeSummary = {
    dividends: 0,
    coupons: 0,
    taxes: 0,
    dividendTax: 0,
    couponTax: 0,
    skippedFx: 0,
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
    if (kind.includes('TAX')) {
      if (payment < 0) {
        const tax = Math.abs(payment);
        out.taxes += tax;
        // Налог с продаж бумаг не относится к пассивному доходу — разделяем,
        // чтобы цель не вычитала его из дивидендов и купонов.
        if (kind.includes('DIVIDEND')) out.dividendTax += tax;
        else if (kind.includes('COUPON')) out.couponTax += tax;
      }
    } else if (kind.startsWith('DIVIDEND') && payment > 0) {
      out.dividends += payment;
    } else if (kind.startsWith('COUPON') && payment > 0) {
      out.coupons += payment;
    }
  }
  out.dividends = round2(out.dividends);
  out.coupons = round2(out.coupons);
  out.taxes = round2(out.taxes);
  out.dividendTax = round2(out.dividendTax);
  out.couponTax = round2(out.couponTax);
  return out;
};

// Дивиденды по бумаге за период (дата выплаты, сумма на одну бумагу)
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

// Купоны по облигации за период (дата купона, сумма на одну облигацию)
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

// Ближайшие дивиденды по акциям портфеля (календарь на год вперёд)
// Ближайшие выплаты на год вперёд: дивиденды по акциям и купоны по облигациям
export const fetchUpcomingDividends = async (token: string, positions: Position[]): Promise<UpcomingDividend[]> => {
  const now = Date.now();
  const rates = await fetchRubRates(token);
  const held = positions.filter((p) => p.figi && p.quantity > 0 && !p.fxMissing);
  // Неограниченный Promise.all по всем бумагам легко упирается в лимиты T-Invest API.
  const lists = await mapLimit(held, 5, async (p) => {
      const isShare = /share/i.test(p.type);
      const isBond = /bond/i.test(p.type);
      if (!isShare && !isBond) return [];
      try {
        const items = isShare
          ? await fetchDividends(token, p.figi, now, now + YEAR_MS)
          : await fetchBondCoupons(token, p.figi, now, now + YEAR_MS);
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
  clearBondCache();
  fxCache = null;
};

// ---------- Облигации: погашение, купоны, НКД ----------

// Ответ GetBondCoupons для одного выпуска — используется для расчёта
// оставшихся выплат и доходности к погашению.
export type BondSchedule = {
  // Дата погашения (мс), 0 если неизвестна
  maturity: number;
  // Ближайший купон
  nextCoupon: { date: number; amount: number } | null;
  // Все купоны до погашения
  coupons: Array<{ date: number; amount: number }>;
  // Номинал
  nominal: number;
  currency: string;
};

const bondScheduleCache = new Map<string, { at: number; promise: Promise<BondSchedule> }>();
const BOND_SCHEDULE_TTL = 12 * 60 * 60 * 1000;

/**
 * Расписание купонов и дата погашения облигации.
 * Нужно для показа «дней до погашения» и суммы ближайшего купона.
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
    // Горизонт 30 лет — покрывает самые длинные ОФЗ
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
      // Сбой сети не кэшируем на 12 часов: следующее открытие попробует снова
      bondScheduleCache.delete(figi);
      return empty;
    }
  })();

  bondScheduleCache.set(figi, { at: Date.now(), promise });
  promise.catch(() => bondScheduleCache.delete(figi));
  return promise;
};

// Сброс кэша расписаний облигаций (при очистке кэша)
export const clearBondCache = (): void => bondScheduleCache.clear();

// ============================================================================

// ==============================================================================
