// График дохода по месяцам: 6 / 12 / 24 месяца, подписи осей, нажатие для
// подсказки, линия тренда, сравнение с предыдущим периодом.
//
// Рисуется обычным react-native-svg без тяжёлых библиотек: 24 столбика и одна
// линия тренда спокойно работают на слабых Android-устройствах. Анимация —
// только opacity/translateY (native driver), без перерисовки десятков узлов.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { MotionPressable } from './Motion';
import Svg, { Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import type { IncomeMonth } from '../api/client';
import { C, withAlpha } from '../theme';
import { fmt, fmtShort, money, signedPct } from '../utils/format';

type Scale = 6 | 12 | 24;

const SCALES: Array<{ v: Scale; label: string }> = [
  { v: 6, label: '6 мес' },
  { v: 12, label: '12 мес' },
  { v: 24, label: '24 мес' },
];

const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const MONTHS_FULL = [
  'январь', 'февраль', 'март', 'апрель', 'май', 'июнь',
  'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь',
];

const parseMonth = (key: string): { y: number; m: number } => {
  const [y, m] = key.split('-').map((x) => parseInt(x, 10));
  return { y: Number.isFinite(y) ? y : 0, m: Number.isFinite(m) ? m - 1 : 0 };
};

const monthTitle = (key: string): string => {
  const { y, m } = parseMonth(key);
  return `${MONTHS_FULL[m] ?? key} ${y}`;
};

// Красивые деления оси Y (локальная копия, чтобы компонент не зависел от экрана).
const niceTicks = (max: number, count = 4): number[] => {
  if (!(max > 0)) return [1000];
  const raw = max / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((x) => x >= raw) ?? 10 * mag;
  const top = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let v = step; v <= top + step * 1e-9; v += step) out.push(Number(v.toFixed(6)));
  return out;
};

export type IncomeChartProps = {
  months: IncomeMonth[];
  currency?: string;
  /** «Глазик»: скрыть денежные суммы, оставив форму графика. */
  hidden?: boolean;
};

export const IncomeChart: React.FC<IncomeChartProps> = ({ months, currency = 'RUB', hidden = false }) => {
  const { width } = useWindowDimensions();
  const [scale, setScale] = useState<Scale>(12);
  const [chartW, setChartW] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);

  const fallbackW = Math.max(width - 96, 220);
  const w = chartW > 0 ? chartW : fallbackW;
  const height = 196;
  const pad = { l: 52, r: 8, t: 14, b: 26 };

  const view = useMemo(() => months.slice(Math.max(0, months.length - scale)), [months, scale]);
  const previous = useMemo(
    () => months.slice(Math.max(0, months.length - scale * 2), Math.max(0, months.length - scale)),
    [months, scale],
  );

  // Данные обновились — выбранный столбик мог исчезнуть.
  useEffect(() => {
    if (picked !== null && picked >= view.length) setPicked(null);
  }, [picked, view.length]);

  // Плавное появление при смене периода/загрузке: только opacity и translateY.
  const anim = useRef(new Animated.Value(0)).current;
  const dataKey = `${scale}:${view[0]?.month ?? ''}:${view.length}`;
  useEffect(() => {
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1,
      duration: 550,
      useNativeDriver: true,
    }).start();
  }, [anim, dataKey]);

  const totals = view.map((m) => m.dividends + m.coupons);
  const currentTotal = totals.reduce((a, b) => a + b, 0);
  const previousTotal = previous.reduce((a, m) => a + m.dividends + m.coupons, 0);
  const hasPrevious = previous.length > 0 && previousTotal > 0;
  const deltaPct = hasPrevious ? ((currentTotal - previousTotal) / previousTotal) * 100 : null;
  const deltaColor = deltaPct === null ? C.dim : deltaPct >= 0 ? C.green : C.red;

  // Линейный тренд по месяцам (МНК): наклон в рублях за месяц.
  const trend = useMemo(() => {
    const n = totals.length;
    if (n < 2) return { slope: 0, start: currentTotal, end: currentTotal };
    const meanX = (n - 1) / 2;
    const meanY = currentTotal / n;
    let num = 0;
    let den = 0;
    for (let i = 0; i < n; i++) {
      const dx = i - meanX;
      num += dx * (totals[i] - meanY);
      den += dx * dx;
    }
    const slope = den > 0 ? num / den : 0;
    return {
      slope,
      start: Math.max(0, meanY - slope * meanX),
      end: Math.max(0, meanY + slope * (n - 1 - meanX)),
    };
  }, [totals, currentTotal]);

  const trendPct = currentTotal > 0 ? (trend.slope * Math.max(1, view.length - 1) * 100) / currentTotal : 0;
  const trendLabel =
    trendPct > 1.5
      ? `рост ≈ ${fmt(trendPct, 0)}% за период`
      : trendPct < -1.5
        ? `снижение ≈ ${fmt(Math.abs(trendPct), 0)}% за период`
        : 'без заметного тренда';
  const trendColor = trendPct > 1.5 ? C.green : trendPct < -1.5 ? C.red : C.dim;

  const innerW = Math.max(w - pad.l - pad.r, 1);
  const innerH = Math.max(height - pad.t - pad.b, 1);
  const maxValue = Math.max(...totals, 1);
  const ticks = niceTicks(maxValue, 4);
  const maxY = Math.max(...ticks, maxValue);
  const baseline = pad.t + innerH;
  const step = innerW / Math.max(view.length, 1);
  const barW = Math.min(18, Math.max(4, step * 0.56));

  const xOf = (i: number): number => pad.l + (i + 0.5) * step;
  const yOf = (v: number): number => pad.t + innerH - (Math.max(0, v) / maxY) * innerH;

  const pickAt = (locationX: number) => {
    if (view.length === 0) return;
    const i = Math.floor((locationX - pad.l) / step);
    setPicked(Math.max(0, Math.min(view.length - 1, i)));
  };

  const selected = picked !== null && picked < view.length ? view[picked] : null;
  const selectedTotal = selected ? selected.dividends + selected.coupons : 0;
  const tipW = 148;
  const tipLeft = picked !== null ? Math.max(0, Math.min(xOf(picked) - tipW / 2, Math.max(0, w - tipW))) : 0;

  const labelEvery = scale === 24 ? 3 : scale === 12 ? 2 : 1;

  return (
    <View>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text style={styles.headLabel}>Доход за {scale} мес, до налога</Text>
          <Text style={styles.headValue} numberOfLines={1} adjustsFontSizeToFit>
            {hidden ? '•••••' : money(currentTotal, 0, currency)}
          </Text>
          <Text style={[styles.trend, { color: trendColor }]}>Тренд: {trendLabel}</Text>
        </View>
        <View style={[styles.deltaChip, { borderColor: withAlpha(deltaColor, 0.5), backgroundColor: withAlpha(deltaColor, 0.1) }]}>
          <Text style={[styles.deltaValue, { color: deltaColor }]}>
            {deltaPct === null ? '—' : signedPct(deltaPct)}
          </Text>
          <Text style={styles.deltaLabel}>
            {hasPrevious ? `к прошлым ${scale} мес` : 'нет прошлого периода'}
          </Text>
        </View>
      </View>

      <View style={styles.scaleRow}>
        {SCALES.map((x) => (
          <MotionPressable
            key={x.v}
            onPress={() => {
              setScale(x.v);
              setPicked(null);
            }}
            style={[styles.scaleBtn, scale === x.v && styles.scaleBtnActive]}
            accessibilityRole="button"
            accessibilityState={{ selected: scale === x.v }}
          >
            <Text style={[styles.scaleText, scale === x.v && { color: C.accent }]}>{x.label}</Text>
          </MotionPressable>
        ))}
      </View>

      <Animated.View
        onLayout={(e) => {
          const next = Math.round(e.nativeEvent.layout.width);
          if (next !== chartW) setChartW(next);
        }}
        style={{
          opacity: anim,
          transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
        }}
      >
        {view.length === 0 ? (
          <Text style={styles.empty}>Нет данных о выплатах за выбранный период</Text>
        ) : (
          <View>
            <Svg width={w} height={height}>
              {ticks.map((v) => (
                <React.Fragment key={v}>
                  <Line x1={pad.l} x2={w - pad.r} y1={yOf(v)} y2={yOf(v)} stroke={C.line} strokeWidth={1} />
                  <SvgText x={pad.l - 6} y={yOf(v) + 4} fill={C.dim} fontSize={10} textAnchor="end">
                    {fmtShort(v)}
                  </SvgText>
                </React.Fragment>
              ))}
              <Line x1={pad.l} x2={w - pad.r} y1={baseline} y2={baseline} stroke={C.line} strokeWidth={1.2} />

              {/* Линия тренда — пунктиром, чтобы не спорить со столбиками */}
              <Path
                d={`M${xOf(0).toFixed(1)} ${yOf(trend.start).toFixed(1)} L${xOf(view.length - 1).toFixed(1)} ${yOf(trend.end).toFixed(1)}`}
                stroke={withAlpha(C.accent, 0.85)}
                strokeWidth={1.6}
                strokeDasharray="5 4"
                fill="none"
              />

              {view.map((m, i) => {
                const divH = (m.dividends / maxY) * innerH;
                const coupH = (m.coupons / maxY) * innerH;
                const total = m.dividends + m.coupons;
                const active = picked === i;
                const x = xOf(i) - barW / 2;
                return (
                  <React.Fragment key={m.month}>
                    {total <= 0 ? (
                      <Rect x={x} y={baseline - 2} width={barW} height={2} rx={1} fill={withAlpha(C.dim, 0.45)} />
                    ) : (
                      <>
                        {m.dividends > 0 && (
                          <Rect
                            x={x}
                            y={baseline - divH}
                            width={barW}
                            height={Math.max(1, divH)}
                            rx={2}
                            fill={C.green}
                            opacity={picked === null || active ? 1 : 0.55}
                          />
                        )}
                        {m.coupons > 0 && (
                          <Rect
                            x={x}
                            y={baseline - divH - coupH}
                            width={barW}
                            height={Math.max(1, coupH)}
                            rx={2}
                            fill={C.accent}
                            opacity={picked === null || active ? 1 : 0.55}
                          />
                        )}
                      </>
                    )}
                    {active && (
                      <Line
                        x1={xOf(i)}
                        x2={xOf(i)}
                        y1={pad.t}
                        y2={baseline}
                        stroke={C.accent}
                        strokeWidth={1}
                        strokeDasharray="3 3"
                      />
                    )}
                  </React.Fragment>
                );
              })}

              {view.map((m, i) => {
                if (i % labelEvery !== 0 && i !== view.length - 1) return null;
                const { y, m: mi } = parseMonth(m.month);
                const label = mi === 0 || i === 0 ? `${MONTHS_SHORT[mi]} ${String(y).slice(2)}` : MONTHS_SHORT[mi];
                return (
                  <SvgText
                    key={`l-${m.month}`}
                    x={xOf(i)}
                    y={height - 7}
                    fill={C.dim}
                    fontSize={10}
                    textAnchor={i === 0 ? 'start' : i === view.length - 1 ? 'end' : 'middle'}
                  >
                    {label}
                  </SvgText>
                );
              })}
            </Svg>

            {/* Нажатие/тап: выбираем ближайший месяц и показываем подсказку */}
            <MotionPressable
              style={{ position: 'absolute', left: pad.l, top: pad.t, width: innerW, height: innerH }}
              onPress={(e) => pickAt(e.nativeEvent.locationX + pad.l)}
              accessibilityRole="button"
              accessibilityLabel="Показать доход за месяц"
            />

            {selected && (
              <View pointerEvents="none" style={[styles.tooltip, { left: tipLeft, width: tipW }]}>
                <Text style={styles.tooltipTitle}>{monthTitle(selected.month)}</Text>
                <View style={styles.tooltipRow}>
                  <View style={[styles.dot, { backgroundColor: C.green }]} />
                  <Text style={styles.tooltipKey}>Дивиденды</Text>
                  <Text style={styles.tooltipVal}>{hidden ? '•••' : money(selected.dividends, 0, currency)}</Text>
                </View>
                <View style={styles.tooltipRow}>
                  <View style={[styles.dot, { backgroundColor: C.accent }]} />
                  <Text style={styles.tooltipKey}>Купоны</Text>
                  <Text style={styles.tooltipVal}>{hidden ? '•••' : money(selected.coupons, 0, currency)}</Text>
                </View>
                <View style={styles.tooltipRow}>
                  <Text style={[styles.tooltipKey, { color: C.dim }]}>Налог</Text>
                  <Text style={[styles.tooltipVal, { color: C.red }]}>
                    {hidden ? '•••' : `−${money(selected.taxes, 0, currency)}`}
                  </Text>
                </View>
                <View style={[styles.tooltipRow, styles.tooltipTotal]}>
                  <Text style={styles.tooltipKey}>Итого</Text>
                  <Text style={[styles.tooltipVal, { color: C.text }]}>
                    {hidden ? '•••' : money(selectedTotal - selected.taxes, 0, currency)}
                  </Text>
                </View>
              </View>
            )}
          </View>
        )}
      </Animated.View>

      <Text style={styles.footnote}>
        Столбики: зелёный — дивиденды, акцентный — купоны. Нажмите на график, чтобы увидеть месяц.
        Сравнение считается с предыдущими {scale} месяцами; за 24 месяца прошлого периода в данных ещё нет.
        «Итого» в подсказке — после налога с этих выплат.
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 6 },
  headLabel: { color: C.dim, fontSize: 12 },
  headValue: { color: C.text, fontSize: 22, fontWeight: '600', marginTop: 2 },
  trend: { fontSize: 11.5, fontWeight: '500', marginTop: 4 },
  deltaChip: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: 'flex-end',
    maxWidth: '46%',
  },
  deltaValue: { fontSize: 15, fontWeight: '600' },
  deltaLabel: { color: C.dim, fontSize: 9.5, marginTop: 2, textAlign: 'right' },
  scaleRow: { flexDirection: 'row', gap: 6, marginTop: 8, marginBottom: 4 },
  scaleBtn: {
    flex: 1,
    minHeight: 36,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.card2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scaleBtnActive: { borderColor: C.accent, backgroundColor: C.accentSoft },
  scaleText: { color: C.dim, fontSize: 12, fontWeight: '500' },
  empty: { color: C.dim, fontSize: 13, paddingVertical: 24, textAlign: 'center' },
  tooltip: {
    position: 'absolute',
    top: 4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.card2,
    padding: 8,
    zIndex: 5,
  },
  tooltipTitle: { color: C.text, fontSize: 12, fontWeight: '600', marginBottom: 4 },
  tooltipRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  tooltipKey: { color: C.dim, fontSize: 10.5, flex: 1 },
  tooltipVal: { color: C.text, fontSize: 10.5, fontWeight: '500' },
  tooltipTotal: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: 3, marginTop: 3 },
  footnote: { color: C.dim, fontSize: 10.5, lineHeight: 15, marginTop: 8 },
});

export default IncomeChart;
