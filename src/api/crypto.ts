
// Cryptocurrencies: quotes and charts from CoinGecko (no API key required), 60-second cache.
import axios from 'axios';

export type CoinId = 'bitcoin' | 'ethereum';

// Chart period in days; 'max' = the whole available history from CoinGecko
export type ChartRange = 7 | 30 | 90 | 180 | 365 | 'max';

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

// stale = true: network unavailable, the last successful value is shown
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
      change24h: Number(data[id]?.usd_24h_change ?? data[id]?.rub_24h_change) || 0,
    }));
  });

// Downsample a long series evenly to at most maxPoints points (keeps first and last).
export const downsample = (pts: CoinChartPoint[], maxPoints: number): CoinChartPoint[] => {
  if (pts.length <= maxPoints) return pts;
  const out: CoinChartPoint[] = [];
  const step = (pts.length - 1) / (maxPoints - 1);
  // Every bucket also contributes its minimum and maximum, so the extremes stay real
  for (let i = 0; i < maxPoints; i++) {
    const from = Math.round(i * step);
    const to = Math.min(Math.round((i + 1) * step), pts.length - 1);
    const bucket = pts.slice(from, to + 1);
    const lo = bucket.reduce((a, p) => (p.price < a.price ? p : a));
    const hi = bucket.reduce((a, p) => (p.price > a.price ? p : a));
    out.push(...[lo, hi].sort((a, b) => a.t - b.t));
  }
  out.push(pts[pts.length - 1]);
  return out;
};

// vsCurrency is the display currency of the chart: 'rub' or 'usd'
export const fetchCoinChart = (
  id: CoinId,
  days: ChartRange,
  vsCurrency: 'rub' | 'usd' = 'rub',
): Promise<Cached<CoinChartPoint[]>> =>
  cached(`chart:${id}:${days}:${vsCurrency}`, async () => {
    const url = `${BASE}/coins/${id}/market_chart?vs_currency=${vsCurrency}&days=${days}`;
    const { data } = await axios.get<{ prices?: Array<[number, number]> }>(url, { timeout: TIMEOUT });
    const pts = (data.prices ?? [])
      .filter(([t, price]) => Number.isFinite(t) && Number.isFinite(price) && price > 0)
      .map(([t, price]) => ({ t, price }))
      .sort((a, b) => a.t - b.t);
    // Long ranges return thousands of points: too heavy to draw and to touch
    return downsample(pts, 240);
  });

// ============================================================================

// ==============================================================================
