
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
    const url = `${BASE}/coins/${id}/ohlc?vs_currency=${vsCurrency}&days=${days}`;
    const { data } = await axios.get<Array<[number, number, number, number, number]>>(url, { timeout: TIMEOUT });
    return (data ?? [])
      .filter((row) => Array.isArray(row) && row.length >= 5 && row.slice(1).every((x) => Number.isFinite(x) && x > 0))
      .map(([t, o, h, l, c]) => ({ t, o, h, l, c }))
      .sort((a, b) => a.t - b.t);
  });

// ============================================================================

// ==============================================================================
