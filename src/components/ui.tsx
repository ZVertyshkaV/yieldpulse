
// Небольшие переиспользуемые компоненты интерфейса
import React, { useMemo, useRef, useState } from 'react';
import {
  GestureResponderEvent,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import type { HistoryPoint, Slice } from '../types';
import { C } from '../theme';
import { money, signedPct } from '../utils/format';

// Значок с процентом изменения
export const Pill: React.FC<{ value: number }> = ({ value }) => {
  const up = value >= 0;
  return (
    <View
      style={[
        s.pill,
        { backgroundColor: up ? 'rgba(14,203,129,0.14)' : 'rgba(246,70,93,0.14)' },
      ]}
      accessibilityLabel={`${up ? 'рост' : 'падение'} ${signedPct(value)}`}
    >
      <Text style={[s.pillText, { color: up ? C.green : C.red }]}>
        {up ? '\u25B2' : '\u25BC'} {signedPct(value)}
      </Text>
    </View>
  );
};

// Путь линии для мини-графика
export const sparkPath = (values: number[], w: number, h: number): string => {
  if (values.length < 2 || w <= 0 || h <= 0) return '';
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  return values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - ((v - min) / range) * h;
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
};

// Мини-график со заливкой
export const Sparkline: React.FC<{ data: number[]; width: number; height: number }> = ({
  data,
  width,
  height,
}) => {
  if (data.length < 2 || width <= 0 || height <= 0) {
    return <View style={{ height: Math.max(height || 1, 1) }} />;
  }

  const up = data[data.length - 1] >= data[0];
  const color = up ? C.green : C.red;
  const gid = up ? 'sparkUp' : 'sparkDown';
  const line = sparkPath(data, width, height);
  const area = `${line} L${width} ${height} L0 ${height} Z`;

  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity={0.35} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Path d={area} fill={`url(#${gid})`} />
      <Path
        d={line}
        stroke={color}
        strokeWidth={2.2}
        fill="none"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </Svg>
  );
};

// Кольцевая диаграмма распределения
export const Donut: React.FC<{ data: Slice[]; size: number }> = ({ data, size }) => {
  const stroke = 18;
  const r = Math.max((size - stroke) / 2, 1);
  const circumference = 2 * Math.PI * r;
  const visible = data.filter((d) => d.value > 0);
  const total = visible.reduce((acc, d) => acc + d.value, 0);

  let offset = 0;

  return (
    <Svg width={size} height={size}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.card2} strokeWidth={stroke} fill="none" />
      {total > 0 &&
        visible.map((d, i) => {
          const dash = (d.value / total) * circumference;
          const el = (
            <Circle
              key={`${d.label}-${i}`}
              cx={size / 2}
              cy={size / 2}
              r={r}
              stroke={d.color}
              strokeWidth={stroke}
              fill="none"
              strokeDasharray={`${Math.max(dash - 2, 0.5)} ${circumference}`}
              strokeDashoffset={-offset}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          );
          offset += dash;
          return el;
        })}
    </Svg>
  );
};

// Индекс точки по горизонтальной координате касания
const indexAt = (x: number, w: number, n: number): number => {
  if (n < 2 || w <= 0) return 0;
  const i = Math.round((x / w) * (n - 1));
  return Math.min(Math.max(i, 0), n - 1);
};

const dmy = (t: number): string => {
  const d = new Date(t);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${p(d.getUTCDate())}.${p(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`;
};

// Скользящее среднее: гасит дневные колебания, чтобы линия не дёргалась
export const smoothPoints = (pts: HistoryPoint[], k = 5): HistoryPoint[] => {
  if (pts.length < 3 || k <= 1) return pts;
  const h = Math.floor(k / 2);
  return pts.map((p, i) => {
    const from = Math.max(0, i - h);
    const to = Math.min(pts.length - 1, i + h);
    let sv = 0;
    let si = 0;
    let c = 0;
    for (let j = from; j <= to; j++) {
      sv += pts[j].value;
      si += pts[j].invested;
      c++;
    }
    return { t: p.t, value: sv / c, invested: si / c };
  });
};

// График: сплошная линия — стоимость портфеля, пунктир — вложено без прибыли.
// Вверху — изменение за период. Касание: дата и значения. Два пальца: диапазон.
export const HistoryChart: React.FC<{
  points: HistoryPoint[];
  width: number;
  height: number;
  currency: string;
  startValue: number;
  endValue: number;
  periodLabel: string;
}> = ({ points, width, height, currency, startValue, endValue, periodLabel }) => {
  const [active, setActive] = useState<number | null>(null);
  const [range, setRange] = useState<[number, number] | null>(null);
  const n = points.length;
  // Последняя X-координата пальца: курсор обновляется не чаще, чем раз в 10 px пути,
  // иначе подпись даты и цены дёргается на каждом пикселе движения
  const lastXRef = useRef<number | null>(null);

  const pan = useMemo(() => {
    const track = (e: GestureResponderEvent) => {
      const ts = e.nativeEvent.touches;
      if (ts.length >= 2) {
        const a = indexAt(ts[0].locationX, width, n);
        const b = indexAt(ts[1].locationX, width, n);
        setRange([Math.min(a, b), Math.max(a, b)]);
        setActive(null);
        lastXRef.current = null;
      } else if (ts.length === 1 && n > 1 && width > 0) {
        const x = ts[0].locationX;
        const prevX = lastXRef.current;
        // Пока палец не прошёл 10 px — оставляем прежнюю точку
        if (prevX !== null && Math.abs(x - prevX) < 10) return;
        lastXRef.current = x;
        const next = Math.min(Math.max(Math.round((x / width) * (n - 1)), 0), n - 1);
        setActive(next);
      }
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (e, g) =>
        e.nativeEvent.touches.length >= 2 || Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: track,
      onPanResponderMove: track,
      onPanResponderTerminate: () => setActive(null),
    });
  }, [width, n]);

  if (n < 2) return null;

  const all = points.flatMap((p) => [p.value, p.invested]);
  const min = Math.min(...all);
  const max = Math.max(...all);
  const scaleRange = max - min || 1;
  const xOf = (i: number) => (i / (n - 1)) * width;
  const yOf = (v: number) => height - ((v - min) / scaleRange) * height;
  const pathOf = (vals: number[]) =>
    vals.map((v, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)} ${yOf(v).toFixed(1)}`).join(' ');

  const valueLine = pathOf(points.map((p) => p.value));
  const investLine = pathOf(points.map((p) => p.invested));
  const area = `${valueLine} L${width} ${height} L0 ${height} Z`;

  const up = endValue >= startValue;
  const color = up ? C.green : C.red;
  const diff = endValue - startValue;
  const diffPct = startValue > 0 ? (diff / startValue) * 100 : 0;

  const cur = active !== null ? points[active] : null;
  const rA = range ? points[range[0]] : null;
  const rB = range ? points[range[1]] : null;
  const rDiff = rA && rB ? rB.value - rA.value : 0;
  const rPct = rA && rA.value > 0 ? (rDiff / rA.value) * 100 : 0;

  let hint = 'Проведите пальцем по графику или двумя пальцами выберите диапазон';
  if (rA && rB) {
    hint = `${dmy(rA.t)} — ${dmy(rB.t)}: ${rDiff >= 0 ? '+' : ''}${money(rDiff, 0, currency)} (${signedPct(rPct)})`;
  } else if (cur) {
    hint = `${dmy(cur.t)} · стоимость ${money(cur.value, 0, currency)} · вложено ${money(cur.invested, 0, currency)}`;
  }

  return (
    <View>
      <Text style={{ color, fontSize: 14, fontWeight: '800' }}>
        за {periodLabel}: {diff >= 0 ? '+' : ''}
        {money(diff, 0, currency)} ({signedPct(diffPct)})
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', height: 20, marginVertical: 4 }}>
        <Text style={{ flex: 1, fontSize: 12, color: C.dim }} numberOfLines={1}>
          {hint}
        </Text>
        {range && (
          <Pressable onPress={() => setRange(null)} hitSlop={10} accessibilityRole="button">
            <Text style={{ color: C.accent, fontSize: 12, fontWeight: '600' }}>сбросить</Text>
          </Pressable>
        )}
      </View>
      <View {...pan.panHandlers} style={{ width, height }}>
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id="histFill" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={color} stopOpacity={0.3} />
              <Stop offset="1" stopColor={color} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          {range && (
            <Rect
              x={xOf(range[0])}
              y={0}
              width={Math.max(xOf(range[1]) - xOf(range[0]), 0)}
              height={height}
              fill={C.accent}
              fillOpacity={0.12}
            />
          )}
          <Path d={area} fill="url(#histFill)" />
          <Path d={investLine} stroke={C.dim} strokeWidth={1.5} strokeDasharray="4 4" fill="none" />
          <Path
            d={valueLine}
            stroke={color}
            strokeWidth={2.2}
            fill="none"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {range && (
            <>
              <Path d={`M${xOf(range[0])} 0 L${xOf(range[0])} ${height}`} stroke={C.accent} strokeWidth={1.5} />
              <Path d={`M${xOf(range[1])} 0 L${xOf(range[1])} ${height}`} stroke={C.accent} strokeWidth={1.5} />
            </>
          )}
          {cur && active !== null && !range && (
            <>
              <Path d={`M${xOf(active)} 0 L${xOf(active)} ${height}`} stroke={C.dim} strokeWidth={1} />
              <Circle cx={xOf(active)} cy={yOf(cur.value)} r={4} fill={color} />
            </>
          )}
        </Svg>
      </View>
      <View style={{ flexDirection: 'row', gap: 14, marginTop: 8 }}>
        <Text style={{ color, fontSize: 11 }}>━ стоимость портфеля</Text>
        <Text style={{ color: C.dim, fontSize: 11 }}>┅ вложено без прибыли</Text>
      </View>
    </View>
  );
};

const s = StyleSheet.create({
  pill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 7 },
  pillText: { fontSize: 12.5, fontWeight: '700' },
});

// ============================================================================

// ==============================================================================

// ==============================================================================
