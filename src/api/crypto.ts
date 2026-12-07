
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

// ==============================================================================
