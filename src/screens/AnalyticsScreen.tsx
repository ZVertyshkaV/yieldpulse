
// Экран «Аналитика»: структура портфеля, отрасли, доход, календарь дивидендов
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';

import type { DividendForecast, IncomeSummary, UpcomingDividend } from '../api/client';
import type { Portfolio, Position, Prefs, Slice } from '../types';
import { C, PALETTE } from '../theme';
import { fmt, money, signedPct } from '../utils/format';
import { Donut } from '../components/ui';
import { DividendTable } from '../components/DividendTable';
import { PayoutCalendar } from '../components/PayoutCalendar';
import { IncomeChart } from '../components/IncomeChart';
import { LiquidGlass } from '../components/glass/LiquidGlass';
import { displayName, isCashPosition } from '../utils/instruments';
import { useBackHandler } from '../components/useBackHandler';
import { s } from '../styles';
import { DISCLAIMER_SHORT } from '../legal';

type View3 = 'positions' | 'sectors' | 'income' | 'calendar';
const CURRENCIES = ['RUB', 'USD', 'EUR', 'CNY'] as const;
type ViewCurrency = (typeof CURRENCIES)[number];
const CURRENCY_SIGN: Record<ViewCurrency, string> = { RUB: '₽', USD: '$', EUR: '€', CNY: '¥' };

const SECTOR_RU: Record<string, string> = {
  financial: 'Финансы',
  energy: 'Энергетика',
  it: 'IT',
  consumer: 'Потребительский сектор',
  telecom: 'Телеком',
  materials: 'Материалы',
  industrials: 'Промышленность',
  real_estate: 'Недвижимость',
  healthcare: 'Здравоохранение',
  utilities: 'Коммунальные услуги',
  transport: 'Транспорт',
  other: 'Прочее',
};

const sectorName = (x?: string): string => {
  if (!x) return 'Не указано';
  // API может отдавать real-estate, real_estate или RealEstate
  const key = x
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .replace(/[-\s]+/g, '_');
  return SECTOR_RU[key] ?? x;
};





const PositionCard: React.FC<{ title: string; item: Position | null }> = ({ title, item }) => {
  if (!item) return null;
  return (
    <View style={s.card}>
      <Text style={s.statLabel}>{title}</Text>
      <View style={s.bestRow}>
        <Text style={s.bestName} numberOfLines={1}>
          {displayName(item)}
        </Text>
        <Text style={[s.bestPct, { color: item.yieldPercent >= 0 ? C.green : C.red }]}>
          {signedPct(item.yieldPercent)}
        </Text>
      </View>
    </View>
  );
};

const VIEWS: Array<{ v: View3; label: string }> = [
  { v: 'positions', label: 'Позиции' },
  { v: 'sectors', label: 'Отрасли' },
  { v: 'income', label: 'Доход' },
  { v: 'calendar', label: 'Календарь' },
];

type Props = {
  data: Portfolio;
  demo: boolean;
  income: IncomeSummary | null;
  incomeLoading: boolean;
  upcoming: UpcomingDividend[] | null; // null — календарь ещё грузится
  forecast: DividendForecast[] | null; // прогноз по истории выплат; null — ещё считается
  prefs: Prefs;
  /** Смена настроек прямо из аналитики — например, переключатель купонов в календаре */
  onPrefs?: (p: Prefs) => void;
  /** Открыть карточку бумаги: сюда переходим, если выбрали её на кольце */
  onOpenPosition?: (p: Position) => void;
  /** Курсы валют к рублю — для пересчёта сумм в валюту просмотра */
  rates?: Record<string, number> | null;
  /** Общая валюта просмотра с экраном портфеля. */
  viewCurrency?: ViewCurrency;
  onViewCurrency?: (currency: ViewCurrency) => void;
};

export const AnalyticsScreen: React.FC<Props> = ({ data, demo, income, incomeLoading, upcoming, forecast, prefs, onPrefs, onOpenPosition, rates, viewCurrency = 'RUB', onViewCurrency }) => {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const donutSize = Math.max(Math.min(width - 48, 220), 140);
  const [view, setView] = useState<View3>(prefs.defaultAnalyticsView);
  // Валюта просмотра — как на экране «Позиции»: тап по сумме переключает
  // ₽ → $ → € → ¥. Курсы те же (rates с родителя), поэтому цифры сходятся.
  const cycleCurrency = () => {
    if (!onViewCurrency) return;
    const i = CURRENCIES.indexOf(viewCurrency);
    onViewCurrency(CURRENCIES[(i + 1) % CURRENCIES.length]);
  };
  // Пересчёт из рублей в валюту просмотра; null — курс не пришёл
  const inView = useMemo(() => {
    return (rub: number): number | null => {
      if (viewCurrency === 'RUB') return rub;
      const rate = rates?.[viewCurrency];
      if (!rate || rate <= 0) return null;
      return rub / rate;
    };
  }, [viewCurrency, rates]);
  const m = (rub: number, d: number): string => {
    const v = inView(rub);
    return v === null ? money(rub, d, 'RUB') : money(v, d, viewCurrency);
  };
  // Значения slices уже пересчитаны в валюту просмотра; не конвертируем их повторно.
  const displayConverted = (value: number, d: number): string =>
    viewCurrency !== 'RUB' && (!rates?.[viewCurrency] || rates[viewCurrency] <= 0)
      ? money(value, d, 'RUB')
      : money(value, d, viewCurrency);
  // Суммы уже в валюте просмотра (пересчитанные значения для кольца)
  const convOr = (rub: number): number => inView(rub) ?? rub;
  // Стартовый вид применяем и при его смене в настройках: экран не перемонтируется,
  // поэтому useState прочитал бы значение только при первом открытии
  useEffect(() => {
    setView(prefs.defaultAnalyticsView);
  }, [prefs.defaultAnalyticsView]);
  const [picked, setPicked] = useState<number | null>(null);
  // «Назад» на Android: из секторов, дохода и календаря — на вид «Позиции»
  useBackHandler(view !== 'positions', () => {
    setPicked(null);
    setView('positions');
  });
  // «Глазик»: прятать денежные суммы, проценты и даты остаются видны
  const hidden = prefs.hideBalances;

  const sorted = useMemo(
    () => [...data.positions].sort((a, b) => b.totalValue - a.totalValue),
    [data.positions],
  );

  // Календарь — только дивиденды по акциям; купоны видны на вкладке «Цель»  // Объявленные выплаты и прогноз в одном списке по дате
  const calendarRows = useMemo(() => {
    if (upcoming === null || forecast === null) return null;
    const declaredSource = upcoming.filter(
      (d) => d.kind === 'dividend' || (d.kind === 'coupon' && prefs.calendarShowCoupons),
    );
    const declaredRows = declaredSource.map((d) => ({
      key: `d-${d.figi}-${d.t}`,
      t: d.t,
      ticker: d.ticker,
      name: d.name,
      total: d.total,
      perShare: d.perShare,
      currency: d.currency,
      quantity: d.quantity,
      kind: d.kind,
      isForecast: false,
    }));
    const forecastRows = (prefs.forecastEnabled ? forecast : []).map((f) => ({
      key: `f-${f.figi}-${f.t}`,
      t: f.t,
      ticker: f.ticker,
      name: f.name,
      total: f.total,
      perShare: f.perShare,
      currency: f.currency,
      quantity: f.quantity,
      // Прогноз строится только по дивидендам — купонного прогноза нет
      kind: 'dividend' as const,
      isForecast: true,
    }));
    return [...declaredRows, ...forecastRows].sort((a, b) => a.t - b.t);
  }, [upcoming, forecast, prefs.calendarShowCoupons, prefs.forecastEnabled]);

  // Сумма выплат по каждому году календаря (в рублях, до налога) — не показываем
  // отдельной таблицей, но итог по месяцам в календаре считается из этих же строк

  const positionSlices: Slice[] = useMemo(() => {
    const head = sorted.slice(0, 6);
    const tail = sorted.slice(6).reduce((acc, p) => acc + p.totalValue, 0);
    const base = head.map((p, i) => ({ label: displayName(p), value: convOr(p.totalValue), color: PALETTE[i % PALETTE.length] }));
    return tail > 0 ? [...base, { label: 'Прочее', value: convOr(tail), color: C.grey }] : base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sorted, viewCurrency, rates]);

  const sectorSlices: Slice[] = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of data.positions) {
      if (p.totalValue <= 0) continue;
      const k = sectorName(p.sector);
      map.set(k, (map.get(k) ?? 0) + p.totalValue);
    }
    const sortedSectors = [...map.entries()].sort((a, b) => b[1] - a[1]);
    const head = sortedSectors.slice(0, 8);
    const tail = sortedSectors.slice(8).reduce((acc, [, value]) => acc + value, 0);
    const base = head.map(([label, value], i) => ({
      label,
      value: convOr(value),
      color: PALETTE[i % PALETTE.length],
    }));
    return tail > 0 ? [...base, { label: 'Прочее', value: convOr(tail), color: C.grey }] : base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.positions, viewCurrency, rates]);

  // Налог — это вычет, а не часть дохода. Кольцо показывает начисления до налога,
  // а «Итого после налогов» считается в карточке ниже, чтобы не складывать налог с доходом.
  const incomeSlices: Slice[] = useMemo(() => {
    if (!income) return [];
    return [
      { label: 'Дивиденды', value: convOr(income.dividends), color: C.green },
      { label: 'Купоны', value: convOr(income.coupons), color: C.accent },
    ].filter((x) => x.value > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [income, viewCurrency, rates]);

  const slices = view === 'positions' ? positionSlices : view === 'sectors' ? sectorSlices : incomeSlices;
  const sliceTotal = slices.reduce((acc, x) => acc + x.value, 0);
  const sel = picked !== null && picked < slices.length ? slices[picked] : null;

  // Какая бумага стоит за сегментом «Позиции»: сегмент — это позиция,
  // а последний «Прочее» — пачка мелких бумаг, для него карточку не открываем.
  const slicePositions = useMemo<Array<Position | null>>(() => {
    if (view !== 'positions') return [];
    const head = sorted.slice(0, 6);
    // «Прочее» — не одна бумага, карточку для него не открываем
    return sorted.length > 6 ? [...head, null] : head;
  }, [sorted, view]);

  // Данные обновились и выбранный сектор исчез — сбрасываем выбор
  useEffect(() => {
    if (picked !== null && picked >= slices.length) setPicked(null);
  }, [picked, slices.length]);

  const rated = useMemo(() => sorted.filter((p) => p.invested > 0 && p.quantity > 0), [sorted]);
  const best = rated.reduce<Position | null>((acc, p) => (!acc || p.yieldPercent > acc.yieldPercent ? p : acc), null);
  const worst = rated.reduce<Position | null>((acc, p) => (!acc || p.yieldPercent < acc.yieldPercent ? p : acc), null);
  // Вложено — только по бумагам: остаток рублей сюда не входит
  const investValue = data.positions
    .filter((p) => !isCashPosition(p.figi, p.ticker, p.name))
    .reduce((acc, p) => acc + p.invested, 0);
  // Календарь и график дохода — в валюте просмотра
  const convRows = useMemo(
    () =>
      calendarRows
        ? calendarRows.map((r) => ({ ...r, total: convOr(r.total), perShare: r.perShare }))
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [calendarRows, viewCurrency, rates],
  );
  const convMonths = useMemo(
    () =>
      income?.months
        ? income.months.map((mm) => ({
            ...mm,
            dividends: convOr(mm.dividends),
            coupons: convOr(mm.coupons),
          }))
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [income, viewCurrency, rates],
  );
  const winnerColor = data.totalYield >= 0 ? C.green : C.red;

  return (
    <ScrollView contentContainerStyle={[s.page, { paddingBottom: 28 + insets.bottom }]}>
      <Text style={s.footer}>{DISCLAIMER_SHORT}</Text>
      <View style={s.statRow}>
        <View style={[s.card, s.statCard]}>
          <Text style={s.statLabel}>Прибыль</Text>
          <Pressable onPress={cycleCurrency} accessibilityRole="button" accessibilityLabel="Сменить валюту">
            <Text style={[s.statValue, { color: winnerColor }]} numberOfLines={1} adjustsFontSizeToFit>
              {hidden ? '•••••' : m(data.totalYield, 0)}
            </Text>
          </Pressable>
        </View>
        <View style={[s.card, s.statCard]}>
          <Text style={s.statLabel}>Вложено</Text>
          <Pressable onPress={cycleCurrency} accessibilityRole="button" accessibilityLabel="Сменить валюту">
            <Text style={s.statValue} numberOfLines={1} adjustsFontSizeToFit>
              {hidden ? '•••••' : m(investValue, 0)}
            </Text>
          </Pressable>
        </View>
      </View>
      <Text style={{ color: C.dim, fontSize: 11, marginTop: 4 }}>
        Валюта: {CURRENCY_SIGN[viewCurrency]} · нажмите на сумму, чтобы сменить
      </Text>

      <View style={s.periodRowEq}>
        {VIEWS.map((x) => (
          <Pressable
            key={x.v}
            onPress={() => {
              setView(x.v);
              setPicked(null);
            }}
            style={[s.periodEq, view === x.v && s.periodBtnActive]}
            accessibilityRole="button"
          >
            <Text style={[s.periodText, view === x.v && s.periodTextActive]} numberOfLines={1} adjustsFontSizeToFit>{x.label}</Text>
          </Pressable>
        ))}
      </View>

      {(view === 'positions' || view === 'sectors' || (view === 'income' && income && slices.length > 0)) && (
        <LinearGradient colors={[C.card2, C.card, C.card]} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.card, s.donutCard, { marginTop: 12 }]}>
          <View style={{ width: donutSize, height: donutSize, alignItems: 'center', justifyContent: 'center' }}>
            <Donut
              data={slices}
              size={donutSize}
              selected={picked}
              onPress={(i) => {
                if (i === null) {
                  setPicked(null);
                  return;
                }
                // Повторный тап по тому же сегменту снимает выбор
                if (picked === i) {
                  setPicked(null);
                  return;
                }
                setPicked(i);
              }}
            />
            <View style={{ position: 'absolute', alignItems: 'center', paddingHorizontal: 30 }}>
              {/* Тап в центр: выбран сегмент — открываем его бумагу, иначе снимаем выбор */}
              <Pressable
                onPress={() => {
                  if (picked !== null && view === 'positions' && onOpenPosition) {
                    const p = slicePositions[picked];
                    if (p) {
                      onOpenPosition(p);
                      return;
                    }
                  }
                  setPicked(null);
                }}
                style={{ alignItems: 'center' }}
                accessibilityRole="button"
                accessibilityLabel={sel ? 'Открыть позицию' : 'Распределение портфеля'}
              >
                <Text style={{ color: C.dim, fontSize: 12 }} numberOfLines={1}>
                  {sel ? sel.label : view === 'income' ? 'До налога' : 'Всего'}
                </Text>
                <Text style={{ color: C.text, fontSize: 16, fontWeight: '600' }} numberOfLines={1} adjustsFontSizeToFit>
                  {hidden ? '•••••' : displayConverted(sel ? sel.value : sliceTotal, 0)}
                </Text>
                {sel && sliceTotal > 0 && (
                  <Text style={{ color: C.dim, fontSize: 12 }}>{fmt((sel.value / sliceTotal) * 100, 1)}%</Text>
                )}
                {/* Доходность выбранной бумаги к её стоимости: (прибыль / вложено) */}
                {sel && view === 'positions' && slicePositions[picked ?? -1] && slicePositions[picked ?? -1]!.invested > 0 && (
                  <Text
                    style={{
                      color: slicePositions[picked ?? -1]!.yieldProfit >= 0 ? C.green : C.red,
                      fontSize: 11,
                      fontWeight: '600',
                      marginTop: 2,
                    }}
                    numberOfLines={1}
                  >
                    {hidden
                      ? '•••%'
                      : `${slicePositions[picked ?? -1]!.yieldProfit >= 0 ? '+' : ''}${fmt(
                          (slicePositions[picked ?? -1]!.yieldProfit / slicePositions[picked ?? -1]!.invested) * 100,
                          1,
                        )}%`}
                  </Text>
                )}
                {sel && view === 'positions' && onOpenPosition && (
                  <Text style={{ color: C.accent, fontSize: 11, marginTop: 4 }}>нажмите ещё раз</Text>
                )}
              </Pressable>
            </View>
          </View>

          <View style={s.legend}>
            {slices.map((sl, i) => (
              <Pressable
                key={`${sl.label}-${i}`}
                // Выбранная строка подсвечивается фоном, а не только цветом текста
                style={[s.legendRow, picked === i && { backgroundColor: C.accentSoft, borderRadius: 10 }]}
                onPress={() => {
                  if (picked === i) {
                    setPicked(null);
                    return;
                  }
                  // Строка, как и сегмент, сначала показывает бумагу — и только
                  // повторный тап по ней открывает карточку
                  setPicked(i);
                }}
              >
                <View style={[s.dot, { backgroundColor: sl.color }]} />
                <Text style={[s.legendLabel, picked === i && { color: C.accent }]} numberOfLines={1}>
                  {sl.label}
                </Text>
                <Text style={[s.legendValue, picked === i && { color: C.text }]}>
                  {hidden ? '•••••' : displayConverted(sl.value, 0)} · {sliceTotal > 0 ? fmt((sl.value / sliceTotal) * 100, 1) : '0'}%
                </Text>
              </Pressable>
            ))}
          </View>
        </LinearGradient>
      )}

      {view === 'income' && (
        <View style={[s.card, { marginTop: 12 }]}>
          {demo ? (
            <Text style={s.emptyHint}>Доход доступен после подключения токена</Text>
          ) : incomeLoading ? (
            <Text style={s.emptyHint}>Загружаем доход за 12 месяцев…</Text>
          ) : !income ? (
            <Text style={s.emptyHint}>Доход не загрузился</Text>
          ) : (
            <>
              <Text style={s.statLabel}>За последние 12 месяцев</Text>
              <View style={s.infoRow}>
                <Text style={s.infoKey}>Дивиденды</Text>
                <Text style={[s.infoVal, { color: C.green }]}>{hidden ? '•••••' : m(income.dividends, 0)}</Text>
              </View>
              <View style={s.infoRow}>
                <Text style={s.infoKey}>Купоны</Text>
                <Text style={[s.infoVal, { color: C.accent }]}>{hidden ? '•••••' : m(income.coupons, 0)}</Text>
              </View>
              <View style={s.infoRow}>
                <Text style={s.infoKey}>Налоги удержано (все)</Text>
                <Text style={[s.infoVal, { color: C.red }]}>{hidden ? '•••••' : `−${m(income.taxes, 0)}`}</Text>
              </View>
              <View style={s.infoRow}>
                <Text style={s.infoKey}>Итого после налогов</Text>
                <Text style={s.infoVal}>
                  {hidden
                    ? '•••••'
                    // К «итогу» относятся только налоги с дивидендов и купонов:
                    // удержания с продаж бумаг к полученному доходу не относятся
                    : m(income.dividends + income.coupons - income.dividendTax - income.couponTax, 0)}
                </Text>
              </View>
            </>
          )}
        </View>
      )}

      {view === 'income' && income && income.months.length > 0 && (
        <LiquidGlass style={{ marginTop: 12, padding: 14 }} borderRadius={16} intensity={0.5}>
          <IncomeChart months={convMonths ?? income.months} currency={viewCurrency} hidden={hidden} />
        </LiquidGlass>
      )}

      {view === 'calendar' && (
        <View style={{ marginTop: 12 }}>
          {demo ? (
            <View style={s.card}>
              <Text style={s.emptyHint}>Календарь доступен после подключения токена</Text>
            </View>
          ) : (
            <>
              <PayoutCalendar
                rows={convRows}
                months={convMonths}
                portfolioValue={convOr(data.totalValue)}
                currency={viewCurrency}
                hidden={hidden}
                showCoupons={prefs.calendarShowCoupons}
                onToggleCoupons={onPrefs ? () => onPrefs({ ...prefs, calendarShowCoupons: !prefs.calendarShowCoupons }) : undefined}
                soonDays={prefs.calendarSoonDays}
              />
              <View style={s.sectionHead}>
                <Text style={s.sectionTitle}>Таблица выплат</Text>
              </View>
              <DividendTable
                rows={convRows ?? []}
                hidden={hidden}
                showCoupons={prefs.calendarShowCoupons}
                currency={viewCurrency}
              />
            </>
          )}
        </View>
      )}

      {view === 'positions' && (
        <>
          <View style={s.sectionHead}>
            <Text style={s.sectionTitle}>Лучшая и худшая</Text>
          </View>
          {rated.length >= 2 ? (
            <>
              <PositionCard title="Лучшая позиция" item={best} />
              <PositionCard title="Худшая позиция" item={worst} />
            </>
          ) : rated.length === 1 ? (
            <PositionCard title="Единственная позиция" item={best} />
          ) : (
            <View style={s.empty}>
              <Text style={s.emptyText}>Пока нечего анализировать</Text>
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
};

// ============================================================================

// ==============================================================================

// ==============================================================================
