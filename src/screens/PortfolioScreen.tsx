// Экран «Позиции»: стоимость, график, список бумаг и криптовалюты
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

import type { ChartPeriod, HistoryResult, Portfolio, Position } from '../types';
import { C } from '../theme';
import { clock, fmt, money, plural, signedPct } from '../utils/format';
import { instrumentLabel } from '../utils/instruments';
import { HistoryChart, Pill, smoothPoints } from '../components/ui';
import { CryptoSection } from '../components/Crypto';
import { s } from '../styles';
import { PositionDetail } from './PositionDetail';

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
    <View style={[s.row, item.blocked && { opacity: 0.6 }]}>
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
  token: string;
  demo: boolean;
  refreshing: boolean;
  updatedAt: number | null;
  fromCache?: boolean;
  history: HistoryResult | null;
  historyLoading: boolean;
  period: ChartPeriod;
  onPeriodChange: (p: ChartPeriod) => void;
  showBlocked: boolean;
  hideBelow: number;
  needsLoad: boolean;
  onRefresh: () => void;
  onReconnect: () => void;
};

export const PortfolioScreen: React.FC<Props> = ({
  data,
  token,
  demo,
  refreshing,
  updatedAt,
  fromCache = false,
  history,
  historyLoading,
  period,
  onPeriodChange,
  showBlocked,
  hideBelow,
  needsLoad,
  onRefresh,
  onReconnect,
}) => {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const chartWidth = Math.max(width - 64, 100);
  const [selected, setSelected] = useState<Position | null>(null);

  const sorted = useMemo(
    () => [...data.positions].sort((a, b) => b.totalValue - a.totalValue),
    [data.positions],
  );

  const visible = useMemo(
    () => sorted.filter((p) => (showBlocked || !p.blocked) && p.totalValue >= hideBelow),
    [sorted, showBlocked, hideBelow],
  );
  const hiddenCount = sorted.length - visible.length;

  // Сглаженная линия для показа; начало и конец периода берём из сырых данных
  const smooth = useMemo(() => (history ? smoothPoints(history.points, 5) : null), [history]);

  const up = data.totalYield >= 0;

  if (selected) {
    return (
      <PositionDetail
        token={token}
        accountId={data.accountId}
        position={selected}
        demo={demo}
        currency={data.currency}
        onBack={() => setSelected(null)}
      />
    );
  }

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
          {money(data.totalYield, 2, data.currency)} · всего, с покупки
        </Text>
      </View>

      <View style={s.chartCard}>
        {demo ? (
          <Text style={s.emptyHint}>График появится после подключения токена</Text>
        ) : smooth && history && smooth.length > 1 ? (
          <HistoryChart
            points={smooth}
            width={chartWidth}
            height={150}
            currency={data.currency}
            startValue={history.points[0].value}
            endValue={history.points[history.points.length - 1].value}
            periodLabel={`${period} дней`}
          />
        ) : historyLoading ? (
          <Text style={s.emptyHint}>Считаем историю портфеля…</Text>
        ) : (
          <Text style={s.emptyHint}>История не загрузилась</Text>
        )}
        <View style={s.chartAxis}>
          <Text style={s.axisText}>
            {history && history.missing > 0 ? `без цен: ${history.missing} · ` : ''}
            {updatedAt ? `${fromCache ? 'из кэша · ' : ''}обновлено ${clock(updatedAt)}` : '—'}
          </Text>
        </View>
        <View style={s.periodRow}>
          {PERIODS.map((p) => (
            <Pressable
              key={p}
              onPress={() => onPeriodChange(p)}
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
        <Text style={s.sectionSub}>
          {visible.length}
          {hiddenCount > 0 ? ` · скрыто ${hiddenCount}` : ''}
        </Text>
      </View>

      {needsLoad && (
        <View style={s.empty}>
          <Text style={s.emptyText}>Портфель не загружен</Text>
          <Text style={s.emptyHint}>Потяните вниз, чтобы обновить</Text>
        </View>
      )}

      {!needsLoad &&
        visible.map((p) => (
          <Pressable
            key={`${p.figi}-${p.currency}`}
            style={s.card}
            onPress={() => setSelected(p)}
            accessibilityRole="button"
            accessibilityLabel={`Открыть ${p.name}`}
          >
            <PositionRow
              item={p}
              share={data.totalValue > 0 ? p.totalValue / data.totalValue : 0}
              currency={data.currency}
            />
          </Pressable>
        ))}

      {!needsLoad && visible.length === 0 && (
        <View style={s.empty}>
          <Text style={s.emptyText}>Позиций нет</Text>
          <Text style={s.emptyHint}>Купите бумагу, проверьте фильтры в настройках или токен</Text>
          {!demo && (
            <Pressable style={[s.btn, s.btnGhost, s.emptyBtn]} onPress={onReconnect}>
              <Text style={s.btnGhostText}>Переподключиться</Text>
            </Pressable>
          )}
        </View>
      )}

      <CryptoSection />
    </ScrollView>
  );
};

// ============================================================================
