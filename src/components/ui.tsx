
// Небольшие переиспользуемые компоненты интерфейса
import React, { useId, useMemo, useRef, useState } from 'react';
import {
  GestureResponderEvent,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Line, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';

import type { HistoryPoint, Slice } from '../types';
import { C } from '../theme';
import { money, moneyShort, signedPct } from '../utils/format';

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
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const up = data[data.length - 1] >= data[0];
  const color = up ? C.green : C.red;
  const gid = `spark-${uid}`;
  const line = sparkPath(data, width, height);
  const area = `${line} L${width} ${height} L0 ${height} Z`;

  if (data.length < 2 || width <= 0 || height <= 0) {
    return <View style={{ height: Math.max(height || 1, 1) }} />;
  }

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

// Свечной график (OHLC) с интерактивным hover
export type Candle = {
  t: number;
  open: number;
  high: number;
  low: number;
  close: number;
};

export type CandleHover = {
  candle: Candle | null;
  x: number;
};

// Подпись оси X для свечей: на дневном интервале — дата, на часовом — день и время
const axisLabel = (t: number, interval: 'day' | 'hour'): string => {
  const d = new Date(t);
  const p = (x: number) => String(x).padStart(2, '0');
  if (interval === 'hour') return `${p(d.getDate())}.${p(d.getMonth() + 1)} ${p(d.getHours())}:00`;
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}`;
};

export const CandleChart: React.FC<{
  candles: Candle[];
  width: number;
  height: number;
  /** 'hour' — короткий период: подписи «день чч:мм», 'day' — обычная дата */
  interval?: 'day' | 'hour';
  onHover: (h: CandleHover) => void;
}> = ({ candles, width, height, interval = 'day', onHover }) => {
  // Хуки идут до любых return: иначе при смене числа свечей React ругается
  // на «Rendered fewer/more hooks than during the previous render».
  const n = candles.length;
  const pad = { l: 6, r: 6, t: 12, b: interval === 'hour' ? 18 : 16 };
  const w = Math.max(width - pad.l - pad.r, 1);
  const h = Math.max(height - pad.t - pad.b, 1);

  // Глобальные min/max по high/low
  const min = n > 0 ? Math.min(...candles.map((c) => c.low)) : 0;
  const max = n > 0 ? Math.max(...candles.map((c) => c.high)) : 1;
  const priceRange = max - min || 1;
  const t0 = n > 0 ? candles[0].t : 0;
  const t1 = n > 0 ? candles[n - 1].t : 0;

  const xOf = (i: number) => pad.l + (i / (n - 1)) * w;
  const yOf = (v: number) => pad.t + h - ((v - min) / priceRange) * h;
  const candleWidth = Math.max(w / n * 0.6, 1.5);

  // Скользящее среднее для сглаживания hover остаётся только как буфер
  // последних координат: решает липкий курсор (см. ниже), а не среднее.
  const smoothXRef = useRef<number[]>([]);
    // Липкий курсор: свеча меняется, только когда палец ушёл от неё дальше порога.
  // Раньше точка бралась по среднему из 3 последних координат — на быстром свайпе
  // она «запаздывала» и показывала соседнюю дату.
  const stickIdxRef = useRef<number | null>(null);
  const stickXRef = useRef<number | null>(null);
  const JITTER_PX = 3;

  // Смена периода/бумаги меняет число свечей — прибиваем курсор в начало
  React.useEffect(() => {
    stickIdxRef.current = null;
    stickXRef.current = null;
    onHover({ candle: null, x: 0 });
  }, [candles, onHover]);

  const pan = useMemo(() => {
    // Палец ушёл за пределы графика по вертикали — это прокрутка страницы,
    // а не выбор свечи: убираем подпись и не даём ей «залипнуть»
    const MARGIN_PX = 24;
    const clear = () => {
      smoothXRef.current = [];
      stickIdxRef.current = null;
      stickXRef.current = null;
      onHover({ candle: null, x: 0 });
    };
    const handle = (e: GestureResponderEvent) => {
      const ts = e.nativeEvent.touches;
      if (ts.length === 1 && n > 1 && width > 0) {
        const t = ts[0];
        if (t.locationY < -MARGIN_PX || t.locationY > height + MARGIN_PX) {
          clear();
          return;
        }
        const x = t.locationX;
        const lastX = stickXRef.current;
        // Микродрожание пальца игнорируем совсем — свеча не мигает
        if (lastX !== null && Math.abs(x - lastX) < JITTER_PX) return;
        stickXRef.current = x;
        const idx = Math.min(Math.max(Math.round(((x - pad.l) / w) * (n - 1)), 0), n - 1);
        // Одна и та же свеча — не перерисовываем
        if (stickIdxRef.current === idx) return;
        stickIdxRef.current = idx;
        smoothXRef.current = [x];
        onHover({ candle: candles[idx], x: xOf(idx) });
      }
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (e, g) =>
        Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: handle,
      onPanResponderMove: handle,
      onPanResponderRelease: clear,
      onPanResponderTerminate: clear,
    });
    // pad, w, n, xOf are derived from candles/width above
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candles, width, height, onHover]);

  if (candles.length < 2 || width <= 0 || height <= 0) return null;

  return (
    <View {...pan.panHandlers} style={{ width, height }} accessibilityLabel="Свечной график. Проведите пальцем, чтобы увидеть OHLC на дату">
      <Svg width={width} height={height} pointerEvents="none">
        {/* Сетка по Y — 4 линии */}
        {[0, 1, 2, 3].map((i) => {
          const v = min + (priceRange * i) / 3;
          return (
            <Line
              key={i}
              x1={pad.l}
              x2={width - pad.r}
              y1={yOf(v)}
              y2={yOf(v)}
              stroke={C.line}
              strokeWidth={0.5}
            />
          );
        })}
        {/* Свечи */}
        {candles.map((c, i) => {
          const x = xOf(i);
          const isUp = c.close >= c.open;
          const cColor = isUp ? C.green : C.red;
          const bodyTop = yOf(Math.max(c.open, c.close));
          const bodyBottom = yOf(Math.min(c.open, c.close));
          const wickTop = yOf(c.high);
          const wickBottom = yOf(c.low);
          const bodyHeight = Math.max(bodyBottom - bodyTop, 1);
          return (
            <G key={i}>
              {/* Тень (фитиль) */}
              <Line
                x1={x}
                x2={x}
                y1={wickTop}
                y2={wickBottom}
                stroke={cColor}
                strokeWidth={1}
              />
              {/* Тело свечи */}
              <Rect
                x={x - candleWidth / 2}
                y={bodyTop}
                width={candleWidth}
                height={bodyHeight}
                fill={isUp ? cColor : 'none'}
                stroke={cColor}
                strokeWidth={isUp ? 0 : 1.5}
              />
            </G>
          );
        })}
        {/* X-axis dates: start / end */}
        <SvgText x={pad.l} y={height - 2} fill={C.dim} fontSize={10} textAnchor="start">
          {axisLabel(t0, interval)}
        </SvgText>
        <SvgText x={width - pad.r} y={height - 2} fill={C.dim} fontSize={10} textAnchor="end">
          {axisLabel(t1, interval)}
        </SvgText>
      </Svg>
    </View>
  );
};

// Кольцевая диаграмма распределения.
// selected — индекс выбранного сегмента (или null): он выдвигается наружу и
// становится толще, остальные тускнеют до 40%. Тап по кольцу отдаёт индекс
// сегмента в onPress, тап в центр — null (снять выбор).
export const Donut: React.FC<{
  data: Slice[];
  size: number;
  selected?: number | null;
  onPress?: (index: number | null) => void;
}> = ({ data, size, selected = null, onPress }) => {
  const stroke = 18;
  const strokeSel = 24;
  const r = Math.max((size - strokeSel - 6) / 2, 1);
  const circumference = 2 * Math.PI * r;
  const visible = data.filter((d) => d.value > 0);
  const total = visible.reduce((acc, d) => acc + d.value, 0);
  // Тот же индекс, что и в data: фильтр value>0 сдвигал бы позиции
  const withIndex = data.map((d, i) => ({ d, i })).filter((x) => x.d.value > 0);

  let offset = 0;
  // Пустая сумма — пустые дуги: иначе dash = NaN и SVG рисует мусор
  const spans =
    total > 0
      ? withIndex.map(({ d, i }) => {
          const dash = (d.value / total) * circumference;
          const span = { d, i, dash, start: offset };
          offset += dash;
          return span;
        })
      : [];

  // Тап по кольцу → ближайший сегмент. Центр кольца снимает выбор.
  const handlePress = (e: { nativeEvent: { locationX: number; locationY: number } }) => {
    if (!onPress) return;
    const x = e.nativeEvent.locationX - size / 2;
    const y = e.nativeEvent.locationY - size / 2;
    const dist = Math.sqrt(x * x + y * y);
    // Внутри полости кольца — сброс выбора
    if (dist < r - strokeSel / 2 - 2) {
      onPress(null);
      return;
    }
    if (total <= 0) return;
    // Угол от верхней точки по часовой стрелке, как рисуются дуги
    let ang = Math.atan2(x, -y);
    if (ang < 0) ang += 2 * Math.PI;
    const pos = (ang / (2 * Math.PI)) * circumference;
    const hit = spans.find((s) => pos >= s.start && pos < s.start + s.dash) ?? spans[spans.length - 1];
    if (hit) onPress(hit.i);
  };

  return (
    <Svg width={size} height={size} onPress={onPress ? handlePress : undefined}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.card2} strokeWidth={stroke} fill="none" />
      {total > 0 &&
        spans.map(({ d, i, dash }) => {
          const isSel = selected === i;
          const dimmed = selected !== null && !isSel;
          return (
            <Circle
              key={`${d.label}-${i}`}
              cx={size / 2}
              cy={size / 2}
              // Выбранный сегмент чуть выдвигается наружу и толще остальных
              r={isSel ? r + 3 : r}
              stroke={d.color}
              strokeWidth={isSel ? strokeSel : stroke}
              fill="none"
              strokeDasharray={`${Math.max(dash - 2, 0.5)} ${circumference}`}
              strokeDashoffset={-spans.find((s) => s.i === i)!.start}
              opacity={dimmed ? 0.4 : 1}
              strokeLinecap="butt"
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          );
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
  variant?: 'area' | 'line';
}> = ({ points, width, height, currency, startValue, endValue, periodLabel, variant = 'area' }) => {
  const [active, setActive] = useState<number | null>(null);
  const [range, setRange] = useState<[number, number] | null>(null);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const fillId = `histFill-${uid}`;
  const n = points.length;
  const pad = { left: 58, right: 8, top: 10, bottom: 22 };
  const plotWidth = Math.max(width - pad.left - pad.right, 1);
  const plotHeight = Math.max(height - pad.top - pad.bottom, 1);
  const stickXRef = useRef<number | null>(null);
  const jitterPx = 3;

  React.useEffect(() => {
    setRange(null);
    setActive(null);
    stickXRef.current = null;
  }, [points]);

  const indexAt = (x: number): number => {
    const ratio = Math.min(Math.max((x - pad.left) / plotWidth, 0), 1);
    return Math.min(Math.max(Math.round(ratio * (n - 1)), 0), n - 1);
  };

  const pan = useMemo(() => {
    const clear = () => {
      // Одноточечный курсор сбрасывается, выбранный двухпальцевый диапазон
      // остаётся на экране до явного нажатия «сбросить».
      setActive(null);
      stickXRef.current = null;
    };
    const track = (e: GestureResponderEvent) => {
      const touches = e.nativeEvent.touches;
      if (touches.length >= 2 && n > 1) {
        const a = indexAt(touches[0].locationX);
        const b = indexAt(touches[1].locationX);
        setRange([Math.min(a, b), Math.max(a, b)]);
        setActive(null);
        stickXRef.current = null;
      } else if (touches.length === 1 && n > 1) {
        const x = touches[0].locationX;
        const previous = stickXRef.current;
        if (previous !== null && Math.abs(x - previous) < jitterPx) return;
        stickXRef.current = x;
        const next = indexAt(x);
        setRange(null);
        setActive((current) => current === next ? current : next);
      }
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (e, gesture) =>
        e.nativeEvent.touches.length >= 2 ||
        (Math.abs(gesture.dx) > 8 && Math.abs(gesture.dx) > Math.abs(gesture.dy)),
      onPanResponderTerminationRequest: () => true,
      onPanResponderGrant: track,
      onPanResponderMove: track,
      onPanResponderRelease: clear,
      onPanResponderTerminate: clear,
    });
    // Geometry is fixed for this responder instance; indexAt uses the same dimensions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, width, height]);

  if (n < 2 || width <= 0 || height <= 0) return null;

  // Min/max считаем циклом: график может содержать до пяти лет ежедневной истории.
  let min = Infinity;
  let max = -Infinity;
  for (const point of points) {
    if (Number.isFinite(point.value)) {
      min = Math.min(min, point.value);
      max = Math.max(max, point.value);
    }
    if (Number.isFinite(point.invested)) {
      min = Math.min(min, point.invested);
      max = Math.max(max, point.invested);
    }
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
  const rawRange = max - min;
  const padding = rawRange > 0 ? rawRange * 0.1 : Math.max(Math.abs(max) * 0.01, 1);
  const scaleMin = min - padding;
  const scaleMax = max + padding;
  const scaleRange = Math.max(scaleMax - scaleMin, 1);
  const xOf = (i: number) => pad.left + (i / (n - 1)) * plotWidth;
  const yOf = (value: number) => pad.top + ((scaleMax - value) / scaleRange) * plotHeight;
  const pathOf = (values: number[]) =>
    values.map((value, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)} ${yOf(value).toFixed(1)}`).join(' ');

  const values = points.map((point) => point.value);
  const invested = points.map((point) => point.invested);
  const valueLine = pathOf(values);
  const investLine = pathOf(invested);
  const area = `${valueLine} L${xOf(n - 1).toFixed(1)} ${(pad.top + plotHeight).toFixed(1)} L${xOf(0).toFixed(1)} ${(pad.top + plotHeight).toFixed(1)} Z`;

  const up = endValue >= startValue;
  const color = up ? C.green : C.red;
  const diff = endValue - startValue;
  const diffPct = startValue > 0 ? (diff / startValue) * 100 : 0;
  const current = active !== null && active < n ? points[active] : null;
  const rangeStartIndex = range?.[0] ?? null;
  const rangeEndIndex = range?.[1] ?? null;
  const rangeStart = rangeStartIndex !== null && rangeStartIndex < n ? points[rangeStartIndex] : null;
  const rangeEnd = rangeEndIndex !== null && rangeEndIndex < n ? points[rangeEndIndex] : null;
  const rangeDiff = rangeStart && rangeEnd ? rangeEnd.value - rangeStart.value : 0;
  const rangePct = rangeStart && rangeStart.value > 0 ? (rangeDiff / rangeStart.value) * 100 : 0;

  let hint = 'Проведите пальцем по графику — точные значения на дату';
  if (rangeStart && rangeEnd) {
    hint = `${dmy(rangeStart.t)} — ${dmy(rangeEnd.t)} · ${rangeDiff >= 0 ? '+' : ''}${money(rangeDiff, 0, currency)} (${signedPct(rangePct)})`;
  } else if (current) {
    hint = `${dmy(current.t)} · ${money(current.value, 0, currency)} · вложено ${money(current.invested, 0, currency)}`;
  }

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ color, fontSize: 15, fontWeight: '700' }}>
          {diff >= 0 ? '+' : ''}{money(diff, 0, currency)}
        </Text>
        <Text style={{ color, fontSize: 12, fontWeight: '600' }}>
          {signedPct(diffPct)} за {periodLabel}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 24, marginTop: 4, marginBottom: 3 }}>
        <Text style={{ flex: 1, fontSize: 11, color: C.dim }} numberOfLines={1}>{hint}</Text>
        {range && (
          <Pressable onPress={() => setRange(null)} hitSlop={10} accessibilityRole="button">
            <Text style={{ color: C.accent, fontSize: 11, fontWeight: '700' }}>сбросить</Text>
          </Pressable>
        )}
      </View>
      <View {...pan.panHandlers} style={{ width, height }} accessibilityLabel="График стоимости портфеля. Проведите пальцем для просмотра значений">
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={color} stopOpacity={variant === 'area' ? 0.3 : 0.02} />
              <Stop offset="1" stopColor={color} stopOpacity={0} />
            </LinearGradient>
          </Defs>

          {[0, 1, 2, 3].map((i) => {
            const value = scaleMax - (scaleRange * i) / 3;
            const y = yOf(value);
            return (
              <G key={i}>
                <Line x1={pad.left} x2={width - pad.right} y1={y} y2={y} stroke={C.line} strokeWidth={1} strokeDasharray={i === 3 ? undefined : '3 5'} />
                <SvgText x={pad.left - 7} y={y + 3} fill={C.dim} fontSize={9} textAnchor="end">
                  {moneyShort(value, currency)}
                </SvgText>
              </G>
            );
          })}

          {rangeStart && rangeEnd && rangeStartIndex !== null && rangeEndIndex !== null && (
            <Rect
              x={xOf(rangeStartIndex)}
              y={pad.top}
              width={Math.max(xOf(rangeEndIndex) - xOf(rangeStartIndex), 1)}
              height={plotHeight}
              fill={C.accent}
              fillOpacity={0.12}
            />
          )}

          {variant === 'area' && <Path d={area} fill={`url(#${fillId})`} />}
          <Path d={investLine} stroke={C.dim} strokeWidth={1.6} strokeDasharray="4 4" fill="none" opacity={0.9} />
          <Path d={valueLine} stroke={color} strokeWidth={2.6} fill="none" strokeLinejoin="round" strokeLinecap="round" />

          {rangeStart && rangeEnd && rangeStartIndex !== null && rangeEndIndex !== null && (
            <>
              <Line x1={xOf(rangeStartIndex)} x2={xOf(rangeStartIndex)} y1={pad.top} y2={pad.top + plotHeight} stroke={C.accent} strokeWidth={1.3} strokeDasharray="3 3" />
              <Line x1={xOf(rangeEndIndex)} x2={xOf(rangeEndIndex)} y1={pad.top} y2={pad.top + plotHeight} stroke={C.accent} strokeWidth={1.3} strokeDasharray="3 3" />
            </>
          )}
          {current && active !== null && !range && (
            <G>
              <Line x1={xOf(active)} x2={xOf(active)} y1={pad.top} y2={pad.top + plotHeight} stroke={C.dim} strokeWidth={1} strokeDasharray="3 3" />
              <Circle cx={xOf(active)} cy={yOf(current.value)} r={6} fill={color} opacity={0.18} />
              <Circle cx={xOf(active)} cy={yOf(current.value)} r={3.5} fill={color} stroke={C.bg} strokeWidth={1.5} />
            </G>
          )}
          <SvgText x={pad.left} y={height - 3} fill={C.dim} fontSize={9} textAnchor="start">{dmy(points[0].t)}</SvgText>
          <SvgText x={width - pad.right} y={height - 3} fill={C.dim} fontSize={9} textAnchor="end">{dmy(points[n - 1].t)}</SvgText>
        </Svg>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 5, marginTop: 7 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 14, height: 3, borderRadius: 2, backgroundColor: color }} />
          <Text style={{ color: C.dim, fontSize: 10.5 }}>Стоимость портфеля</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 14, height: 2, backgroundColor: C.dim }} />
          <Text style={{ color: C.dim, fontSize: 10.5 }}>Вложено без прибыли</Text>
        </View>
      </View>
    </View>
  );
};

const s = StyleSheet.create({
  pill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 7 },
  pillText: { fontSize: 12.5, fontWeight: '500' },
});

// ============================================================================

// ==============================================================================

// ==============================================================================
