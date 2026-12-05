// Экран «Портфель»: итоговая стоимость, график и список позиций
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { ChartPeriod, Portfolio, Position } from '../types';
import { C } from '../theme';
import { clock, fmt, money, plural, signedPct } from '../utils/format';
import { instrumentLabel } from '../utils/instruments';
import { buildHistory } from '../api/mock';
import { Pill, Sparkline } from '../components/ui';
import { s } from '../styles';

const PERIODS: ChartPeriod[] = [7, 30, 90];

// Строка позиции: тикер, название, цена, стоимость и прибыль
const PositionRow: React.FC<{ item: Position; share: number; currency: string }> = ({
  item,
  share,
  currency,
}) => {
  const up = item.yieldProfit >= 0;
  const digits = item.quantity % 1 === 0 ? 0 : 2;
  const cur = item.currency || currency;

  return (
    <View style={s.row}>
      <View style={s.rowTop}>
        <View style={s.tickerBadge}>
          <Text style={s.tickerText} numberOfLines={1}>
            {item.ticker.slice(0, 4)}
          </Text>
        </View>

        <View style={s.rowMiddle}>
          <Text style={s.rowName} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={s.rowSub} numberOfLines={1}>
            {fmt(item.quantity, digits)} шт · {money(item.currentPrice, 2, cur)} ·{' '}
            {instrumentLabel(item.type)}
            {item.blocked ? ' · заблок.' : ''}
          </Text>
        </View>

        <View style={s.rowRight}>
          <Text style={s.rowValue}>{money(item.totalValue, 0, currency)}</Text>
          <Text style={[s.rowDelta, { color: up ? C.green : C.red }]} numberOfLines={1}>
            {up ? '+' : ''}
            {money(item.yieldProfit, 0, currency)} · {signedPct(item.yieldPercent)}
          </Text>
        </View>
      </View>

      <View style={s.shareTrack}>
        <View
          style={[
            s.shareFill,
            {
              width: `${Math.min(Math.max(share * 100, 2), 100)}%`,
              backgroundColor: up ? C.green : C.red,
            },
          ]}
        />
      </View>
    </View>
  );
};

type Props = {
  data: Portfolio;
  demo: boolean;
  refreshing: boolean;
  updatedAt: number | null;
  onRefresh: () => void;
  onReconnect: () => void;
};

export const PortfolioScreen: React.FC<Props> = ({
  data,
  demo,
  refreshing,
  updatedAt,
  onRefresh,
  onReconnect,
}) => {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const chartWidth = Math.max(width - 64, 100);
  const [period, setPeriod] = useState<ChartPeriod>(30);

  // График — оценочная кривая, а не реальная история котировок
  const history = useMemo(
    () => buildHistory(data.totalValue, period === 7 ? 12 : period === 90 ? 90 : 32),
    [data.totalValue, period],
  );

  const sorted = useMemo(
    () => [...data.positions].sort((a, b) => b.totalValue - a.totalValue),
    [data.positions],
  );
  const up = data.totalYield >= 0;

  return (
    <ScrollView
      contentContainerStyle={[s.page, { paddingBottom: 28 + insets.bottom }]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={C.accent}
          colors={[C.accent]}
          progressBackgroundColor={C.card}
        />
      }
    >
      {demo && (
        <View style={s.demoBanner}>
          <Text style={s.demoText}>Демо-режим · данные вымышленные</Text>
        </View>
      )}

      <Text style={s.label}>Стоимость портфеля</Text>
      <Text
        style={s.bigValue}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
        accessibilityRole="text"
      >
        {money(data.totalValue, 2, data.currency)}
      </Text>

      <View style={s.heroRow}>
        <Pill value={data.yieldPercent} />
        <Text style={[s.heroProfit, { color: up ? C.green : C.red }]} numberOfLines={1}>
          {up ? '+' : ''}
          {money(data.totalYield, 2, data.currency)}
        </Text>
      </View>

      <View style={s.chartCard}>
        <Sparkline data={history} width={chartWidth} height={130} />
        <View style={s.chartAxis}>
          <Text style={s.axisText}>
            {period} дней · оценка ·{' '}
            {data.positions.length > 0
              ? `${data.positions.length} ${plural(data.positions.length, ['позиция', 'позиции', 'позиций'])}`
              : 'пусто'}
          </Text>
          <Text style={s.axisText}>{updatedAt ? `обновлено ${clock(updatedAt)}` : '—'}</Text>
        </View>
        <View style={s.periodRow}>
          {PERIODS.map((p) => (
            <Pressable
              key={p}
              onPress={() => setPeriod(p)}
              style={[s.periodBtn, period === p && s.periodBtnActive]}
              accessibilityRole="button"
              accessibilityLabel={`Период ${p} дней`}
            >
              <Text style={[s.periodText, period === p && s.periodTextActive]}>{p} д</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={s.sectionHead}>
        <Text style={s.sectionTitle}>Позиции</Text>
        <Text style={s.sectionSub}>{data.positions.length}</Text>
      </View>

      {sorted.map((p) => (
        <View key={`${p.figi}-${p.currency}`} style={s.card}>
          <PositionRow
            item={p}
            share={data.totalValue > 0 ? p.totalValue / data.totalValue : 0}
            currency={data.currency}
          />
        </View>
      ))}

      {sorted.length === 0 && (
        <View style={s.empty}>
          <Text style={s.emptyText}>Позиций нет</Text>
          <Text style={s.emptyHint}>Купите бумагу или проверьте, что токен даёт доступ к счёту</Text>
          {!demo && (
            <Pressable style={[s.btn, s.btnGhost, s.emptyBtn]} onPress={onReconnect}>
              <Text style={s.btnGhostText}>Переподключиться</Text>
            </Pressable>
          )}
        </View>
      )}
    </ScrollView>
  );
};