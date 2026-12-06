// Детали позиции: график бумаги, средняя цена, прибыль и последние операции
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fetchPositionDetail, type PositionDetailData } from '../api/client';
import type { ChartPeriod, Position } from '../types';
import { C } from '../theme';
import { fmt, money, signedPct } from '../utils/format';
import { instrumentLabel } from '../utils/instruments';
import { Pill, Sparkline } from '../components/ui';
import { s } from '../styles';

const PERIODS: ChartPeriod[] = [7, 30, 90];

const OP_LABELS: Record<string, string> = {
  BUY: 'Покупка',
  BUY_CARD: 'Покупка',
  SELL: 'Продажа',
  SELL_CARD: 'Продажа',
  COUPON: 'Купон',
  DIVIDEND: 'Дивиденд',
  BROKER_FEE: 'Комиссия',
  TAX: 'Налог',
  INPUT_SECURITIES: 'Зачисление бумаг',
  OUTPUT_SECURITIES: 'Списание бумаг',
};

const dmy = (t: number): string => {
  const d = new Date(t);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
};

type Props = {
  token: string;
  accountId: string;
  position: Position;
  demo: boolean;
  currency: string;
  onBack: () => void;
};

export const PositionDetail: React.FC<Props> = ({
  token,
  accountId,
  position,
  demo,
  currency,
  onBack,
}) => {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [period, setPeriod] = useState<ChartPeriod>(30);
  const [detail, setDetail] = useState<PositionDetailData | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (demo || !accountId) return;
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    fetchPositionDetail(token, accountId, position.figi, period, position.currentPrice)
      .then((d) => {
        if (!cancelled) setDetail(d);
      })
      .catch(() => {
        if (!cancelled) {
          setDetail(null);
          setFailed(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, accountId, position.figi, position.currentPrice, period, demo]);

  const cur = position.currency || currency;
  const digits = position.quantity % 1 === 0 ? 0 : 2;
  const avg = position.quantity > 0 ? position.invested / position.quantity : 0;
  const up = position.yieldProfit >= 0;

  return (
    <ScrollView contentContainerStyle={[s.page, { paddingBottom: 28 + insets.bottom }]}>
      <Pressable onPress={onBack} hitSlop={12} style={{ paddingVertical: 10 }} accessibilityRole="button">
        <Text style={[s.eye, { fontSize: 14 }]}>← Назад</Text>
      </Pressable>

      <View style={[s.rowTop, { marginBottom: 6 }]}>
        <View style={s.tickerBadge}>
          <Text style={s.tickerText} numberOfLines={1}>
            {position.ticker.slice(0, 4)}
          </Text>
        </View>
        <View style={s.rowMiddle}>
          <Text style={s.rowName}>{position.name}</Text>
          <Text style={s.rowSub}>
            {position.ticker} · {instrumentLabel(position.type)} · лот {position.lot}
            {position.blocked ? ' · заблок.' : ''}
          </Text>
        </View>
      </View>

      <Text style={s.bigValue} numberOfLines={1} adjustsFontSizeToFit>
        {money(position.currentPrice, 2, cur)}
      </Text>
      <View style={s.heroRow}>
        <Pill value={position.yieldPercent} />
        <Text style={[s.heroProfit, { color: up ? C.green : C.red }]}>
          {up ? '+' : ''}
          {money(position.yieldProfit, 2, cur)}
        </Text>
      </View>

      <View style={s.chartCard}>
        {demo ? (
          <Text style={s.emptyHint}>График доступен после подключения токена</Text>
        ) : loading && !detail ? (
          <ActivityIndicator color={C.accent} />
        ) : failed || !detail ? (
          <Text style={s.emptyHint}>Не удалось загрузить свечи</Text>
        ) : detail.closes.length > 1 ? (
          <Sparkline
            data={detail.closes.map((c) => c.price)}
            width={Math.max(width - 64, 100)}
            height={130}
          />
        ) : (
          <Text style={s.emptyHint}>Нет свечей за период</Text>
        )}
        <View style={s.periodRow}>
          {PERIODS.map((p) => (
            <Pressable
              key={p}
              onPress={() => setPeriod(p)}
              style={[s.periodBtn, period === p && s.periodBtnActive]}
              accessibilityRole="button"
            >
              <Text style={[s.periodText, period === p && s.periodTextActive]}>{p} д</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <Text style={s.sectionTitle}>Позиция</Text>
      <View style={s.card}>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Количество</Text>
          <Text style={s.infoVal}>{fmt(position.quantity, digits)} шт</Text>
        </View>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Средняя цена</Text>
          <Text style={s.infoVal}>{money(avg, 2, cur)}</Text>
        </View>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Вложено</Text>
          <Text style={s.infoVal}>{money(position.invested, 0, cur)}</Text>
        </View>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Стоимость</Text>
          <Text style={s.infoVal}>{money(position.totalValue, 0, cur)}</Text>
        </View>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Прибыль</Text>
          <Text style={[s.infoVal, { color: up ? C.green : C.red }]}>
            {up ? '+' : ''}
            {money(position.yieldProfit, 0, cur)} · {signedPct(position.yieldPercent)}
          </Text>
        </View>
      </View>

      <Text style={s.sectionTitle}>Последние операции</Text>
      <View style={s.card}>
        {demo ? (
          <Text style={s.emptyHint}>Доступно после подключения токена</Text>
        ) : !detail ? (
          <Text style={s.emptyHint}>{loading ? 'Загружаем операции…' : 'Операции не загрузились'}</Text>
        ) : detail.operations.length === 0 ? (
          <Text style={s.emptyHint}>Операций за последний год нет</Text>
        ) : (
          detail.operations.slice(0, 20).map((o, i) => (
            <View key={`${o.t}-${i}`} style={s.infoRow}>
              <Text style={s.infoKey}>
                {dmy(o.t)} · {OP_LABELS[o.kind] ?? o.kind.toLowerCase()}
                {o.quantity > 0 ? ` · ${fmt(o.quantity, 0)} шт` : ''}
              </Text>
              <Text style={[s.infoVal, { color: o.payment >= 0 ? C.green : C.text }]}>
                {money(o.payment, 2, o.currency)}
              </Text>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
};
