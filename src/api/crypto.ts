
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
  ttl: number;
  value: unknown;
  /** Brief backoff after a failed refresh, while keeping the last good value. */
  retryAt?: number;
}
const cache = new Map<string, Entry>();
const inFlight = new Map<string, Promise<unknown>>();
const MAX_CACHE_ENTRIES = 128;
const STALE_RETRY_MS = 30_000;

const trimCache = (now: number): void => {
  // Search queries are user-controlled. Expire old entries and bound memory use
  // so a long session with many different searches cannot grow the map forever.
  for (const [key, entry] of cache) {
    if (now - entry.at > Math.max(entry.ttl * 4, 5 * 60_000)) cache.delete(key);
  }
  while (cache.size > MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next();
    if (oldest.done) break;
    cache.delete(oldest.value);
  }
};

const cached = async <T>(key: string, ttl: number, fetcher: () => Promise<T>): Promise<Cached<T>> => {
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && (now - hit.at < ttl || (hit.retryAt !== undefined && now < hit.retryAt))) {
    // Refresh insertion order for bounded least-recently-used eviction.
    cache.delete(key);
    cache.set(key, hit);
    return { data: hit.value as T, stale: now - hit.at >= ttl };
  }

  // A screen can unmount/remount while a request is still in flight. Share that
  // request instead of issuing a second identical CoinGecko call.
  const pending = inFlight.get(key);
  if (pending) {
    try {
      return { data: await pending as T, stale: false };
    } catch (e) {
      if (hit) return { data: hit.value as T, stale: true };
      throw e;
    }
  }

  const request = Promise.resolve().then(fetcher);
  inFlight.set(key, request);
  try {
    const value = await request;
    cache.delete(key);
    cache.set(key, { at: Date.now(), ttl, value });
    trimCache(Date.now());
    return { data: value, stale: false };
  } catch (e) {
    if (hit) {
      const staleEntry: Entry = { ...hit, retryAt: Date.now() + STALE_RETRY_MS };
      cache.delete(key);
      cache.set(key, staleEntry);
      trimCache(Date.now());
      return { data: hit.value as T, stale: true };
    }
    trimCache(Date.now());
    throw e;
  } finally {
    if (inFlight.get(key) === request) inFlight.delete(key);
  }
};

// Котировки перечисленных монет (по умолчанию — базовые две)
export const fetchCoinQuotes = (ids: CoinId[] = ['bitcoin', 'ethereum']): Promise<Cached<CoinQuote[]>> => {
  const uniqueIds = [...new Set(ids.map((id) => String(id).trim()).filter(Boolean))];
  if (uniqueIds.length === 0) return Promise.resolve({ data: [], stale: false });
  return cached(`quotes:${uniqueIds.join(',')}`, TTL_MS, async () => {
    const url = `${BASE}/simple/price?ids=${encodeURIComponent(uniqueIds.join(','))}&vs_currencies=rub,usd&include_24hr_change=true`;
    const { data } = await axios.get<Record<string, Record<string, number>>>(url, { timeout: TIMEOUT });
    return uniqueIds.map((id) => ({
      id,
      rub: Number(data[id]?.rub) || 0,
      usd: Number(data[id]?.usd) || 0,
      change24h: Number(data[id]?.usd_24h_change ?? data[id]?.rub_24h_change) || 0,
    }));
  });
};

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

// Уплотнение длинного ряда: первая и последняя точки остаются,
// а результат гарантированно не превышает maxPoints.
export const downsample = (pts: CoinChartPoint[], maxPoints: number): CoinChartPoint[] => {
  if (pts.length <= maxPoints) return pts;
  if (pts.length === 0 || maxPoints <= 0) return [];
  if (maxPoints === 1) return [pts[pts.length - 1]];
  if (maxPoints === 2) return [pts[0], pts[pts.length - 1]];

  const interior = pts.slice(1, -1);
  const bucketCount = Math.max(1, Math.floor((maxPoints - 2) / 2));
  const out: CoinChartPoint[] = [pts[0]];

  // Each bucket contributes its low and high point (in time order), keeping
  // visible extrema without returning up to twice the advertised point limit.
  for (let i = 0; i < bucketCount; i++) {
    const from = Math.floor((i * interior.length) / bucketCount);
    const to = Math.floor(((i + 1) * interior.length) / bucketCount);
    if (to <= from) continue;
    const bucket = interior.slice(from, to);
    let lo = bucket[0];
    let hi = bucket[0];
    for (let j = 1; j < bucket.length; j++) {
      if (bucket[j].price < lo.price) lo = bucket[j];
      if (bucket[j].price > hi.price) hi = bucket[j];
    }
    if (lo.t <= hi.t) {
      out.push(lo);
      if (hi.t !== lo.t) out.push(hi);
    } else {
      out.push(hi);
      if (hi.t !== lo.t) out.push(lo);
    }
  }

  out.push(pts[pts.length - 1]);
  // Duplicate timestamps can occur in provider data; remove them without
  // dropping the final, newest observation.
  const unique = out.filter((point, index, list) =>
    list.findIndex((candidate) => candidate.t === point.t) === index,
  );
  const last = pts[pts.length - 1];
  if (unique.length > maxPoints) return [...unique.slice(0, maxPoints - 1), last];
  if (unique[unique.length - 1]?.t !== last.t) unique.push(last);
  return unique;
};

// vsCurrency — валюта графика: 'rub' или 'usd'
export const fetchCoinChart = (
  id: CoinId,
  days: ChartRange,
  vsCurrency: 'rub' | 'usd' = 'rub',
): Promise<Cached<CoinChartPoint[]>> =>
  cached(`chart:${id}:${days}:${vsCurrency}`, TTL_MS, async () => {
    const url = `${BASE}/coins/${encodeURIComponent(id)}/market_chart?vs_currency=${vsCurrency}&days=${days}`;
    const { data } = await axios.get<{ prices?: Array<[number, number]> }>(url, { timeout: TIMEOUT });
    const pts = (data.prices ?? [])
      .filter((row) => Array.isArray(row) && row.length >= 2 && Number.isFinite(row[0]) && Number.isFinite(row[1]) && row[1] > 0)
      .map(([t, price]) => ({ t, price }))
      .sort((a, b) => a.t - b.t);
    // Длинные периоды дают тысячи точек: рисовать и трогать их тяжело
    return downsample(pts, 240);
  });

// Свечи: берём точки (/coins/{id}/ohlc?days=N). Периоды CoinGecko:
// 7 — дни, 30 — дни, 90 — дни, 180 — 4-часовые, 365 — 4-дневные.
export interface CoinCandle {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
}

const OHLC_TTL_MS = 5 * 60 * 1000;

export const fetchCoinCandles = (
  id: CoinId,
  days: ChartRange,
  vsCurrency: 'rub' | 'usd' = 'rub',
): Promise<Cached<CoinCandle[]>> =>
  cached(`ohlc:${id}:${days}:${vsCurrency}`, OHLC_TTL_MS, async () => {
    const url = `${BASE}/coins/${encodeURIComponent(id)}/ohlc?vs_currency=${vsCurrency}&days=${days}`;
    const { data } = await axios.get<Array<[number, number, number, number, number]>>(url, { timeout: TIMEOUT });
    return (data ?? [])
      .filter((row) => Array.isArray(row) && row.length >= 5 && Number.isFinite(row[0]) && row.slice(1, 5).every((x) => Number.isFinite(x) && x > 0))
      .map(([t, o, h, l, c]) => ({ t, o, h, l, c }))
      .sort((a, b) => a.t - b.t);
  });

// ============================================================================

// ==============================================================================
