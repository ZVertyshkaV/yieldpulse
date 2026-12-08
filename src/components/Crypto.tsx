
// Блок «Криптовалюты»: базовые Bitcoin и Ethereum плюс любые монеты из поиска
// CoinGecko (например, Hamster Kombat), интерактивный график с ценой под пальцем.
// Справочный текст — внизу блока.
import React, { useEffect, useRef, useState } from 'react';
import { GestureResponderEvent, Pressable, Text, TextInput, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';

import {
  type Cached,
  type ChartRange,
  type CoinChartPoint,
  type CoinId,
  type CoinMeta,
  type CoinQuote,
  fetchCoinChart,
  fetchCoinQuotes,
  fetchCoinSearch,
} from '../api/crypto';
import { C } from '../theme';
import { s } from '../styles';
import { money, moneyShort, signedPct } from '../utils/format';
import { Pill } from './ui';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_CUSTOM = 8; // больше карточек котировок не влезает по смыслу
const BASE_COINS: CoinMeta[] = [
  { id: 'bitcoin', name: 'Bitcoin', symbol: 'BTC' },
  { id: 'ethereum', name: 'Ethereum', symbol: 'ETH' },
];
const RANGES: Array<{ v: ChartRange; label: string; days: number }> = [
  { v: 7, label: '7 д', days: 7 },
  { v: 30, label: '30 д', days: 30 },
  { v: 90, label: '90 д', days: 90 },
  { v: 180, label: '6 мес', days: 180 },
  { v: 365, label: '1 год', days: 365 },
];

export type CryptoCurrency = 'rub' | 'usd';
const CURRENCY_CODE: Record<CryptoCurrency, string> = { rub: 'RUB', usd: 'USD' };
const CURRENCY_WORD: Record<CryptoCurrency, string> = { rub: 'в ₽', usd: 'в $' };

// Подпись монеты: «Bitcoin · BTC» или, если меты нет, сам id
const coinTitle = (id: CoinId, metas: CoinMeta[]): string => {
  const m = metas.find((x) => x.id === id);
  return m ? `${m.name} · ${m.symbol.toUpperCase()}` : id;
};

// Change over the last ms milliseconds based on chart points
const changeSince = (pts: CoinChartPoint[], ms: number): number | null => {
  if (pts.length < 2) return null;
  const last = pts[pts.length - 1];
  const base = ms > 0 ? pts.find((p) => p.t >= last.t - ms) : pts[0];
  if (!base) return null;
  return base.price > 0 ? (last.price / base.price - 1) * 100 : null;
};

const pad2 = (x: number) => String(x).padStart(2, '0');
// Short date; a year alone is enough when the range spans several years
const shortDate = (t: number, yearsSpan: number): string => {
  const d = new Date(t);
  return yearsSpan >= 2 ? String(d.getFullYear()) : `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${String(d.getFullYear()).slice(2)}`;
};
const fullDate = (t: number): string => {
  const d = new Date(t);
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`;
};

// ---------- Chart with labels and a crosshair line under the finger ----------
const CryptoChart: React.FC<{
  points: CoinChartPoint[];
  width: number;
  height: number;
  currency: CryptoCurrency;
  onHover: (p: CoinChartPoint | null) => void;
}> = ({ points, width, height, currency, onHover }) => {
  const [active, setActive] = useState<number | null>(null);
  const code = CURRENCY_CODE[currency];
  // Палец должен пройти 10 px, чтобы курсор перешёл на соседнюю точку:
  // без этого подпись цены дёргается на каждом пикселе движения
  const lastXRef = useRef<number | null>(null);
  // The point under the finger goes up to the header; the effect must sit before any early return
  const activePoint = active !== null && active < points.length ? points[active] : null;
  React.useEffect(() => {
    onHover(activePoint);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePoint]);

  if (width <= 0 || height <= 0 || points.length < 2) return null;

  const pad = { l: 6, r: 6, t: 18, b: 16 };
  const w = Math.max(width - pad.l - pad.r, 1);
  const h = Math.max(height - pad.t - pad.b, 1);

  const min = Math.min(...points.map((p) => p.price));
  const max = Math.max(...points.map((p) => p.price));
  const range = max - min || 1;
  const t0 = points[0].t;
  const t1 = points[points.length - 1].t;
  const span = t1 - t0 || 1;
  const yearsSpan = span / (365 * DAY_MS);

  const xOf = (t: number) => pad.l + ((t - t0) / span) * w;
  const yOf = (v: number) => pad.t + h - ((v - min) / range) * h;

  const up = points[points.length - 1].price >= points[0].price;
  const color = up ? C.green : C.red;
  const gid = up ? 'cryptoUp' : 'cryptoDown';

  const line = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(p.t).toFixed(1)} ${yOf(p.price).toFixed(1)}`)
    .join(' ');
  const bottom = (pad.t + h).toFixed(1);
  const area = `${line} L${(pad.l + w).toFixed(1)} ${bottom} L${pad.l} ${bottom} Z`;

  const maxIdx = points.reduce((b, p, i, a) => (p.price > a[b].price ? i : b), 0);
  const minIdx = points.reduce((b, p, i, a) => (p.price < a[b].price ? i : b), 0);
  const lastIdx = points.length - 1;

  // A price label never leaves the chart bounds
  const place = (v: number, x: number) => {
    const half = (moneyShort(v, code).length * 3.3);
    if (x - half < pad.l) return { x: pad.l, anchor: 'start' as const };
    if (x + half > width - pad.r) return { x: width - pad.r, anchor: 'end' as const };
    return { x, anchor: 'middle' as const };
  };
  const label = (v: number) => moneyShort(v, code);

  // Touch: plain responder events work the same on every Android version
  const indexAt = (x: number) => {
    const t = t0 + (Math.min(Math.max((x - pad.l) / w, 0), 1)) * span;
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(points[i].t - t) < Math.abs(points[best].t - t)) best = i;
    return best;
  };
  const track = (e: GestureResponderEvent) => {
    const x = e.nativeEvent.locationX;
    const prevX = lastXRef.current;
    // Курсор обновляется не чаще, чем раз в 10 px пути пальца
    if (prevX !== null && Math.abs(x - prevX) < 10) return;
    lastXRef.current = x;
    setActive(indexAt(x));
  };
  const clear = () => {
    lastXRef.current = null;
    setActive(null);
  };

  const cur = points[lastIdx];
  const act = active !== null ? points[active] : null;
  const curPos = place(cur.price, xOf(cur.t));
  const maxPos = place(max, xOf(points[maxIdx].t));
  const minPos = place(min, xOf(points[minIdx].t));

  return (
    <View
      style={{ width, height }}
      onStartShouldSetResponder={() => true}
      onResponderGrant={track}
      onResponderMove={track}
      onResponderRelease={clear}
      onResponderTerminate={clear}
      accessibilityLabel="График цены. Проведите пальцем, чтобы увидеть цену на дату"
    >
      <Svg width={width} height={height} pointerEvents="none">
        <Defs>
          <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={color} stopOpacity={0.3} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Path d={area} fill={`url(#${gid})`} />
        <Path d={line} stroke={color} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />

        {act && active !== lastIdx && (
          <>
            <Path d={`M${xOf(act.t).toFixed(1)} ${pad.t} L${xOf(act.t).toFixed(1)} ${bottom}`} stroke={C.dim} strokeWidth={1} strokeDasharray="3 3" />
            <Circle cx={xOf(act.t)} cy={yOf(act.price)} r={4.5} fill={C.text} />
          </>
        )}

        {/* Period extremes: hidden while the finger is down, the header shows the exact value */}
        {max > min && !act && maxIdx !== lastIdx && (
          <>
            <Circle cx={xOf(points[maxIdx].t)} cy={yOf(max)} r={3} fill={color} />
            <SvgText x={maxPos.x} y={Math.max(yOf(max) - 5, 10)} fill={C.dim} fontSize={10} textAnchor={maxPos.anchor}>
              {`макс ${label(max)}`}
            </SvgText>
          </>
        )}
        {max > min && !act && minIdx !== lastIdx && (
          <>
            <Circle cx={xOf(points[minIdx].t)} cy={yOf(min)} r={3} fill={color} />
            <SvgText x={minPos.x} y={Math.min(yOf(min) + 14, height - 4)} fill={C.dim} fontSize={10} textAnchor={minPos.anchor}>
              {`мин ${label(min)}`}
            </SvgText>
          </>
        )}

        {/* Current price */}
        <Circle cx={xOf(cur.t)} cy={yOf(cur.price)} r={4} fill={color} />
        <SvgText x={curPos.x} y={Math.max(Math.min(yOf(cur.price) - 7, height - 18), 10)} fill={color} fontSize={11} fontWeight="700" textAnchor={curPos.anchor}>
          {label(cur.price)}
        </SvgText>

        {/* Start and end dates of the range */}
        <SvgText x={pad.l} y={height - 2} fill={C.dim} fontSize={10} textAnchor="start">
          {shortDate(t0, yearsSpan)}
        </SvgText>
        <SvgText x={width - pad.r} y={height - 2} fill={C.dim} fontSize={10} textAnchor="end">
          {shortDate(t1, yearsSpan)}
        </SvgText>
      </Svg>
    </View>
  );
};

export const CryptoSection: React.FC<{
  currency: CryptoCurrency;
  initialDays?: ChartRange;
  // Свои монеты из настроек и их изменение (добавление/удаление)
  customCoins?: CoinMeta[];
  onCoinsChange?: (coins: CoinMeta[]) => void;
}> = ({ currency, initialDays, customCoins = [], onCoinsChange }) => {
  const { width } = useWindowDimensions();
  const [quotes, setQuotes] = useState<Cached<CoinQuote[]> | null>(null);
  const [quotesError, setQuotesError] = useState(false);
  const [coin, setCoin] = useState<CoinId>('bitcoin');
  const [range, setRange] = useState<ChartRange>(initialDays ?? 365);
  const [chart, setChart] = useState<Cached<CoinChartPoint[]> | null>(null);
  const [chartError, setChartError] = useState(false);
  const [hover, setHover] = useState<CoinChartPoint | null>(null);

  // Поиск монеты: строка ввода, результаты, признак открытого поиска
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<CoinMeta[] | null>(null);
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchError, setSearchError] = useState(false);

  // Все известные монеты: базовые + выбранные пользователем
  const metas: CoinMeta[] = [...BASE_COINS, ...customCoins.filter((c) => !BASE_COINS.some((b) => b.id === c.id))];

  // Quotes: at once and then every 60 seconds (fetchCoinQuotes caches for 60 seconds too)
  useEffect(() => {
    let cancelled = false;
    const ids = metas.map((m) => m.id);
    const run = () => {
      fetchCoinQuotes(ids)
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
    // metas пересобирается при каждом рендере — зависим только от списка id
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customCoins.map((c) => c.id).join(',')]);

  // Chart of the selected coin, range and currency
  useEffect(() => {
    let cancelled = false;
    setChart(null);
    setChartError(false);
    setHover(null);
    fetchCoinChart(coin, range, currency)
      .then((r) => {
        if (!cancelled) setChart(r);
      })
      .catch(() => {
        if (!cancelled) setChartError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [coin, range, currency]);

  // Поиск с задержкой: не стучимся в API на каждой букве
  useEffect(() => {
    const q = query.trim();
    if (!searchOpen || q.length < 2) {
      setFound(null);
      setSearchError(false);
      return;
    }
    let cancelled = false;
    setSearchBusy(true);
    setSearchError(false);
    const t = setTimeout(() => {
      fetchCoinSearch(q)
        .then((r) => {
          if (!cancelled) setFound(r);
        })
        .catch(() => {
          if (!cancelled) {
            setFound(null);
            setSearchError(true);
          }
        })
        .finally(() => {
          if (!cancelled) setSearchBusy(false);
        });
    }, 450);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query, searchOpen]);

  const addCoin = (m: CoinMeta) => {
    if (metas.some((x) => x.id === m.id)) {
      setCoin(m.id);
      setSearchOpen(false);
      setQuery('');
      return;
    }
    if (customCoins.length >= MAX_CUSTOM) return;
    onCoinsChange?.([...customCoins, m]);
    setCoin(m.id);
    setSearchOpen(false);
    setQuery('');
    setFound(null);
  };

  const removeCoin = (id: CoinId) => {
    onCoinsChange?.(customCoins.filter((c) => c.id !== id));
    if (coin === id) setCoin('bitcoin');
  };

  const days = RANGES.find((r) => r.v === range)?.days ?? 365;
  const pts = chart?.data ?? [];
  const change = pts.length > 1 ? changeSince(pts, days * DAY_MS) : null;
  const chartWidth = Math.max(width - 64, 100);

  // The selected currency is the main number, the other one is a subtitle
  const main = (q: CoinQuote) => (currency === 'usd' ? money(q.usd, 0, 'USD') : money(q.rub, 0, 'RUB'));
  const secondary = (q: CoinQuote) => (currency === 'usd' ? money(q.rub, 0, 'RUB') : money(q.usd, 2, 'USD'));

  const changeColor = change === null ? C.dim : change >= 0 ? C.green : C.red;
  const rangeLabel = days >= 365 ? '1 год' : `${days} дней`;

  return (
    <>
      <Text style={s.sectionTitle}>Криптовалюты</Text>

      {!quotes && !quotesError && <Text style={s.hint}>Загружаем котировки…</Text>}
      {!quotes && quotesError && <Text style={s.hint}>Не удалось загрузить котировки CoinGecko</Text>}

      {quotes && (
        <>
          {quotes.stale && <Text style={s.hint}>Данные устарели: последнее обновление не удалось</Text>}
          <View style={s.statRow}>
            {quotes.data.map((q) => {
              const on = q.id === coin;
              const removable = !BASE_COINS.some((b) => b.id === q.id);
              return (
                <Pressable
                  key={q.id}
                  onPress={() => setCoin(q.id)}
                  style={[s.card, s.statCard, on && { borderColor: C.accent }]}
                  accessibilityRole="button"
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text style={[s.statLabel, { flex: 1, marginBottom: 0 }]} numberOfLines={1}>
                      {coinTitle(q.id, metas)}
                    </Text>
                    {removable && onCoinsChange && (
                      <Pressable onPress={() => removeCoin(q.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Убрать ${q.id}`}>
                        <Text style={{ color: C.dim, fontSize: 15, paddingHorizontal: 2 }}>✕</Text>
                      </Pressable>
                    )}
                  </View>
                  <Text style={[s.statValue, { marginTop: 6 }]} numberOfLines={1} adjustsFontSizeToFit>
                    {main(q)}
                  </Text>
                  <Text style={[s.statHint, { marginTop: 4 }]}>{secondary(q)}</Text>
                  <View style={{ marginTop: 8, alignSelf: 'flex-start' }}>
                    <Pill value={q.change24h} />
                  </View>
                </Pressable>
              );
            })}
          </View>
        </>
      )}

      {/* Добавление любой монеты через поиск CoinGecko */}
      {!searchOpen ? (
        <Pressable onPress={() => setSearchOpen(true)} style={[s.chipBtn, { alignSelf: 'flex-start', marginTop: 8 }]} accessibilityRole="button">
          <Text style={s.chipText}>＋ Добавить монету</Text>
        </Pressable>
      ) : (
        <View style={[s.card, { marginTop: 8 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TextInput
              style={[s.input, { flex: 1, marginBottom: 0 }]}
              value={query}
              onChangeText={setQuery}
              placeholder="Название или тикер, например hamster"
              placeholderTextColor={C.dim}
              autoFocus
              accessibilityLabel="Поиск монеты"
            />
            <Pressable onPress={() => { setSearchOpen(false); setQuery(''); }} hitSlop={8} accessibilityRole="button">
              <Text style={{ color: C.dim, fontSize: 15 }}>✕</Text>
            </Pressable>
          </View>
          {searchBusy && <Text style={s.emptyHint}>Ищем…</Text>}
          {!searchBusy && searchError && <Text style={s.emptyHint}>Поиск не удался: нет сети</Text>}
          {!searchBusy && !searchError && found !== null && found.length === 0 && query.trim().length >= 2 && (
            <Text style={s.emptyHint}>Ничего не найдено</Text>
          )}
          {!searchBusy && found && found.length > 0 && (
            <View style={{ marginTop: 6 }}>
              {found.map((m) => (
                <Pressable
                  key={m.id}
                  onPress={() => addCoin(m)}
                  style={[s.infoRow, { paddingVertical: 9 }]}
                  accessibilityRole="button"
                  accessibilityLabel={`Добавить ${m.name}`}
                >
                  <Text style={s.infoKey} numberOfLines={1}>
                    {m.name} · {m.symbol.toUpperCase()}
                  </Text>
                  <Text style={[s.infoVal, { color: C.accent }]}>добавить</Text>
                </Pressable>
              ))}
            </View>
          )}
          {customCoins.length >= MAX_CUSTOM && <Text style={s.emptyHint}>Максимум {MAX_CUSTOM} своих монет</Text>}
        </View>
      )}

      <View style={[s.chartCard, { marginTop: 10 }]}>
        {/* Header: date and price under the finger, otherwise the change over the range */}
        <Text style={s.axisText}>{coinTitle(coin, metas)} · {rangeLabel} · {CURRENCY_WORD[currency]}{chart?.stale ? ' · данные устарели' : ''}</Text>
        {hover ? (
          <Text style={{ color: C.text, fontSize: 16, fontWeight: '800', marginTop: 4 }}>
            {money(hover.price, 0, CURRENCY_CODE[currency])}
            <Text style={{ color: C.dim, fontSize: 12, fontWeight: '600' }}>  {fullDate(hover.t)}</Text>
          </Text>
        ) : (
          <Text style={{ color: changeColor, fontSize: 14, fontWeight: '800', marginTop: 4 }}>
            {change === null ? 'нет данных за период' : `за ${rangeLabel}: ${signedPct(change)}`}
          </Text>
        )}

        <View style={{ marginTop: 8 }}>
          {chartError && !chart ? (
            <Text style={s.emptyHint}>График не загрузился</Text>
          ) : !chart ? (
            <Text style={s.emptyHint}>Загружаем график…</Text>
          ) : pts.length > 1 ? (
            <CryptoChart points={pts} width={chartWidth} height={170} currency={currency} onHover={setHover} />
          ) : (
            <Text style={s.emptyHint}>Нет данных за период</Text>
          )}
        </View>
        <Text style={[s.axisText, { marginTop: 4 }]}>Проведите пальцем по графику — покажем цену на эту дату</Text>

        <View style={s.periodRowEq}>
          {RANGES.map((r) => (
            <Pressable
              key={String(r.v)}
              onPress={() => setRange(r.v)}
              style={[s.periodEq, range === r.v && s.periodBtnActive]}
              accessibilityRole="button"
            >
              <Text style={[s.periodText, range === r.v && s.periodTextActive]} numberOfLines={1} adjustsFontSizeToFit>{r.label}</Text>
            </Pressable>
          ))}
        </View>

        {/* Reference text always at the bottom of the block */}
        <Text style={[s.footer, { marginTop: 12, marginBottom: 0 }]}>
          Курсы справочные, источник — CoinGecko, обновление раз в минуту. Криптовалюты — высокорисковый актив,
          возможна полная потеря вложенных средств. Это не индивидуальная инвестиционная рекомендация.
        </Text>
      </View>
    </>
  );
};

// ============================================================================

// ==============================================================================
