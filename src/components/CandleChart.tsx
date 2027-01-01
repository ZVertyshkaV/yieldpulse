// Безопасный SVG-свечной график.
// Не использует нативный OpenGL-модуль: он мог ронять Android Activity
// при переключении режима, оставляя чёрный экран.
import React, { useMemo, useState } from 'react';
import { PanResponder, Text, View } from 'react-native';
import Svg, { Circle, Line, Rect } from 'react-native-svg';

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
  if (!Number.isFinite(d.getTime())) return '—';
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
  const safeWidth = Number.isFinite(width) ? Math.max(100, width) : 320;
  const safeHeight = Number.isFinite(height) ? Math.max(120, height) : 200;
  const plot = useMemo(() => {
    // Сначала ограничиваем объём отображаемых свечей, затем считаем диапазон.
    // Math.min(...hugeArray) / Math.max(...hugeArray) переполняют стек аргументов
    // на длинной истории портфеля и могли ронять весь экран Android.
    const clean = candles
      .filter((c) =>
        Number.isFinite(c.t) &&
        Number.isFinite(c.o) &&
        Number.isFinite(c.h) &&
        Number.isFinite(c.l) &&
        Number.isFinite(c.c) &&
        c.o > 0 && c.h > 0 && c.l > 0 && c.c > 0 &&
        c.h >= Math.max(c.o, c.c, c.l) &&
        c.l <= Math.min(c.o, c.c, c.h),
      )
      .sort((a, b) => a.t - b.t)
      .filter((c, i, arr) => i === 0 || c.t > arr[i - 1].t)
      .slice(-72);
    if (!clean.length) return { candles: [], min: 0, max: 1, last: null as Ohlc | null };
    let min = Infinity;
    let max = -Infinity;
    for (const candle of clean) {
      if (candle.l < min) min = candle.l;
      if (candle.h > max) max = candle.h;
    }
    if (max <= min) {
      const pad = Math.max(Math.abs(max) * 0.01, 0.01);
      min -= pad;
      max += pad;
    } else {
      const pad = (max - min) * 0.08;
      min -= pad;
      max += pad;
    }
    return { candles: clean, min, max, last: clean[clean.length - 1] };
  }, [candles]);

  const left = 8;
  const right = 8;
  const top = 25;
  const bottom = 22;
  const plotWidth = Math.max(1, safeWidth - left - right);
  const plotHeight = Math.max(1, safeHeight - top - bottom);
  const y = (value: number) => top + ((plot.max - value) / (plot.max - plot.min)) * plotHeight;
  const count = plot.candles.length;
  const slot = count ? plotWidth / count : plotWidth;
  const bodyWidth = Math.max(2, Math.min(9, slot * 0.62));
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const selected = selectedIndex !== null ? plot.candles[selectedIndex] ?? null : null;
  React.useEffect(() => {
    setSelectedIndex(null);
    onPick?.(null);
  }, [candles, onPick]);
  const pan = useMemo(() => {
    const pick = (x: number) => {
      if (!plot.candles.length) return;
      const ratio = Math.min(Math.max((x - left) / plotWidth, 0), 1);
      const index = Math.min(plot.candles.length - 1, Math.max(0, Math.round(ratio * (plot.candles.length - 1))));
      setSelectedIndex(index);
      onPick?.(plot.candles[index]);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_event, gesture) =>
        Math.abs(gesture.dx) > 7 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
      onPanResponderGrant: (event) => pick(event.nativeEvent.locationX),
      onPanResponderMove: (event) => pick(event.nativeEvent.locationX),
      onPanResponderRelease: () => undefined,
      onPanResponderTerminate: () => undefined,
    });
  }, [plot.candles, plotWidth, onPick]);

  return (
    <View {...pan.panHandlers} style={{ width: safeWidth, height: safeHeight, backgroundColor: C.chartBg, borderRadius: 12, overflow: 'hidden' }}>
      {count ? (
        <Svg width={safeWidth} height={safeHeight}>
          {[0, 1, 2, 3].map((i) => {
            const gy = top + (plotHeight * i) / 3;
            return <Line key={i} x1={left} x2={safeWidth - right} y1={gy} y2={gy} stroke={C.line} strokeWidth={1} />;
          })}
          {plot.candles.map((c, i) => {
            const x = left + slot * (i + 0.5);
            const up = c.c >= c.o;
            const color = up ? C.green : C.red;
            const bodyTop = y(Math.max(c.o, c.c));
            const bodyBottom = y(Math.min(c.o, c.c));
            const bodyHeight = Math.max(1.5, bodyBottom - bodyTop);
            const isSelected = selectedIndex === i;
            return (
              <React.Fragment key={`${c.t}-${i}`}>
                {isSelected && <Line x1={x} x2={x} y1={top} y2={top + plotHeight} stroke={C.accent} strokeWidth={1} strokeDasharray="3 3" />}
                <Line x1={x} x2={x} y1={y(c.h)} y2={y(c.l)} stroke={color} strokeWidth={1.4} />
                <Rect
                  x={x - bodyWidth / 2}
                  y={bodyTop}
                  width={bodyWidth}
                  height={bodyHeight}
                  rx={1}
                  fill={color}
                  stroke={isSelected ? C.text : color}
                  strokeWidth={isSelected ? 1 : 0}
                />
                {isSelected && <Circle cx={x} cy={y(c.c)} r={3} fill={C.text} />}
              </React.Fragment>
            );
          })}
        </Svg>
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: C.dim, fontSize: 12 }}>Нет корректных данных для свечей</Text>
        </View>
      )}
      {selected ? (
        <Text
          style={{ position: 'absolute', top: 4, left: 6, right: 6, fontSize: 9, color: C.text, fontWeight: '600' }}
          numberOfLines={1}
        >
          {dmy(selected.t)} · O {priceFmt(selected.o, currency)} · H {priceFmt(selected.h, currency)} · L {priceFmt(selected.l, currency)} · C {priceFmt(selected.c, currency)}
        </Text>
      ) : hint ? (
        <Text
          style={{ position: 'absolute', top: 4, left: 6, right: plot.last ? 132 : 6, fontSize: 10, color: C.dim }}
          numberOfLines={1}
        >
          {hint}
        </Text>
      ) : null}
      {plot.last && !selected ? (
        <Text
          style={{ position: 'absolute', top: 4, right: 8, maxWidth: 124, fontSize: 11, color: C.text, fontWeight: '600' }}
          numberOfLines={1}
        >
          {dmy(plot.last.t)} · {priceFmt(plot.last.c, currency)}
        </Text>
      ) : null}
    </View>
  );
};

export const buildCandles = (
  points: Array<{ t: number; price: number }>,
  group = 1,
): Ohlc[] => {
  const step = Number.isFinite(group) ? Math.max(1, Math.floor(group)) : 1;
  const clean = points.filter((p) => Number.isFinite(p.t) && Number.isFinite(p.price) && p.price > 0)
    .sort((a, b) => a.t - b.t);
  if (!clean.length) return [];
  const out: Ohlc[] = [];
  for (let i = 0; i < clean.length; i += step) {
    const chunk = clean.slice(i, i + step);
    if (!chunk.length) continue;
    // Open интервала — предыдущее дневное закрытие. Это сохраняет направление
    // движения даже при group=1; иначе каждая однодневная свеча имела бы O=C.
    const o = i > 0 ? clean[i - 1].price : chunk[0].price;
    const c = chunk[chunk.length - 1].price;
    let h = Math.max(o, c);
    let l = Math.min(o, c);
    for (const point of chunk) {
      h = Math.max(h, point.price);
      l = Math.min(l, point.price);
    }
    out.push({ t: chunk[0].t, o, h, l, c });
  }
  return out;
};
