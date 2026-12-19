// Свечной график на react-native-trading-charts (нативный OpenGL-рендер: пан,
// pinch-зум, кроссхейр и тултип обрабатываются движком нативно).
// Публичный интерфейс (candles/width/height/currency/hint/onPick) оставлен
// прежним, поэтому оба экрана (крипта и портфель) переключаются без правок.
import React, { useEffect, useMemo, useRef } from 'react';
import { Text, View } from 'react-native';
import {
  TradingCharts,
  TradingChartsView,
  type OhlcCandle,
} from 'react-native-trading-charts';

import { C } from '../theme';
import { fmt } from '../utils/format';

export interface Ohlc {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v?: number;
}

const dmy = (t: number): string => {
  const d = new Date(t);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
};

const priceFmt = (v: number, currency: string): string => {
  const abs = Math.abs(v);
  const digits = abs >= 1000 ? 0 : abs >= 1 ? 2 : abs >= 0.01 ? 4 : 6;
  return `${fmt(v, digits)}${currency === 'USD' ? ' $' : currency === 'RUB' ? ' ₽' : ''}`;
};

export const CandleChart: React.FC<{
  candles: Ohlc[];
  width: number;
  height: number;
  currency: string;
  hint?: string;
  onPick?: (c: Ohlc | null) => void;
}> = ({ candles, width, height, currency, hint, onPick }) => {
  const chartId = useMemo(
    () => `yc-${Math.random().toString(36).slice(2, 10)}`,
    [],
  );
  // Фон графика — плотный цвет карточки.
  // В теме «Стекло» card2 — полупрозрачная плёнка rgba(...), а нативный движок
  // ждёт #RRGGBB: он вызывал parseChartColor с toLong(16) и не рисовал фон
  // (либо падал), из-за чего поле графика оставалось чёрным. Берём плотный chartBg.
  // Читаем в рендере: при смене темы (стекло/не стекло) цвет должен обновиться
  const bg = C.chartBg;

  // Приводим свечи к формату библиотеки: валидные OHLC с неубыванием времени.
  const nativeCandles = useMemo<OhlcCandle[]>(() => {
    const out: OhlcCandle[] = [];
    let prev = -Infinity;
    for (const c of candles) {
      const ts = Math.round(c.t);
      if (ts <= prev) continue;
      const o = Number.isFinite(c.o) ? c.o : c.c;
      const h = Math.max(Number.isFinite(c.h) ? c.h : o, o, c.c);
      const l = Math.min(Number.isFinite(c.l) ? c.l : o, o, c.c);
      if (!Number.isFinite(o) || !Number.isFinite(c.c)) continue;
      out.push({ timestamp: ts, open: o, high: h, low: l, close: c.c, volume: c.v });
      prev = ts;
    }
    return out;
  }, [candles]);

  // Загружаем историю в нативный движок при смене данных/диапазона.
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;
  // Повторяем setHistory при появлении view: первый вызов мог уйти до
  // монтирования нативной вьюхи и потеряться в очереди
  const pushHistory = () => {
    if (!nativeCandles.length) return;
    try {
      TradingCharts.setHistory(chartId, nativeCandles);
    } catch {
      // движок мог быть ещё не готов — следующая отрисовка повторит
    }
  };
  useEffect(() => {
    pushHistory();
    return () => {
      try {
        TradingCharts.clear(chartId);
      } catch {
        // очистка не критична
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chartId, nativeCandles]);

  // Период задаётся по медианному шагу свечей: день или час.
  const resolution = useMemo(() => {
    const arr = nativeCandles;
    if (arr.length < 2) return { unit: 'day' as const };
    const gaps: number[] = [];
    for (let i = 1; i < Math.min(arr.length, 12); i += 1) gaps.push(arr[i].timestamp - arr[i - 1].timestamp);
    gaps.sort((a, b) => a - b);
    const med = gaps[Math.floor(gaps.length / 2)] || 86_400_000;
    return med <= 3_600_000 ? { unit: 'hour' as const } : { unit: 'day' as const };
  }, [nativeCandles]);
  const visibleCount = Math.min(nativeCandles.length, 40);
  const last = nativeCandles[nativeCandles.length - 1];

  return (
    <View style={{ width, height, backgroundColor: bg, borderRadius: 12, overflow: 'hidden' }}>
      <TradingChartsView
        chartId={chartId}
        style={{ width, height, backgroundColor: bg }}
        onLayout={pushHistory}
        resolution={resolution}
        initialVisibleCount={visibleCount > 0 ? visibleCount : 1}
        defaultScale={1.15}
        series={{ type: 'candlestick' }}
        theme={{
          backgroundColor: bg,
          gridColor: C.line,
          axisTextColor: C.dim,
          upColor: C.green,
          downColor: C.red,
          crosshairColor: C.accent,
          tooltipBackgroundColor: C.card,
          tooltipTextColor: C.text,
        }}
        appearance={{
          backgroundColor: bg,
          grid: { color: C.line, opacity: 0.5 },
          candles: { upColor: C.green, downColor: C.red, radius: 2 },
          xAxis: { text: { color: C.dim, fontSize: 10 } },
          yAxis: { text: { color: C.dim, fontSize: 10 } },
        }}
        gestures={{ pan: true, zoom: true, yAxisScale: false }}
        crosshair={{
          enabled: true,
          showTooltip: true,
          lineStyle: 'dashed',
          tooltipFields: ['open', 'high', 'low', 'close', 'changePercent'],
        }}
        currentPrice={
          last
            ? { visible: true, showLabel: true, pinToEdge: true }
            : { visible: false }
        }
        onSelectedCandleChange={(c) => {
          const pick = c
            ? {
                t: c.timestamp,
                o: c.open,
                h: c.high,
                l: c.low,
                c: c.close,
                v: c.volume,
              }
            : null;
          onPickRef.current?.(pick);
        }}
      />
      {hint ? (
        <Text
          style={{
            position: 'absolute',
            top: 4,
            left: 6,
            right: 6,
            fontSize: 10,
            color: C.dim,
          }}
          numberOfLines={1}
        >
          {hint}
        </Text>
      ) : null}
      {last ? (
        <Text
          style={{
            position: 'absolute',
            top: 4,
            right: 8,
            fontSize: 11,
            color: C.text,
            fontWeight: '600',
          }}
          numberOfLines={1}
        >
          {dmy(last.timestamp)} · {priceFmt(last.close, currency)}
        </Text>
      ) : null}
    </View>
  );
};

export const buildCandles = (
  points: Array<{ t: number; price: number }>,
  group = 1,
): Ohlc[] => {
  if (!points.length) return [];
  const out: Ohlc[] = [];
  for (let i = 0; i < points.length; i += group) {
    const chunk = points.slice(i, i + group);
    if (!chunk.length) continue;
    const o = chunk[0].price;
    const c = chunk[chunk.length - 1].price;
    const h = Math.max(...chunk.map((p) => p.price));
    const l = Math.min(...chunk.map((p) => p.price));
    out.push({
      t: chunk[0].t,
      o,
      h,
      l,
      c,
    });
  }
  return out;
};
