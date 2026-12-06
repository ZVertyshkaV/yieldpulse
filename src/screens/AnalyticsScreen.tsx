// Экран «Аналитика»: распределение по позициям и ключевые показатели
import React, { useMemo } from 'react';
import { ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Portfolio, Position, Slice } from '../types';
import { C, PALETTE } from '../theme';
import { fmt, money, plural, signedPct } from '../utils/format';
import { Donut } from '../components/ui';
import { CryptoSection } from '../components/Crypto';
import { s } from '../styles';

// Сводка по позиции для блока «лучшая/худшая»
const PositionCard: React.FC<{
  title: string;
  item: Position | null;
  color?: string;
}> = ({ title, item, color }) => {
  if (!item) return null;
  return (
    <View style={s.card}>
      <Text style={s.statLabel}>{title}</Text>
      <View style={s.bestRow}>
        <Text style={s.bestName} numberOfLines={1}>
          {item.ticker} · {item.name}
        </Text>
        <Text
          style={[
            s.bestPct,
            { color: color ?? (item.yieldPercent >= 0 ? C.green : C.red) },
          ]}
        >
          {signedPct(item.yieldPercent)}
        </Text>
      </View>
    </View>
  );
};

export const AnalyticsScreen: React.FC<{ data: Portfolio }> = ({ data }) => {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const donutSize = Math.max(Math.min(width - 96, 220), 120);

  const sorted = useMemo(
    () => [...data.positions].sort((a, b) => b.totalValue - a.totalValue),
    [data.positions],
  );

  // В кольце показываем до 6 позиций, остальное — сектор «Прочее»
  const slices: Slice[] = useMemo(() => {
    const head = sorted.slice(0, 6);
    const tailValue = sorted.slice(6).reduce((acc, p) => acc + p.totalValue, 0);
    const base = head.map((p, i) => ({
      label: p.ticker,
      value: p.totalValue,
      color: PALETTE[i % PALETTE.length],
    }));
    return tailValue > 0
      ? [...base, { label: 'Прочее', value: tailValue, color: C.grey }]
      : base;
  }, [sorted]);

  // Лучшая и худшая — только по позициям с ненулевой вложенной суммой
  const rated = useMemo(
    () => sorted.filter((p) => p.invested > 0 && p.quantity > 0),
    [sorted],
  );

  const best = rated.reduce<Position | null>(
    (acc, p) => (!acc || p.yieldPercent > acc.yieldPercent ? p : acc),
    null,
  );
  const worst = rated.reduce<Position | null>(
    (acc, p) => (!acc || p.yieldPercent < acc.yieldPercent ? p : acc),
    null,
  );

  const total = slices.reduce((acc, sl) => acc + sl.value, 0);
  const investValue = data.positions.reduce((acc, p) => acc + p.invested, 0);
  const winnerColor = data.totalYield >= 0 ? C.green : C.red;

  return (
    <ScrollView contentContainerStyle={[s.page, { paddingBottom: 28 + insets.bottom }]}>
      <Text style={s.sectionTitle}>Распределение</Text>

      <View style={[s.card, s.donutCard]}>
        <Donut data={slices} size={donutSize} />

        <View style={s.legend}>
          {slices.length === 0 && <Text style={s.emptyText}>Нет данных</Text>}
          {slices.map((sl, i) => (
            <View key={`${sl.label}-${i}`} style={s.legendRow}>
              <View style={[s.dot, { backgroundColor: sl.color }]} />
              <Text style={s.legendLabel} numberOfLines={1}>
                {sl.label}
              </Text>
              <Text style={s.legendValue}>
                {money(sl.value, 0, data.currency)} ·{' '}
                {total > 0 ? fmt((sl.value / total) * 100, 1) : '0,0'}%
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View style={s.statRow}>
        <View style={[s.card, s.statCard]}>
          <Text style={s.statLabel}>Доходность</Text>
          <Text style={[s.statValue, { color: winnerColor }]}>{signedPct(data.yieldPercent)}</Text>
        </View>
        <View style={[s.card, s.statCard]}>
          <Text style={s.statLabel}>Прибыль</Text>
          <Text
            style={[s.statValue, { color: winnerColor }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          >
            {money(data.totalYield, 0, data.currency)}
          </Text>
        </View>
      </View>

      <View style={s.statRow}>
        <View style={[s.card, s.statCard]}>
          <Text style={s.statLabel}>Вложено</Text>
          <Text
            style={s.statValue}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          >
            {money(investValue, 0, data.currency)}
          </Text>
        </View>
        <View style={[s.card, s.statCard]}>
          <Text style={s.statLabel}>Позиций</Text>
          <Text style={s.statValue}>
            {data.positions.length}{' '}
            <Text style={s.statHint}>
              {plural(data.positions.length, ['позиция', 'позиции', 'позиций'])}
            </Text>
          </Text>
        </View>
      </View>

      <PositionCard title="Лучшая позиция" item={best} />
      <PositionCard title="Худшая позиция" item={worst} />

      <CryptoSection />

      {!best && (
        <View style={s.empty}>
          <Text style={s.emptyText}>Пока нечего анализировать</Text>
        </View>
      )}
    </ScrollView>
  );
};

// ============================================================================
