// Клиент T-Invest API (Т-Инвестиции)
// REST поверх gRPC-контрактов: POST {база}/{Сервис}/{Метод} с JSON-телом.
import axios, { AxiosError } from 'axios';

import type {
  Account,
  InstrumentInfo,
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

// Кэш списков инструментов на время жизни приложения: справочники большие,
// но меняются редко, а портфель обновляется часто.
// Хранится промис, а не готовый результат: позиции одного типа грузятся параллельно,
// и иначе каждая из них качает один и тот же справочник заново.
const instrumentsCache = new Map<string, Promise<Map<string, InstrumentInfo>>>();

const loadInstrumentDictionary = (
  token: string,
  kind: InstrumentKind,
): Promise<Map<string, InstrumentInfo>> => {
  const cached = instrumentsCache.get(kind);
  if (cached) return cached;

  const { method } = methodByKind[kind];
  const request = post<Record<string, InstrumentInfo[]>>('InstrumentsService', method, token, {}).then(
    (data) => {
      const listKey = method.charAt(0).toLowerCase() + method.slice(1);
      const list: InstrumentInfo[] =
        (data.instruments as InstrumentInfo[]) ?? (data[listKey] as InstrumentInfo[]) ?? [];

      const map = new Map<string, InstrumentInfo>();
      for (const item of list) {
        if (!item) continue;
        if (item.figi) map.set(item.figi, item);
        if (item.uid) map.set(item.uid, item);
      }
      return map;
    },
  );
  instrumentsCache.set(kind, request);
  // Неудачную загрузку не запоминаем: следующее обновление снова попросит справочник
  request.catch(() => instrumentsCache.delete(kind));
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

const buildPosition = (
  raw: RawPosition,
  info: InstrumentInfo | null,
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

  // Вложено = текущая стоимость минус прибыль; так числа всегда сходятся
  const invested = totalValue - yieldProfit;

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
    yieldProfit: cash ? 0 : yieldProfit,
    yieldPercent: cash || invested <= 0 ? 0 : (yieldProfit / invested) * 100,
    type: raw.instrumentType || (cash ? 'currency' : ''),
    currency: normalizeCurrency(info?.currency) || normalizeCurrency(posCurrency(raw)) || 'RUB',
    blocked: Boolean(raw.blocked),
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

  const positionsTotal = positions.reduce((acc, p) => acc + p.totalValue, 0);
  const section = sumSections(data);
  // totalAmountPortfolio — это сумма секций целиком, складывать его с ними нельзя (выйдет вдвое больше).
  // Он и есть итог, секции — запасной вариант, если API его не прислал
  const apiTotal = quotationToNumber(data.totalAmountPortfolio) || section.value;
  // Итог портфеля из API может не включать заблокированные бумаги —
  // берём максимальное из двух, чтобы вкладка не показывала меньшее число
  const totalValue = Math.max(apiTotal, positionsTotal, 0);
  const totalYield = positions.reduce((acc, p) => acc + p.yieldProfit, 0);
  const investedTotal = positions.reduce((acc, p) => acc + p.invested, 0);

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
