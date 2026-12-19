// Свечной график с увеличением: pinch двумя пальцами меняет масштаб,
// перетаскивание одним пальцем двигает окно, тап — точка на дате.
// Работает и для крипты (свечи собираются из недельных точек CoinGecko),
// и для акций (свечи строятся из истории портфеля по точкам).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Text, View } from 'react-native';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';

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

const MIN_CANDLES = 8;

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
  // Подпись «доходность»: строка подсказки, если ничего не выбрано
  hint?: string;
  onPick?: (c: Ohlc | null) => void;
}> = ({ candles, width, height, currency, hint, onPick }) => {
  const n = candles.length;
  const [visible, setVisible] = useState(Math.min(n, 30));
  const [offset, setOffset] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const scaleRef = useRef({ active: null as number | null, offset: 0, visible: MIN_CANDLES });
  const gesture = useRef({ mode: 'none' as 'none' | 'pan' | 'pinch', dx: 0, dist: 0, startVis: MIN_CANDLES, startOffset: 0, startActive: 0 });

  // Смена данных — сбрасываем окно
  useEffect(() => {
    setVisible(Math.min(n, 30));
    setOffset(0);
    setActive(null);
  }, [n, candles]);

  const maxOffset = Math.max(0, n - visible);
  const off = Math.min(Math.max(offset, 0), maxOffset);
  const slice = candles.slice(off, off + visible);
  const visibleN = slice.length;

  const allLow = Math.min(...slice.map((c) => c.l));
  const allHigh = Math.max(...slice.map((c) => c.h));
  const range = allHigh - allLow || 1;
  const pad = { l: 8, r: 8, t: 12, b: 20 };
  const w = Math.max(width - pad.l - pad.r, 1);
  const h = Math.max(height - pad.t - pad.b, 1);
  const step = w / Math.max(visibleN, 1);
  const bodyW = Math.max(Math.min(step * 0.66, 14), 2);
  const yOf = (v: number) => pad.t + h - ((v - allLow) / range) * h;
  const xOf = (i: number) => pad.l + step * (i + 0.5);

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          const ts = e.nativeEvent.touches;
          if (ts.length >= 2) {
            const d = Math.hypot(ts[0].pageX - ts[1].pageX, ts[0].pageY - ts[1].pageY);
            gesture.current = {
              mode: 'pinch',
              dx: 0,
              dist: d || 1,
              startVis: visible,
              startOffset: off,
              startActive: 0,
            };
          } else {
            const i = Math.min(Math.max(Math.floor((e.nativeEvent.locationX - pad.l) / step), 0), visibleN - 1);
            gesture.current = { mode: 'pan', dx: 0, dist: 0, startVis: visible, startOffset: off, startActive: i };
            setActive(off + i);
            onPick?.(slice[i] ?? null);
          }
        },
        onPanResponderMove: (e, g) => {
          const ts = e.nativeEvent.touches;
          if (ts.length >= 2) {
            const d = Math.hypot(ts[0].pageX - ts[1].pageX, ts[0].pageY - ts[1].pageY);
            const st = gesture.current;
            if (st.mode !== 'pinch') {
              gesture.current = { mode: 'pinch', dx: 0, dist: d || 1, startVis: visible, startOffset: off, startActive: 0 };
              return;
            }
            const factor = Math.max(0.2, Math.min(5, d / st.dist));
            const next = Math.max(MIN_CANDLES, Math.min(n, Math.round(st.startVis / factor)));
            const nextOff = Math.max(0, Math.min(n - next, Math.round(st.startOffset + (visible - next) / 2)));
            scaleRef.current = { active: null, offset: nextOff, visible: next };
            setVisible(next);
            setOffset(nextOff);
          } else if (visibleN > 1) {
            // Перетаскивание: окно едет по диапазону
            const dx = g.dx;
            const perCandle = step;
            const shift = Math.round(-dx / Math.max(perCandle, 1));
            const nextOff = Math.max(0, Math.min(n - visible, off + shift));
            if (nextOff !== off) setOffset(nextOff);
            const i = Math.min(Math.max(Math.floor((e.nativeEvent.locationX - pad.l) / step), 0), visibleN - 1);
            const a = off + i;
            if (a !== scaleRef.current.active) {
              scaleRef.current.active = a;
              setActive(a);
              onPick?.(candles[a] ?? null);
            }
          }
        },
        onPanResponderRelease: () => {
          gesture.current.mode = 'none';
        },
        onPanResponderTerminate: () => {
          gesture.current.mode = 'none';
        },
      }),
    [visible, off, n, step, pad.l, visibleN, slice, candles, onPick],
  );

  if (n < 2) return null;

  const act = active !== null ? candles[active] : null;

  return (
    <View>
      <View {...pan.panHandlers} style={{ width, height }}>
        <Svg width={width} height={height}>
          {slice.map((c, i) => {
            const up = c.c >= c.o;
            const col = up ? C.green : C.red;
            const cx = xOf(i);
            const yO = yOf(c.o);
            const yC = yOf(c.c);
            const bodyTop = Math.min(yO, yC);
            const bodyH = Math.max(Math.abs(yO - yC), 1.5);
            return (
              <React.Fragment key={c.t}>
                <Line x1={cx} x2={cx} y1={yOf(c.h)} y2={yOf(c.l)} stroke={col} strokeWidth={1} />
                <Rect
                  x={cx - bodyW / 2}
                  y={bodyTop}
                  width={bodyW}
                  height={bodyH}
                  fill={up ? col : col}
                  rx={1}
                />
                {active === off + i && (
                  <Line
                    x1={cx}
                    x2={cx}
                    y1={pad.t}
                    y2={pad.t + h}
                    stroke={C.dim}
                    strokeWidth={1}
                    strokeDasharray="3 3"
                  />
                )}
              </React.Fragment>
            );
          })}
          <Line x1={pad.l} x2={pad.l + w} y1={pad.t + h} y2={pad.t + h} stroke={C.line} strokeWidth={1} />
          <SvgText x={pad.l} y={height - 4} fill={C.dim} fontSize={10} textAnchor="start">
            {dmy(slice[0].t)}
          </SvgText>
          <SvgText x={pad.l + w} y={height - 4} fill={C.dim} fontSize={10} textAnchor="end">
            {dmy(slice[visibleN - 1].t)}
          </SvgText>
          <SvgText x={pad.l + 2} y={pad.t + 10} fill={C.dim} fontSize={10} textAnchor="start">
            {priceFmt(allHigh, currency)}
          </SvgText>
          <SvgText x={pad.l + 2} y={pad.t + h - 2} fill={C.dim} fontSize={10} textAnchor="start">
            {priceFmt(allLow, currency)}
          </SvgText>
        </Svg>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', height: 20, marginTop: 2 }}>
        <Text style={{ flex: 1, fontSize: 12, color: C.dim }} numberOfLines={1}>
          {act
            ? `${dmy(act.t)} · ${priceFmt(act.c, currency)} (откр. ${priceFmt(act.o, currency)} · макс. ${priceFmt(act.h, currency)} · мин. ${priceFmt(act.l, currency)})`
            : hint ?? 'Двумя пальцами — масштаб, свайпом — сдвиг, тап — свеча'}
        </Text>
        {visible < n && (
          <Text style={{ color: C.accent, fontSize: 12, fontWeight: '600', marginLeft: 8 }} onPress={() => { setVisible(Math.min(n, 30)); setOffset(0); }}>
            сбросить
          </Text>
        )}
      </View>
    </View>
  );
};

// Строит свечи из дневных/недельных точек: группирует по шагу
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
    out.push({ t: chunk[0].t, o, h, l, c });
  }
  return out;
};
