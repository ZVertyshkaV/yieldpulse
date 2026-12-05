// Небольшие переиспользуемые компоненты интерфейса
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import type { Slice } from '../types';
import { C } from '../theme';
import { signedPct } from '../utils/format';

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
  if (data.length < 2) return <View style={{ height }} />;

  const up = data[data.length - 1] >= data[0];
  const color = up ? C.green : C.red;
  const line = sparkPath(data, width, height);
  const area = `${line} L${width} ${height} L0 ${height} Z`;

  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity={0.35} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Path d={area} fill="url(#sparkFill)" />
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

const s = StyleSheet.create({
  pill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 7 },
  pillText: { fontSize: 12.5, fontWeight: '700' },
});