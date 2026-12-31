
// Экран «Позиции»: стоимость, график, список бумаг и криптовалюты
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { MotionPressable, ScreenTransition, useReducedMotion } from '../components/Motion';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LiquidGlass } from '../components/glass/LiquidGlass';

import { PERIOD_LIST, type ChartPeriod, type HistoryResult, type Portfolio, type Position, periodLabel, type Prefs } from '../types';
import { C } from '../theme';
import { clock, fmt, money, signedPct } from '../utils/format';
import { badgeText, displayName, instrumentLabel } from '../utils/instruments';
import { HistoryChart, Pill, smoothPoints } from '../components/ui';
import { CandleChart, buildCandles } from '../components/CandleChart';
import { CryptoSection } from '../components/Crypto';
import { s } from '../styles';
import { PositionDetail } from './PositionDetail';
import { DISCLAIMER_SHORT } from '../legal';

const PERIODS = PERIOD_LIST;

// Валюты, в которых можно показать стоимость портфеля. Рубли — основная.
// Порядок ровно такой: ₽ → $ → € → ¥ → снова ₽. Раньше было ₽ → $ → ₽ → ¥:
// нажатие два раза подряд «возвращало» рубль и выглядело как поломка.
const CURRENCIES = ['RUB', 'USD', 'EUR', 'CNY'] as const;
type ViewCurrency = (typeof CURRENCIES)[number];

const CURRENCY_SIGN: Record<ViewCurrency, string> = { RUB: '₽', USD: '$', EUR: '€', CNY: '¥' };

// Строка позиции: тикер, название, цена, стоимость, прибыль и доля
const PositionRow: React.FC<{
  item: Position;
  share: number;
  currency: string;
  hidden: boolean;
  /** Пересчёт суммы из рублей в валюту просмотра; null — курс не пришёл */
  convert?: (rub: number) => number | null;
  /** Валюта просмотра: нужна, чтобы подписи в строке были в той же валюте */
  viewCurrency?: string;
}> = ({ item, share, currency, hidden, convert, viewCurrency }) => {
  const up = item.yieldProfit >= 0;
  const reduceMotion = useReducedMotion();
  const sharePct = Math.min(Math.max(share * 100, 2), 100);
  const shareProgress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) {
      shareProgress.setValue(sharePct);
      return;
    }
    const animation = Animated.timing(shareProgress, {
      toValue: sharePct,
      duration: 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [reduceMotion, sharePct, shareProgress]);
  const animatedShareWidth = shareProgress.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });
  const digits = item.quantity % 1 === 0 ? 0 : 2;
  const cur = item.currency || currency;
  const out = viewCurrency || currency;
  // Стоимость и прибыль позиции переводим в валюту просмотра.
  // Цену за штуку оставляем в валюте бумаги: $150 за акцию — так её и продают.
  const conv = (rub: number, d: number): string => {
    if (!convert || out === 'RUB') return money(rub, d, out);
    const v = convert(rub);
    return v === null ? money(rub, d, 'RUB') : money(v, d, out);
  };

  return (
    <View style={[s.row, item.blocked && { opacity: 0.6 }]}>
      <View style={s.rowTop}>
        <View style={s.tickerBadge}>
          <Text style={s.tickerText} numberOfLines={1}>
            {badgeText(item)}
          </Text>
        </View>

        <View style={s.rowMiddle}>
          <Text style={s.rowName} numberOfLines={1}>
            {displayName(item)}
          </Text>
          <Text style={s.rowSub} numberOfLines={1}>
            {fmt(item.quantity, digits)} шт · {money(item.currentPrice, 2, cur)} ·{' '}
            {instrumentLabel(item.type)}
            {item.blocked ? ' · заблок.' : ''}
          </Text>
        </View>

        <View style={s.rowRight}>
          <Text style={s.rowValue}>{hidden ? '•••••' : item.fxMissing ? '—' : conv(item.totalValue, 0)}</Text>
          <Text style={[s.rowDelta, { color: up ? C.green : C.red }]} numberOfLines={1}>
            {up ? '+' : ''}
            {hidden ? '•••••' : item.fxMissing ? 'курс?' : conv(item.yieldProfit, 0)} · {hidden ? '•••' : signedPct(item.yieldPercent)}
          </Text>
        </View>
      </View>

      {/* Доля позиции — тонкая полоска на всю ширину строки */}
      <View style={s.shareTrack}>
        <Animated.View
          style={[
            s.shareFill,
            {
              width: animatedShareWidth,
              backgroundColor: up ? C.green : C.red,
            },
          ]}
        />
      </View>
      <Text style={s.shareLabel}>{hidden ? '•••' : `${fmt(share * 100, 1)}%`} портфеля</Text>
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
  offline?: boolean;
  history: HistoryResult | null;
  historyLoading: boolean;
  period: ChartPeriod;
  onPeriodChange: (p: ChartPeriod) => void;
  prefs: Prefs;
  onPrefs: (patch: Partial<Prefs>) => void;
  needsLoad: boolean;
  onRefresh: () => void;
  onReconnect: () => void;
  /** Позиция, которую надо открыть сразу (переход из аналитики по кольцу) */
  openPosition?: Position | null;
  /** Вызывается, когда переход выполнен и App может его сбросить */
  onOpenPositionHandled?: () => void;
  /** Валюта просмотра и курсы — общие для «Позиций» и «Аналитики» */
  viewCurrency?: ViewCurrency;
  onViewCurrency?: (c: ViewCurrency) => void;
  rates?: Record<string, number> | null;
};

export const PortfolioScreen: React.FC<Props> = ({
  data,
  token,
  demo,
  refreshing,
  updatedAt,
  fromCache = false,
  offline = false,
  history,
  historyLoading,
  period,
  onPeriodChange,
  prefs,
  onPrefs,
  needsLoad,
  onRefresh,
  onReconnect,
  openPosition = null,
  onOpenPositionHandled,
  viewCurrency = 'RUB',
  onViewCurrency,
  rates: ratesProp = null,
}) => {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const chartWidth = Math.max(width - 74, 100);
  const [chartMode, setChartMode] = useState<'line' | 'candles'>('line');
  const [selected, setSelected] = useState<Position | null>(null);

  // Переход из аналитики: открываем карточку выбранной бумаги и просим App
  // сбросить «заказ», чтобы он не сработал повторно при возврате на вкладку
  useEffect(() => {
    if (!openPosition) return;
    setSelected(openPosition);
    onOpenPositionHandled?.();
  }, [openPosition, onOpenPositionHandled]);
  // Поиск хранится только на экране: не сохраняется в настройках и не пишет на диск при каждой букве
  const [query, setQuery] = useState('');
  const showBlockedFilter = prefs.showBlocked;

  // Валюта, в которой показана стоимость портфеля. По тапу по сумме
  // переключается ₽ → $ → € → ¥ и обратно. Курсы — те же, что для пересчёта
  // позиций (Мосбиржа), поэтому цифры сходятся с портфелем.
  // Валюта просмотра приходит из App (общая с «Аналитикой»), курсы — тоже.
  // Если их не передали (старые вызовы), остаётся рубль.
  const rates = ratesProp;

  const cycleCurrency = useCallback(() => {
    if (!onViewCurrency) return;
    const i = CURRENCIES.indexOf(viewCurrency);
    onViewCurrency(CURRENCIES[(i + 1) % CURRENCIES.length]);
  }, [onViewCurrency, viewCurrency]);

  // Пересчёт в выбранную валюту: сумма в рублях / сколько рублей за единицу
  const inView = useCallback(
    (rub: number): number | null => {
      if (viewCurrency === 'RUB') return rub;
      const rate = rates?.[viewCurrency];
      if (!rate || rate <= 0) return null;
      return rub / rate;
    },
    [viewCurrency, rates],
  );
  // Портфель, где курс валюты не пришёл: позиции в этой валюте в сумму не входят
  // (fxMissing), поэтому долю считаем от суммы учтённых бумаг, а не от всего totalValue.
  const accountedValue = useMemo(
    () => data.positions.reduce((acc, p) => acc + (p.fxMissing ? 0 : p.totalValue), 0),
    [data.positions],
  );

  // Сортировка с учётом предпочтений пользователя
  const sorted = useMemo(() => {
    const arr = [...data.positions];
    arr.sort((a, b) => {
      switch (prefs.sortBy) {
        case 'name':
          return a.name.localeCompare(b.name, 'ru');
        case 'yield':
          return b.yieldPercent - a.yieldPercent;
        case 'type':
          return a.type.localeCompare(b.type) || b.totalValue - a.totalValue;
        case 'value':
        default:
          return b.totalValue - a.totalValue;
      }
    });
    return arr;
  }, [data.positions, prefs.sortBy]);

  // Фильтры: поиск, заблокированные, мелкие, плюс/минус
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sorted.filter(
      (p) =>
        (showBlockedFilter || !p.blocked) &&
        p.totalValue >= prefs.hideBelow &&
        (q === '' || p.ticker.toLowerCase().includes(q) || p.name.toLowerCase().includes(q)) &&
        (prefs.profitFilter === 'all' ||
          (prefs.profitFilter === 'profit' && p.yieldPercent > 0) ||
          (prefs.profitFilter === 'loss' && p.yieldPercent < 0)),
    );
  }, [sorted, showBlockedFilter, prefs.hideBelow, query, prefs.profitFilter]);

  const hiddenCount = sorted.length - visible.length;

  // Сглаженная линия для показа; начало и конец периода берём из сырых данных
  const smooth = useMemo(() => (history ? smoothPoints(history.points, 5) : null), [history]);

  const up = data.totalYield >= 0;

  // Открытая позиция берётся из свежих данных, чтобы цифры обновлялись вместе с портфелем
  const selectedLive = selected
    ? data.positions.find((p) => p.figi === selected.figi && p.currency === selected.currency) ?? selected
    : null;

  if (selected && selectedLive) {
    return (
      <ScreenTransition key={`${selectedLive.figi}-${selectedLive.currency}`}>
        <PositionDetail
          token={token}
          accountId={data.accountId}
          position={selectedLive}
          demo={demo}
          currency={data.currency}
          hidden={prefs.hideBalances}
          taxRate={prefs.taxRate}
          onBack={() => setSelected(null)}
        />
      </ScreenTransition>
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
      {offline && (
        <View style={s.demoBanner}>
          <Text style={s.demoText}>Нет сети · показан последний сохранённый портфель</Text>
        </View>
      )}
      <LiquidGlass
        intensity={0.38}
        borderRadius={26}
        blurAmount={32}
        style={{ borderRadius: 26, paddingHorizontal: 19, paddingTop: 18, paddingBottom: 16, marginBottom: 16, borderWidth: 1, borderColor: C.line }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
          <Text style={s.label}>Стоимость портфеля</Text>
          <View style={{ backgroundColor: C.accentSoft, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5 }}>
            <Text style={{ color: C.accent, fontSize: 11, fontWeight: '700' }}>{CURRENCY_SIGN[viewCurrency]} · ПОРТФЕЛЬ</Text>
          </View>
        </View>
        <MotionPressable onPress={cycleCurrency} accessibilityRole="button" accessibilityLabel="Сменить валюту стоимости">
          <Text
            style={s.bigValue}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
            accessibilityRole="text"
          >
            {prefs.hideBalances
              ? '•••••'
              : (() => {
                  const v = inView(data.totalValue);
                  // Курс ещё не пришёл — показываем рубли, чтобы не было прочерка
                  if (v === null) return money(data.totalValue, 2, 'RUB');
                  return money(v, 2, viewCurrency);
                })()}
          </Text>
        </MotionPressable>
        <Text style={[s.hint, { marginTop: 5 }]}>
          {prefs.hideBalances
            ? 'Нажмите на сумму, чтобы сменить валюту'
            : inView(data.totalValue) === null
              ? 'Курс не получен — показываем в рублях'
              : `Валюта: ${CURRENCY_SIGN[viewCurrency]} · нажмите на сумму, чтобы сменить`}
        </Text>

        <View style={[s.heroRow, { marginBottom: 0 }]}>
          <Pill value={data.yieldPercent} />
          <Text style={[s.heroProfit, { color: up ? C.green : C.red }]} numberOfLines={1}>
            {up ? '+' : ''}
            {prefs.hideBalances
              ? '•••••'
              : (() => {
                  const v = inView(data.totalYield);
                  if (v === null) return money(data.totalYield, 2, 'RUB');
                  return money(v, 2, viewCurrency);
                })()}{' '}
            · всего, с покупки
          </Text>
        </View>
      </LiquidGlass>

      <LiquidGlass intensity={0.34} borderRadius={26} blurAmount={30} style={s.chartCard}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6, gap: 8 }}>
          <Text style={{ flex: 1, color: C.dim, fontSize: 12 }}>График</Text>
          <MotionPressable
            onPress={() => setChartMode('line')}
            style={[s.periodEq, chartMode === 'line' && s.periodBtnActive, { paddingHorizontal: 10 }]}
            accessibilityRole="button"
            accessibilityLabel="График линией"
          >
            <Text style={[s.periodText, chartMode === 'line' && s.periodTextActive]} numberOfLines={1}>Линия</Text>
          </MotionPressable>
          <MotionPressable
            onPress={() => setChartMode('candles')}
            style={[s.periodEq, chartMode === 'candles' && s.periodBtnActive, { paddingHorizontal: 10 }]}
            accessibilityRole="button"
            accessibilityLabel="График свечами"
          >
            <Text style={[s.periodText, chartMode === 'candles' && s.periodTextActive]} numberOfLines={1}>Свечи</Text>
          </MotionPressable>
        </View>
        {demo ? (
          <Text style={s.emptyHint}>График появится после подключения токена</Text>
        ) : smooth && history && smooth.length > 1 ? (
          chartMode === 'candles' ? (
            <CandleChart
              candles={buildCandles(history.points.map((pt) => ({ t: pt.t, price: pt.value })), 1)}
              width={chartWidth}
              height={200}
              currency={data.currency}
              hint="Свечи портфеля: двумя пальцами — масштаб, свайпом — сдвиг, тап — свеча"
            />
          ) : (
            <HistoryChart
              points={smooth}
              width={chartWidth}
              height={150}
              currency={data.currency}
              startValue={history.points[0].value}
              endValue={history.points[history.points.length - 1].value}
              periodLabel={periodLabel(period)}
            />
          )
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
        <View style={s.periodRowEq}>
          {PERIODS.map((p) => (
            <MotionPressable
              key={p}
              onPress={() => onPeriodChange(p)}
              style={[s.periodEq, period === p && s.periodBtnActive]}
              accessibilityRole="button"
              accessibilityLabel={`Период: ${periodLabel(p)}`}
            >
              <Text style={[s.periodText, period === p && s.periodTextActive]} numberOfLines={1} adjustsFontSizeToFit>{periodLabel(p)}</Text>
            </MotionPressable>
          ))}
        </View>
      </LiquidGlass>

      <View style={s.sectionHead}>
        <Text style={s.sectionTitle}>Позиции</Text>
        <Text style={s.sectionSub}>
          {visible.length}
          {hiddenCount > 0 ? ` · скрыто ${hiddenCount}` : ''}
        </Text>
      </View>

      {/* Поиск по тикеру или названию */}
      <TextInput
        style={s.searchInput}
        placeholder="Поиск: тикер или название"
        placeholderTextColor={C.dim}
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        autoCorrect={false}
        clearButtonMode="while-editing"
      />

      {/* Быстрые фильтры: всё / плюс / минус */}
      <View style={s.filterRow}>
        {(
          [
            ['all', 'Все'],
            ['profit', 'В плюсе'],
            ['loss', 'В минусе'],
          ] as const
        ).map(([key, label]) => (
          <MotionPressable
            key={key}
            onPress={() => onPrefs({ profitFilter: key })}
            style={[s.chipBtn, prefs.profitFilter === key && s.chipBtnActive]}
          >
            <Text style={[s.chipText, prefs.profitFilter === key && s.chipTextActive]}>{label}</Text>
          </MotionPressable>
        ))}
      </View>

      {needsLoad && (
        <View style={s.empty}>
          <Text style={s.emptyText}>Портфель не загружен</Text>
          <Text style={s.emptyHint}>Потяните вниз, чтобы обновить</Text>
        </View>
      )}

      {!needsLoad &&
        visible.map((p) => (
          <MotionPressable
            key={`${p.figi}-${p.currency}`}
            style={{ marginBottom: 12 }}
            onPress={() => setSelected(p)}
            accessibilityRole="button"
            accessibilityLabel={`Открыть ${p.name}`}
          >
            <LiquidGlass intensity={0.24} borderRadius={20} blurAmount={24} style={[s.card, { marginBottom: 0 }]}>
            <PositionRow
              item={p}
              share={accountedValue > 0 && !p.fxMissing ? p.totalValue / accountedValue : 0}
              currency={data.currency}
              hidden={prefs.hideBalances}
              convert={inView}
              viewCurrency={viewCurrency}
            />
            </LiquidGlass>
          </MotionPressable>
        ))}

      {!needsLoad && visible.length === 0 && (
        <View style={s.empty}>
          <Text style={s.emptyText}>
            {query || prefs.profitFilter !== 'all' ? 'Ничего не найдено' : 'Позиций нет'}
          </Text>
          <Text style={s.emptyHint}>
            {query || prefs.profitFilter !== 'all'
              ? 'Сбросьте фильтры или поиск'
              : 'Купите бумагу, проверьте фильтры в настройках или токен'}
          </Text>
          {!demo && (
            <MotionPressable style={[s.btn, s.btnGhost, s.emptyBtn]} onPress={onReconnect}>
              <Text style={s.btnGhostText}>Переподключиться</Text>
            </MotionPressable>
          )}
        </View>
      )}

      {prefs.cryptoEnabled && (
        <CryptoSection
          currency={prefs.cryptoCurrency}
          initialDays={prefs.cryptoDays}
          customCoins={prefs.cryptoCoins}
          onCoinsChange={(coins) => onPrefs({ cryptoCoins: coins })}
          hiddenBase={prefs.cryptoHiddenBase}
          onHiddenBaseChange={(ids) => onPrefs({ cryptoHiddenBase: ids })}
        />
      )}

      {/* Справочные данные — внизу экрана, как на вкладке «Цель»:
          вверху эта подпись мешала смотреть на цифры */}
      <Text style={s.footer}>{DISCLAIMER_SHORT}</Text>
    </ScrollView>
  );
};

// ============================================================================

// ==============================================================================

// ==============================================================================
