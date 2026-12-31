// Полноэкранный инфо-экран криптовалюты в стиле бирж:
// большая цена, изменение 24ч, статистика, график, периоды.
// Только просмотр: нижних кнопок-действий нет.
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Modal,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { MotionPressable } from './Motion';
import Svg, { Circle, Defs, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';

import {
  fetchCoinCandles,
  fetchCoinChart,
  fetchCoinQuotes,
  type Cached,
  type ChartRange,
  type CoinCandle,
  type CoinChartPoint,
  type CoinMeta,
  type CoinQuote,
} from '../api/crypto';
import { CandleChart } from './CandleChart';

import { C } from '../theme';
import { s } from '../styles';
import { fmt, moneyShort, signedPct } from '../utils/format';

export type CryptoCurrency = 'rub' | 'usd';
const CURRENCY_CODE: Record<CryptoCurrency, string> = { rub: 'RUB', usd: 'USD' };

const RANGES: Array<{ v: ChartRange; label: string }> = [
  { v: 7, label: '7 д' },
  { v: 30, label: '30 д' },
  { v: 90, label: '90 д' },
  { v: 180, label: '6 мес' },
  { v: 365, label: '1 год' },
];

const fullDate = (t: number): string => {
  const d = new Date(t);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
};

const priceText = (n: number, currency: string): string => {
  const abs = Math.abs(n);
  const digits = abs >= 1000 ? 0 : abs >= 1 ? 2 : abs >= 0.01 ? 4 : 6;
  return `${fmt(n, digits)}${currency === 'USD' ? ' $' : ' ₽'}`;
};

// График с подписями экстремумов и цены: под палец попадает дата.
const BigChart: React.FC<{
  points: CoinChartPoint[];
  width: number;
  height: number;
  onPick: (p: CoinChartPoint | null) => void;
}> = ({ points, width, height, onPick }) => {
  const [active, setActive] = useState<number | null>(null);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const fillId = `bigChartFill-${uid}`;
  // Колбэк родителя может быть новой функцией каждый рендер — держим актуальный в ref
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;
  useEffect(() => {
    setActive(null);
    onPickRef.current(null);
  }, [points]);

  const hasGeom = width > 0 && height > 0 && points.length >= 2;
  if (!hasGeom) return null;
  const pad = { l: 8, r: 8, t: 16, b: 18 };
  const w = Math.max(width - pad.l - pad.r, 1);
  const h = Math.max(height - pad.t - pad.b, 1);
  const min = Math.min(...points.map((p) => p.price));
  const max = Math.max(...points.map((p) => p.price));
  const range = max - min || 1;
  const t0 = points[0].t;
  const t1 = points[points.length - 1].t;
  const span = t1 - t0 || 1;
  const xOf = (t: number) => pad.l + ((t - t0) / span) * w;
  const yOf = (v: number) => pad.t + h - ((v - min) / range) * h;
  const up = points[points.length - 1].price >= points[0].price;
  const color = up ? C.green : C.red;
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(p.t).toFixed(1)} ${yOf(p.price).toFixed(1)}`).join(' ');
  const bottom = (pad.t + h).toFixed(1);
  const area = `${line} L${(pad.l + w).toFixed(1)} ${bottom} L${pad.l} ${bottom} Z`;

  const idxAt = (x: number) => {
    const t = t0 + Math.min(Math.max((x - pad.l) / w, 0), 1) * span;
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(points[i].t - t) < Math.abs(points[best].t - t)) best = i;
    return best;
  };
  const act = active !== null && active < points.length ? points[active] : null;
  const last = points[points.length - 1];

  return (
    <View
      style={{ width, height }}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={(e) => {
        const i = idxAt(e.nativeEvent.locationX);
        setActive(i);
        onPick(points[i]);
      }}
      onResponderMove={(e) => {
        const i = idxAt(e.nativeEvent.locationX);
        setActive(i);
        onPick(points[i]);
      }}
      onResponderRelease={() => {
        setActive(null);
        onPick(null);
      }}
    >
      <Svg width={width} height={height} pointerEvents="none">
        <Defs>
          <LinearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={color} stopOpacity={0.28} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Path d={area} fill={`url(#${fillId})`} />
        <Path d={line} stroke={color} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        {act && (
          <>
            <Path d={`M${xOf(act.t).toFixed(1)} ${pad.t} L${xOf(act.t).toFixed(1)} ${bottom}`} stroke={C.dim} strokeWidth={1} strokeDasharray="3 3" />
            <Circle cx={xOf(act.t)} cy={yOf(act.price)} r={4.5} fill={C.text} />
          </>
        )}
        <Circle cx={xOf(last.t)} cy={yOf(last.price)} r={3.5} fill={color} />
        <SvgText x={pad.l} y={height - 2} fill={C.dim} fontSize={10} textAnchor="start">
          {fullDate(t0)}
        </SvgText>
        <SvgText x={width - pad.r} y={height - 2} fill={C.dim} fontSize={10} textAnchor="end">
          {fullDate(t1)}
        </SvgText>
      </Svg>
    </View>
  );
};

export const CryptoDetailScreen: React.FC<{
  coinId: string;
  metas: CoinMeta[];
  currency: CryptoCurrency;
  initialDays?: ChartRange;
  onClose: () => void;
}> = ({ coinId, metas, currency, initialDays = 30, onClose }) => {
  const { width } = useWindowDimensions();
  const [range, setRange] = useState<ChartRange>(initialDays);
  const [q, setQ] = useState<Cached<CoinQuote[]> | null>(null);
  const [chart, setChart] = useState<Cached<CoinChartPoint[]> | null>(null);
  const [candles, setCandles] = useState<CoinCandle[] | null>(null);
  const [picked, setPicked] = useState<CoinChartPoint | null>(null);
  const [pickedCandle, setPickedCandle] = useState<CoinCandle | null>(null);

  const meta = metas.find((m) => m.id === coinId);
  const title = meta ? `${meta.name}` : coinId;
  const symbol = meta ? meta.symbol.toUpperCase() : coinId.slice(0, 4).toUpperCase();

  useEffect(() => {
    let cancelled = false;
    setQ(null);
    fetchCoinQuotes([coinId])
      .then((r) => !cancelled && setQ(r))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [coinId]);

  useEffect(() => {
    let cancelled = false;
    setChart(null);
    setCandles(null);
    fetchCoinChart(coinId, range, currency)
      .then((r) => !cancelled && setChart(r))
      .catch(() => undefined);
    fetchCoinCandles(coinId, range, currency)
      .then((r) => !cancelled && setCandles(r.data))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [coinId, range, currency]);

  const quote = q?.data.find((x) => x.id === coinId);
  const pts = useMemo(() => chart?.data ?? [], [chart]);
  const change = useMemo(() => {
    if (pts.length < 2) return null;
    const a = pts[0].price;
    const b = pts[pts.length - 1].price;
    return a > 0 ? (b / a - 1) * 100 : null;
  }, [pts]);

  const price = currency === 'usd' ? quote?.usd : quote?.rub;
  const changeColor = (change ?? quote?.change24h ?? 0) >= 0 ? C.green : C.red;

  const stat = (label: string, value: string) => (
    <View style={s.infoRow}>
      <Text style={s.infoKey}>{label}</Text>
      <Text style={s.infoVal} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
        {value}
      </Text>
    </View>
  );

  const chartW = Math.max(width - 32, 100);

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10 }}>
          <MotionPressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Назад">
            <Text style={{ color: C.accent, fontSize: 15, fontWeight: '600' }}>← Назад</Text>
          </MotionPressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}>
          <Text style={{ color: C.text, fontSize: 22, fontWeight: '700' }} numberOfLines={1}>
            {title}
          </Text>
          <Text style={{ color: C.dim, fontSize: 13, fontWeight: '600', marginTop: 2 }}>{symbol}</Text>

          {price !== undefined && price > 0 ? (
            <Text style={{ color: C.text, fontSize: 30, fontWeight: '700', marginTop: 10 }} numberOfLines={1} adjustsFontSizeToFit>
              {priceText(price, CURRENCY_CODE[currency])}
            </Text>
          ) : (
            <Text style={{ color: C.dim, fontSize: 24, marginTop: 10 }}>—</Text>
          )}
          <Text style={{ color: changeColor, fontSize: 15, fontWeight: '600', marginTop: 4 }}>
            {change !== null ? `за период: ${signedPct(change)}` : quote ? `24ч: ${signedPct(quote.change24h)}` : ''}
          </Text>

          <View style={{ marginTop: 10 }}>
            {candles && candles.length > 1 ? (
              <CandleChart
                candles={candles}
                width={chartW}
                height={250}
                currency={CURRENCY_CODE[currency]}
                hint="Свечи: двумя пальцами — масштаб, свайпом — сдвиг, тап — цена свечи"
                onPick={(c) => {
                  setPickedCandle(c);
                  setPicked(c ? { t: c.t, price: c.c } : null);
                }}
              />
            ) : chart && pts.length > 1 ? (
                <BigChart points={pts} width={chartW} height={220} onPick={setPicked} />
            ) : (
              <Text style={s.emptyHint}>{chart ? 'Нет данных за период' : 'Загружаем график…'}</Text>
            )}
          </View>
          <Text style={{ color: C.dim, fontSize: 12, marginTop: 4 }}>
            {pickedCandle
              ? `${fullDate(pickedCandle.t)}  откр. ${priceText(pickedCandle.o, CURRENCY_CODE[currency])} · макс. ${priceText(pickedCandle.h, CURRENCY_CODE[currency])} · мин. ${priceText(pickedCandle.l, CURRENCY_CODE[currency])} · закр. ${priceText(pickedCandle.c, CURRENCY_CODE[currency])}`
              : picked
                ? `${priceText(picked.price, CURRENCY_CODE[currency])}  ${fullDate(picked.t)}`
                : candles && candles.length > 1
                  ? 'Двумя пальцами — масштаб, свайпом — сдвиг, тап — свеча'
                  : 'Проведите пальцем по графику — цена на дату'}
          </Text>

          <View style={s.periodRowEq}>
            {RANGES.map((r) => (
              <MotionPressable
                key={String(r.v)}
                onPress={() => setRange(r.v)}
                style={[s.periodEq, range === r.v && s.periodBtnActive]}
                accessibilityRole="button"
              >
                <Text style={[s.periodText, range === r.v && s.periodTextActive]} numberOfLines={1} adjustsFontSizeToFit>
                  {r.label}
                </Text>
              </MotionPressable>
            ))}
          </View>

          <View style={[s.card, { marginTop: 14 }]}>
            {stat('Изменение 24ч', quote ? signedPct(quote.change24h) : '—')}
            {stat('Минимум за период', pts.length ? moneyShort(Math.min(...pts.map((p) => p.price)), CURRENCY_CODE[currency]) : '—')}
            {stat('Максимум за период', pts.length ? moneyShort(Math.max(...pts.map((p) => p.price)), CURRENCY_CODE[currency]) : '—')}
            {stat('Цена в рублях', quote ? priceText(quote.rub, 'RUB') : '—')}
            {stat('Цена в долларах', quote ? priceText(quote.usd, 'USD') : '—')}
          </View>

          <Text style={[s.footer, { marginTop: 14 }]}>
            Курсы справочные, источник — CoinGecko. Криптовалюты — высокорисковый актив, возможна полная потеря средств.
          </Text>
        </ScrollView>
      </View>
    </Modal>
  );
};
