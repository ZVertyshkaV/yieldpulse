
// "Cryptocurrencies" block: BTC and ETH in the selected currency, an interactive chart
// with price labels for 7 days up to the whole history. Source text goes to the bottom.
import React, { useEffect, useState } from 'react';
import { GestureResponderEvent, Pressable, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';

import {
  type Cached,
  type ChartRange,
  type CoinChartPoint,
  type CoinId,
  type CoinQuote,
  fetchCoinChart,
  fetchCoinQuotes,
} from '../api/crypto';
import { C } from '../theme';
import { s } from '../styles';
import { money, moneyShort, signedPct } from '../utils/format';
import { Pill } from './ui';

const DAY_MS = 24 * 60 * 60 * 1000;
const NAMES: Record<CoinId, string> = { bitcoin: 'Bitcoin · BTC', ethereum: 'Ethereum · ETH' };
const RANGES: Array<{ v: ChartRange; label: string; days: number }> = [
  { v: 7, label: '7 д', days: 7 },
  { v: 30, label: '30 д', days: 30 },
  { v: 90, label: '90 д', days: 90 },
  { v: 180, label: '6 мес', days: 180 },
  { v: 365, label: '1 год', days: 365 },
  { v: 'max', label: 'Всё', days: 0 },
];

export type CryptoCurrency = 'rub' | 'usd';
const CURRENCY_CODE: Record<CryptoCurrency, string> = { rub: 'RUB', usd: 'USD' };
const CURRENCY_WORD: Record<CryptoCurrency, string> = { rub: 'в ₽', usd: 'в $' };

// Change over the last ms milliseconds based on chart points; 0 ms = the whole series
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
  const track = (e: GestureResponderEvent) => setActive(indexAt(e.nativeEvent.locationX));
  const clear = () => setActive(null);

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

export const CryptoSection: React.FC<{ currency: CryptoCurrency }> = ({ currency }) => {
  const { width } = useWindowDimensions();
  const [quotes, setQuotes] = useState<Cached<CoinQuote[]> | null>(null);
  const [quotesError, setQuotesError] = useState(false);
  const [coin, setCoin] = useState<CoinId>('bitcoin');
  const [range, setRange] = useState<ChartRange>(365);
  const [chart, setChart] = useState<Cached<CoinChartPoint[]> | null>(null);
  const [chartError, setChartError] = useState(false);
  const [hover, setHover] = useState<CoinChartPoint | null>(null);

  // Quotes: at once and then every 60 seconds (fetchCoinQuotes caches for 60 seconds too)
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

  const days = RANGES.find((r) => r.v === range)?.days ?? 0;
  const pts = chart?.data ?? [];
  const change = pts.length > 1 ? changeSince(pts, days * DAY_MS) : null;
  const chartWidth = Math.max(width - 64, 100);

  // The selected currency is the main number, the other one is a subtitle
  const main = (q: CoinQuote) => (currency === 'usd' ? money(q.usd, 0, 'USD') : money(q.rub, 0, 'RUB'));
  const secondary = (q: CoinQuote) => (currency === 'usd' ? money(q.rub, 0, 'RUB') : money(q.usd, 2, 'USD'));

  const changeColor = change === null ? C.dim : change >= 0 ? C.green : C.red;
  const rangeLabel = range === 'max' ? 'всё время' : days >= 365 ? `${days / 365} год` : `${days} дней`;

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
              return (
                <Pressable
                  key={q.id}
                  onPress={() => setCoin(q.id)}
                  style={[s.card, s.statCard, on && { borderColor: C.accent }]}
                  accessibilityRole="button"
                >
                  <Text style={s.statLabel}>{NAMES[q.id]}</Text>
                  <Text style={s.statValue} numberOfLines={1} adjustsFontSizeToFit>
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

      <View style={s.chartCard}>
        {/* Header: date and price under the finger, otherwise the change over the range */}
        <Text style={s.axisText}>{NAMES[coin]} · {rangeLabel} · {CURRENCY_WORD[currency]}{chart?.stale ? ' · данные устарели' : ''}</Text>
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

        <View style={s.periodRow}>
          {RANGES.map((r) => (
            <Pressable
              key={String(r.v)}
              onPress={() => setRange(r.v)}
              style={[s.periodBtn, range === r.v && s.periodBtnActive]}
              accessibilityRole="button"
            >
              <Text style={[s.periodText, range === r.v && s.periodTextActive]}>{r.label}</Text>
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
