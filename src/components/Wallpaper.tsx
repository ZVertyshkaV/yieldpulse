// Фоны приложения: 10 статичных рисунков из фигур и «живые обои»
// (медленно плывущие пятна). Это фоновый декор — pointerEvents="none".
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Polygon, Polyline, Rect, Stop } from 'react-native-svg';

import { C, withAlpha } from '../theme';
import { useReducedMotion } from './Motion';

export type WallpaperId =
  | 'none'
  | 'live'
  | 'circles'
  | 'stripes'
  | 'triangles'
  | 'grid'
  | 'waves'
  | 'orbit'
  | 'rhombus'
  | 'chaos'
  | 'mosaic';

export const WALLPAPERS: Array<{ id: WallpaperId; label: string }> = [
  { id: 'none', label: 'Без фона' },
  { id: 'live', label: 'Живые' },
  { id: 'circles', label: 'Круги' },
  { id: 'stripes', label: 'Полосы' },
  { id: 'triangles', label: 'Треугольники' },
  { id: 'grid', label: 'Сетка' },
  { id: 'waves', label: 'Волны' },
  { id: 'orbit', label: 'Орбита' },
  { id: 'rhombus', label: 'Ромбы' },
  { id: 'chaos', label: 'Хаос' },
  { id: 'mosaic', label: 'Мозаика' },
];

type Props = { id: WallpaperId; accent: string };

const Shapes: React.FC<{ id: WallpaperId; accent: string; w: number; h: number }> = ({ id, accent, w, h }) => {
  const a = (o: number) => withAlpha(accent, o);
  switch (id) {
    case 'circles':
      return (
        <>
          {[
            { cx: 0.16, cy: 0.14, r: 0.26, o: 0.22 },
            { cx: 0.84, cy: 0.3, r: 0.2, o: 0.16 },
            { cx: 0.3, cy: 0.72, r: 0.3, o: 0.12 },
            { cx: 0.88, cy: 0.86, r: 0.24, o: 0.2 },
            { cx: 0.52, cy: 0.48, r: 0.1, o: 0.25 },
          ].map((c, i) => (
            <Circle key={i} cx={c.cx * w} cy={c.cy * h} r={c.r * w} fill={a(c.o)} />
          ))}
        </>
      );
    case 'stripes':
      return (
        <>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Rect
              key={i}
              x={-0.25 * w + i * 0.26 * w}
              y={-0.2 * h}
              width={0.08 * w}
              height={1.4 * h}
              fill={a(0.14 - (i % 3) * 0.02)}
              transform={`rotate(-24 ${0.5 * w} ${0.5 * h})`}
            />
          ))}
        </>
      );
    case 'triangles':
      return (
        <>
          <Polygon points={`0,${0.28 * h} ${0.34 * w},0 0,0`} fill={a(0.18)} />
          <Polygon points={`${w},${0.7 * h} ${w},${0.3 * h} ${0.72 * w},${0.5 * h}`} fill={a(0.14)} />
          <Polygon points={`${0.5 * w},${h} ${0.72 * w},${0.76 * h} ${0.56 * w},${0.78 * h}`} fill={a(0.12)} />
          <Polygon points={`0,${0.62 * h} 0,${0.78 * h} ${0.18 * w},${0.74 * h}`} fill={a(0.1)} />
        </>
      );
    case 'grid':
      return (
        <>
          {Array.from({ length: 9 }).map((_, i) => (
            <Rect key={`h${i}`} x={0} y={(i + 0.5) * (h / 9)} width={w} height={1} fill={a(0.12)} />
          ))}
          {Array.from({ length: 6 }).map((_, i) => (
            <Rect key={`v${i}`} x={(i + 0.5) * (w / 6)} y={0} width={1} height={h} fill={a(0.1)} />
          ))}
          <Rect x={0.62 * w} y={0.18 * h} width={0.26 * w} height={0.26 * w} fill="none" stroke={a(0.3)} strokeWidth={1.5} />
        </>
      );
    case 'waves':
      return (
        <>
          {[0, 1, 2].map((k) => {
            const y0 = (0.22 + k * 0.26) * h;
            const amp = 0.06 * h;
            const p = Array.from({ length: 9 })
              .map((_, i) => `${(i / 8) * w},${y0 + Math.sin((i / 8) * Math.PI * 2 + k) * amp}`)
              .join(' ');
            return <Polyline key={k} points={p} fill="none" stroke={a(0.22 - k * 0.04)} strokeWidth={2} />;
          })}
        </>
      );
    case 'orbit':
      return (
        <>
          <Circle cx={0.5 * w} cy={0.5 * h} r={0.34 * w} fill="none" stroke={a(0.3)} strokeWidth={2} />
          <Circle cx={0.5 * w} cy={0.5 * h} r={0.22 * w} fill="none" stroke={a(0.18)} strokeWidth={1.5} />
          <Circle cx={0.5 * w} cy={0.5 * h} r={0.06 * w} fill={a(0.35)} />
          <Circle cx={0.5 * w + 0.34 * w} cy={0.5 * h} r={0.028 * w} fill={a(0.5)} />
          <Circle cx={0.5 * w - 0.155 * w} cy={0.5 * h - 0.155 * w} r={0.02 * w} fill={a(0.3)} />
        </>
      );
    case 'rhombus':
      return (
        <>
          {[0, 1, 2].map((k) => {
            const s = (0.3 - k * 0.08) * w;
            return (
              <Polygon
                key={k}
                points={`${0.5 * w},${0.5 * h - s} ${0.5 * w + s},${0.5 * h} ${0.5 * w},${0.5 * h + s} ${0.5 * w - s},${0.5 * h}`}
                fill="none"
                stroke={a(0.34 - k * 0.09)}
                strokeWidth={2}
              />
            );
          })}
        </>
      );
    case 'chaos':
      return (
        <>
          {[
            { cx: 0.12, cy: 0.22, r: 0.15, o: 0.2 },
            { cx: 0.8, cy: 0.18, r: 0.12, o: 0.16 },
            { cx: 0.5, cy: 0.9, r: 0.2, o: 0.12 },
            { cx: 0.92, cy: 0.62, r: 0.16, o: 0.22 },
            { cx: 0.24, cy: 0.64, r: 0.1, o: 0.18 },
          ].map((c, i) => (
            <Circle key={i} cx={c.cx * w} cy={c.cy * h} r={c.r * w} fill={a(c.o)} />
          ))}
        </>
      );
    case 'mosaic':
      return (
        <>
          {Array.from({ length: 7 }).map((_, i) =>
            Array.from({ length: 9 }).map((__, j) => {
              const on = (i + j) % 3 === 0 || (i * j) % 7 === 0;
              return on ? (
                <Rect
                  key={`${i}-${j}`}
                  x={j * (w / 9)}
                  y={i * (h / 7)}
                  width={w / 9 - 1}
                  height={h / 7 - 1}
                  fill={a(0.06 + ((i + j) % 4) * 0.025)}
                />
              ) : null;
            }),
          )}
        </>
      );
    default:
      return null;
  }
};

export const Wallpaper: React.FC<Props> = ({ id, accent }) => {
  const { width, height } = useWindowDimensions();
  const drift = useRef(new Animated.Value(0)).current;
  const reduceMotion = useReducedMotion();

  // Живые обои: два пятна медленно «дышат» и плывут туда-обратно
  useEffect(() => {
    if (id !== 'live' || reduceMotion) {
      drift.stopAnimation();
      drift.setValue(0);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, { toValue: 1, duration: 9000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(drift, { toValue: 0, duration: 9000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [id, drift, reduceMotion]);

  if (id === 'none') return null;

  if (id === 'live') {
    const tX = drift.interpolate({ inputRange: [0, 1], outputRange: [0, width * 0.22] });
    const tY = drift.interpolate({ inputRange: [0, 1], outputRange: [0, height * 0.16] });
    const bX = drift.interpolate({ inputRange: [0, 1], outputRange: [0, -width * 0.2] });
    const bY = drift.interpolate({ inputRange: [0, 1], outputRange: [0, -height * 0.14] });
    const r = Math.max(width, height) * 0.44;
    return (
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Animated.View
          style={[
            styles.blob,
            { width: r, height: r, borderRadius: r / 2, backgroundColor: withAlpha(accent, 0.2), top: -r * 0.25, left: -r * 0.2, transform: [{ translateX: tX }, { translateY: tY }] },
          ]}
        />
        <Animated.View
          style={[
            styles.blob,
            { width: r * 0.85, height: r * 0.85, borderRadius: r, backgroundColor: withAlpha(accent, 0.12), bottom: -r * 0.2, right: -r * 0.18, transform: [{ translateX: bX }, { translateY: bY }] },
          ]}
        />
      </View>
    );
  }

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="wpFade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={C.bg} stopOpacity={0} />
            <Stop offset="0.55" stopColor={C.bg} stopOpacity={0} />
            <Stop offset="1" stopColor={C.bg} stopOpacity={0.55} />
          </LinearGradient>
        </Defs>
        <Shapes id={id} accent={accent} w={width} h={height} />
        <Rect x={0} y={0} width={width} height={height} fill="url(#wpFade)" />
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  blob: { position: 'absolute' },
});
