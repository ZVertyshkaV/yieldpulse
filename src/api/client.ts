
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

// Токен Т-Инвестиций может содержать «_», «-» и «.» — их не трогаем.
// Убираем только пробелы, переносы строк и кавычки, которые попадают при копировании.
export const normalizeToken = (token: string): string =>
  token.replace(/[\s"']/g, '').trim();

const authHeaders = (token: string) => ({ Authorization: `Bearer ${normalizeToken(token)}` });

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
// Retry read-only API calls on transient network failures, 429 and 5xx errors.
// Four attempts total. Transient errors use short backoff; HTTP 429 honors Retry-After.
// Authentication and not-found errors are never retried.
const RETRY_DELAYS = [500, 1500, 3500];

const retryDelay = (raw: unknown, attempt: number): number => {
  if (axios.isAxiosError(raw) && raw.response?.status === 429) {
    const header = raw.response.headers?.['retry-after'];
    const retryAfter = Array.isArray(header) ? header[0] : header;
    const seconds = typeof retryAfter === 'number' ? retryAfter : Number(retryAfter);
    const dateDelay = typeof retryAfter === 'string' && !Number.isFinite(seconds)
      ? Date.parse(retryAfter) - Date.now()
      : 0;
    const requested = Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : dateDelay;
    return Math.max(1000, Math.min(Number.isFinite(requested) && requested > 0 ? requested : 5000, 60_000));
  }
  return RETRY_DELAYS[attempt] ?? RETRY_DELAYS[RETRY_DELAYS.length - 1];
};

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
      await wait(retryDelay(raw, attempt));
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
      // Ждём запись: иначе при быстром переключении токенов две записи
      // перекрывают друг друга и на диск попадает чужая справочная таблица
      await writeStoredDict(kind, items);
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

let fxPartialCache: { at: number; rates: Record<string, number> } | null = null;
let fxInFlight: Promise<Record<string, number>> | null = null;
const FX_PARTIAL_TTL_MS = 60_000;

const fetchRubRatesOnce = async (token: string): Promise<Record<string, number>> => {
  const rates: Record<string, number> = { RUB: 1 };

  // Фолбэк на ЦБ РФ: не у всех токенов есть доступ к FindInstrument, а курс
  // нужен для пересчёта стоимости в $ / € / ¥. ЦБ отдаёт «сколько рублей за
  // единицу» — то же, что нам нужно. Если и он недоступен, остаются рубли.
  const cbrFallback = async (): Promise<void> => {
    // Дозапрашиваем ЦБ, если хотя бы одной из трёх валют не хватает: раньше
    // проверка «больше одного курса» пропускала фолбэк, когда приходил только USD,
    // и EUR/CNY-позиции помечались как «курс неизвестен» на все 10 минут кэша
    if (FX_PAIRS.every((p) => rates[p.code])) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch('https://www.cbr-xml-daily.ru/daily_json.js', { signal: controller.signal });
      if (!res.ok) return;
      const json = (await res.json()) as { Valute?: Record<string, { Value?: number; Nominal?: number }> };
      for (const code of ['USD', 'EUR', 'CNY']) {
        const v = json.Valute?.[code];
        if (!v || !Number.isFinite(v.Value) || !Number.isFinite(v.Nominal) || !v.Nominal || v.Value! <= 0) continue;
        const perUnit = v.Value! / v.Nominal;
        if (Number.isFinite(perUnit) && perUnit > 0) rates[code] = perUnit;
      }
    } catch {
      // Сеть недоступна или запрос прерван по таймауту — остаёмся на доступных курсах.
    } finally {
      clearTimeout(timeout);
    }
  };

  try {
    const found = await Promise.all(
      FX_PAIRS.map(async (pair) => {
        try {
          const data = await post<{ instruments?: Array<{ figi?: string; ticker?: string }> }>(
            'InstrumentsService',
            'FindInstrument',
            token,
            { query: pair.ticker, instrumentKind: 'INSTRUMENT_TYPE_CURRENCY', apiTradeOnly: false },
          );
          const hit = (data.instruments ?? []).find((i) => i.ticker === pair.ticker && i.figi);
          return { code: pair.code, figi: hit?.figi ?? '' };
        } catch {
          // A missing entitlement or instrument for one pair must not discard the other FX pairs.
          return { code: pair.code, figi: '' };
        }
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
  if (FX_PAIRS.every((p) => rates[p.code])) {
    fxCache = { at: Date.now(), rates };
    fxPartialCache = null;
  } else {
    // Partial results are better than no rates, but retry them periodically
    // instead of repeating three instrument lookups for every screen.
    fxPartialCache = { at: Date.now(), rates };
  }
  return rates;
};

export const fetchRubRates = async (token: string): Promise<Record<string, number>> => {
  const now = Date.now();
  if (fxCache && now - fxCache.at < FX_TTL_MS) return fxCache.rates;
  if (fxPartialCache && now - fxPartialCache.at < FX_PARTIAL_TTL_MS) return fxPartialCache.rates;
  if (fxInFlight) return fxInFlight;

  const request = fetchRubRatesOnce(token);
  fxInFlight = request;
  try {
    return await request;
  } finally {
    if (fxInFlight === request) fxInFlight = null;
  }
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
  if (accountId && !account) {
    throw new ApiError('Сохранённый брокерский счёт не найден или больше недоступен. Проверьте портфель и выберите действующий токен.');
  }
  if (!account) throw new ApiError('Нет активных брокерских счетов');
  const acc = account;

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
  // Most Russian portfolios contain only RUB instruments. Avoid an FX round-trip
  // (three instrument lookups plus market prices) when no position needs it.
  const needsFx = rawPositions.some((position, index) => {
    const currency =
      normalizeCurrency(posCurrency(position)) ||
      normalizeCurrency(infos[index]?.currency) ||
      'RUB';
    return currency !== 'RUB';
  });
  const rates = needsFx ? await fetchRubRates(token) : { RUB: 1 };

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
  id?: string;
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
  const seen = new Set<string>();
  for (let a = from; a < to; a += CHUNK_MS) {
    const chunk = await fetchOperations(token, accountId, a, Math.min(a + CHUNK_MS, to));
    for (const operation of chunk) {
      // The API may include the shared end/start timestamp in adjacent yearly
      // ranges. Prefer the operation ID; the fallback key covers older payloads.
      const key = operation.id
        ? `id:${operation.id}`
        : [
            operation.figi ?? '',
            operation.operationType ?? '',
            operation.date ?? '',
            String(operation.quantity ?? ''),
            String(quotationToNumber(operation.payment)),
            operation.payment?.currency ?? '',
          ].join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(operation);
    }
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
  const candlesByTime = new Map<string, RawCandle>();
  // A failed chunk must not erase the candles already loaded. Candles at a
  // shared chunk boundary have the same timestamp, so keep only one copy.
  for (let a = from; a < to; a += CHUNK_MS) {
    const b = Math.min(a + CHUNK_MS, to);
    try {
      const data = await post<{ candles?: RawCandle[] }>(
        'MarketDataService',
        'GetCandles',
        token,
        { instrumentId: figi, from: isoDate(a), to: isoDate(b), interval },
      );
      for (const candle of data.candles ?? []) {
        if (!candle.time) continue;
        candlesByTime.set(candle.time, candle);
      }
    } catch {
      // The very first chunk failing with nothing loaded is a real error
      if (candlesByTime.size === 0 && b >= to) throw new ApiError('Не удалось загрузить свечи');
    }
  }
  return { candles: [...candlesByTime.values()].sort((a, b) => Date.parse(a.time ?? '') - Date.parse(b.time ?? '')) };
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
const DEFAULT_DIVIDEND_TAX_RATE = 0.13;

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
  const needsFx = ops.some((operation) => {
    const currency = normalizeCurrency(operation.payment?.currency);
    return currency !== '' && currency !== 'RUB';
  });
  const rates = needsFx ? await fetchRubRates(token) : { RUB: 1 };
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
export const fetchDividends = async (
  token: string,
  figi: string,
  from: number,
  to: number,
  taxRatePct = DEFAULT_DIVIDEND_TAX_RATE * 100,
): Promise<PayoutItem[]> => {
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
      // If the broker omits gross, reconstruct it using the user's selected
      // dividend tax rate (13% or 15%), not a fixed 13% assumption.
      const taxRate = Math.min(0.99, Math.max(0, Number.isFinite(taxRatePct) ? taxRatePct / 100 : DEFAULT_DIVIDEND_TAX_RATE));
      const amount = gross > 0 ? gross : net > 0 ? net / (1 - taxRate) : 0;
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
export const fetchUpcomingDividends = async (
  token: string,
  positions: Position[],
  taxRatePct = DEFAULT_DIVIDEND_TAX_RATE * 100,
): Promise<UpcomingDividend[]> => {
  const now = Date.now();
  const held = positions.filter((p) => p.figi && p.quantity > 0 && !p.fxMissing);
  type PendingPayout = {
    kind: 'dividend' | 'coupon';
    position: Position;
    payout: PayoutItem;
  };

  // Fetch payout calendars with a small concurrency cap to avoid API 429s
  // on portfolios containing many shares and bonds.
  const lists = await mapLimit(held, 4, async (p): Promise<PendingPayout[]> => {
    const isShare = /share/i.test(p.type);
    const isBond = /bond/i.test(p.type);
    if (!isShare && !isBond) return [];
    try {
      const items = isShare
        ? await fetchDividends(token, p.figi, now, CALENDAR_END, taxRatePct)
        : await fetchBondCoupons(token, p.figi, now, CALENDAR_END);
      return items.map((payout) => ({
        kind: isShare ? 'dividend' : 'coupon',
        position: p,
        payout,
      }));
    } catch {
      return [];
    }
  });

  const pending = lists.flat();
  const needsFx = pending.some((item) => item.payout.currency !== 'RUB');
  const rates = needsFx ? await fetchRubRates(token) : { RUB: 1 };

  const seen = new Set<string>();
  return pending
    .map(({ kind, position, payout }) => {
      const rate = payout.currency === 'RUB' ? 1 : rates[payout.currency];
      if (!rate) return null;
      return {
        kind,
        figi: position.figi,
        ticker: position.ticker,
        name: position.name,
        t: payout.t,
        perShare: payout.amount,
        quantity: position.quantity,
        total: round2(payout.amount * position.quantity * rate),
        currency: payout.currency,
      };
    })
    .filter((item): item is UpcomingDividend => item !== null)
    .filter((item) => item.t >= now && item.t <= CALENDAR_END)
    .filter((item) => {
      const key = `${item.kind}-${item.figi}-${item.t}`;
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
  fxPartialCache = null;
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
  taxRatePct = DEFAULT_DIVIDEND_TAX_RATE * 100,
): Promise<DividendForecast[]> => {
  const now = Date.now();
  const shares = positions.filter((p) => /share/i.test(p.type) && p.figi && p.quantity > 0 && !p.fxMissing);
  type PendingForecast = {
    figi: string;
    ticker: string;
    name: string;
    t: number;
    perShare: number;
    currency: string;
    quantity: number;
    growthPct: number;
  };

  const lists = await mapLimit(shares, 4, async (p): Promise<PendingForecast[]> => {
    try {
      const hist = (await fetchDividends(token, p.figi, now - 3 * YEAR_MS, now, taxRatePct)).filter((d) => d.t <= now);
      const last = hist.filter((d) => d.t > now - YEAR_MS);
      const prev = hist.filter((d) => d.t <= now - YEAR_MS && d.t > now - 2 * YEAR_MS);
      const sumLast = last.reduce((acc, d) => acc + d.amount, 0);
      const sumPrev = prev.reduce((acc, d) => acc + d.amount, 0);
      const raw = sumLast > 0 && sumPrev > 0 ? sumLast / sumPrev - 1 : 0;
      // Рост дивиденда в год ограничен ±10%: на горизонте до 2035 года иначе прогноз уходит в нереальные суммы
      const growth = Math.max(-0.1, Math.min(0.1, raw));
      const out: PendingForecast[] = [];
      for (const d of last) {
        // Та же дата в каждом следующем году до 2035, сумма растёт на growth за каждый год
        for (let k = 1; ; k++) {
          const dt = new Date(d.t);
          dt.setUTCFullYear(dt.getUTCFullYear() + k);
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
            growthPct: round2(growth * 100),
          });
        }
      }
      return out;
    } catch {
      return [];
    }
  });

  const pending = lists.flat();
  const needsFx = pending.some((item) => item.currency !== 'RUB');
  const rates = needsFx ? await fetchRubRates(token) : { RUB: 1 };
  return pending
    .map((item): DividendForecast | null => {
      const rate = item.currency === 'RUB' ? 1 : rates[item.currency];
      if (!rate) return null;
      return { ...item, total: round2(item.perShare * item.quantity * rate) };
    })
    .filter((item): item is DividendForecast => item !== null)
    .filter((item) => item.t >= now && item.t <= CALENDAR_END)
    .sort((a, b) => a.t - b.t);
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

// ---------- Фундаментальные показатели (вкладка «Обзор» в карточке бумаги) ----------

export interface AssetFundamentals {
  currency: string;
  marketCap: number;
  pe: number;
  pb: number;
  ps: number;
  evEbitda: number;
  revenue: number;
  netIncome: number;
  ebitda: number;
  netMargin: number;
  roe: number;
  roa: number;
  debtToEbitda: number;
  netDebtToEbitda: number;
  dividendYield: number;
  dividendRate: number;
  dps: number;
  payoutRatio: number;
  freeFloat: number;
  high52: number;
  low52: number;
  beta: number;
  employees: number;
}

const fundamentalsCache = new Map<string, { at: number; promise: Promise<AssetFundamentals | null> }>();
const FUNDAMENTALS_TTL = 12 * 60 * 60 * 1000;

/** Фундаментальные показатели актива по FIGI. null — если данных нет или запрос не удался. */
export const fetchAssetFundamentals = async (
  token: string,
  figi: string,
): Promise<AssetFundamentals | null> => {
  if (!figi) return null;
  const cached = fundamentalsCache.get(figi);
  if (cached && Date.now() - cached.at < FUNDAMENTALS_TTL) return cached.promise;

  const promise = (async (): Promise<AssetFundamentals | null> => {
    try {
      const res = await post<{ fundamentals?: Array<Record<string, unknown>> }>(
        'InstrumentsService',
        'GetAssetFundamentals',
        token,
        { assets: [figi] },
      );
      const f = res.fundamentals?.[0];
      if (!f) return null;
      const n = (k: string): number => {
        const v = f[k];
        return typeof v === 'number' && Number.isFinite(v) ? v : 0;
      };
      return {
        currency: typeof f.currency === 'string' ? f.currency : 'RUB',
        marketCap: n('marketCapitalization'),
        pe: n('peRatioTtm'),
        pb: n('priceToBookTtm'),
        ps: n('priceToSalesTtm'),
        evEbitda: n('evToEbitdaMrq'),
        revenue: n('revenueTtm'),
        netIncome: n('netIncomeTtm'),
        ebitda: n('ebitdaTtm'),
        netMargin: n('netMarginMrq'),
        roe: n('roe'),
        roa: n('roa'),
        debtToEbitda: n('totalDebtToEbitdaMrq'),
        netDebtToEbitda: n('netDebtToEbitda'),
        dividendYield: n('dividendYieldDailyTtm'),
        dividendRate: n('dividendRateTtm'),
        dps: n('dividendsPerShare'),
        payoutRatio: n('dividendPayoutRatioFy'),
        freeFloat: n('freeFloat'),
        high52: n('highPriceLast52Weeks'),
        low52: n('lowPriceLast52Weeks'),
        beta: n('beta'),
        employees: n('numberOfEmployees'),
      };
    } catch {
      fundamentalsCache.delete(figi);
      return null;
    }
  })();

  fundamentalsCache.set(figi, { at: Date.now(), promise });
  promise.catch(() => fundamentalsCache.delete(figi));
  return promise;
};

export const clearFundamentalsCache = (): void => fundamentalsCache.clear();

// ============================================================================

// ==============================================================================

// ==============================================================================
