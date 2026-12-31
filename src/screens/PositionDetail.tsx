
// Детали позиции: график с подписями, доход (дивиденды или купоны), операции
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { MotionPressable } from '../components/Motion';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  fetchAssetFundamentals,
  fetchBondCoupons,
  fetchBondSchedule,
  fetchDividends,
  fetchPositionDetail,
  type AssetFundamentals,
  type BondSchedule,
  type PayoutItem,
  type PositionDetailData,
} from '../api/client';
import { PERIOD_LIST, periodDays, periodLabel, type ChartPeriod, type Position } from '../types';
import { C } from '../theme';
import { daysUntil, dateRu, fmt, money, moneyShort, signedPct } from '../utils/format';
import { badgeText, displayName, instrumentLabel } from '../utils/instruments';
import { Pill, Sparkline, CandleChart, type CandleHover } from '../components/ui';
import { useBackHandler } from '../components/useBackHandler';
import { s } from '../styles';
import { LiquidGlass } from '../components/glass/LiquidGlass';
import { DISCLAIMER_SHORT } from '../legal';

const PERIODS = PERIOD_LIST;
const DAY = 24 * 60 * 60 * 1000;

// Подписи операций: налоги и выплаты на понятном языке
const OP_LABELS: Record<string, string> = {
  BUY: 'Покупка',
  BUY_CARD: 'Покупка',
  SELL: 'Продажа',
  SELL_CARD: 'Продажа',
  COUPON: 'Купон',
  DIVIDEND: 'Дивиденды',
  DIVIDEND_TAX: 'Налог с дивидендов',
  TAX_DIVIDEND: 'Налог с дивидендов',
  COUPON_TAX: 'Налог с купона',
  TAX_COUPON: 'Налог с купона',
  BROKER_FEE: 'Комиссия брокера',
  TAX: 'Налог',
  TAX_BENEFIT: 'Возврат налога',
  INPUT_SECURITIES: 'Зачисление бумаг',
  OUTPUT_SECURITIES: 'Списание бумаг',
  INPUT: 'Пополнение',
  OUTPUT: 'Вывод',
};

const dmy = (t: number): string => {
  const d = new Date(t);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
};

type Tab = 'price' | 'overview' | 'income' | 'ops';

type Props = {
  token: string;
  accountId: string;
  position: Position;
  demo: boolean;
  currency: string;
  // «Глазик»: скрыть суммы, относящиеся к деньгам пользователя
  hidden: boolean;
  // Ставка НДФЛ из настроек, %
  taxRate: number;
  onBack: () => void;
};

export const PositionDetail: React.FC<Props> = ({ token, accountId, position, demo, currency, hidden, taxRate, onBack }) => {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('price');
  const [period, setPeriod] = useState<ChartPeriod>(30);
  // «Назад» на Android: с вкладок «Доход» и «Операции» — на «Цену», из карточки — в портфель
  useBackHandler(true, () => {
    if (tab !== 'price') setTab('price');
    else onBack();
  });
  const [detail, setDetail] = useState<PositionDetailData | null>(null);
  const [payouts, setPayouts] = useState<PayoutItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  // Цена нужна только для масштаба свечей: через ref, чтобы автообновление не перезагружало график
  const priceRef = useRef(position.currentPrice);
  priceRef.current = position.currentPrice;

  const isBond = /bond/i.test(position.type);
  const isShare = /share/i.test(position.type);
  const cur = position.currency || currency; // валюта цены и выплат бумаги
  const baseCur = currency || 'RUB'; // суммы позиции считаются в рублях
  const digits = position.quantity % 1 === 0 ? 0 : 2;
  const avg = position.quantity > 0 ? position.invested / position.quantity : 0;
  const up = position.yieldProfit >= 0;
  const fx = Boolean(position.fxMissing); // курс валюты неизвестен — рублёвых сумм нет

  // График и операции
  useEffect(() => {
    if (demo || !accountId) return;
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    fetchPositionDetail(token, accountId, position.figi, periodDays(period), priceRef.current)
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
  }, [token, accountId, position.figi, period, demo]);

  // Дивиденды (акции) или купоны (облигации) за три года и год вперёд
  useEffect(() => {
    if (demo || (!isShare && !isBond)) return;
    let cancelled = false;
    setPayouts(null);
    const now = Date.now();
    const request = isBond
      ? fetchBondCoupons(token, position.figi, now - 3 * 365 * DAY, now + 365 * DAY)
      : fetchDividends(token, position.figi, now - 3 * 365 * DAY, now + 365 * DAY, taxRate);
    request
      .then((items) => {
        if (!cancelled) setPayouts(items);
      })
      .catch(() => {
        if (!cancelled) setPayouts([]);
      });
    return () => {
      cancelled = true;
    };
  }, [token, position.figi, demo, isShare, isBond, taxRate]);

  const first = detail && detail.closes.length ? detail.closes[0].price : 0;
  const last = detail && detail.closes.length ? detail.closes[detail.closes.length - 1].price : 0;
  const chgRub = last - first;
  const chgPct = first > 0 ? (chgRub / first) * 100 : 0;

  // Hover state for candle chart
  const [candleHover, setCandleHover] = useState<CandleHover>({ candle: null, x: 0 });

  // Выплаты за последние 12 месяцев (факт) и в ближайший год (план)
  const now = Date.now();
  const paidYear = (payouts ?? []).filter((x) => x.t <= now && x.t >= now - 365 * DAY);
  const plannedYear = (payouts ?? []).filter((x) => x.t > now && x.t <= now + 365 * DAY);
  const paidSum = paidYear.reduce((a, x) => a + x.amount, 0);
  const yieldPct = position.currentPrice > 0 && position.quantity > 0 ? (paidSum / position.currentPrice) * 100 : 0;
  const plannedYieldPct =
    position.currentPrice > 0
      ? (plannedYear.reduce((a, x) => a + x.amount, 0) / position.currentPrice) * 100
      : 0;

  // Расписание облигации: погашение и ближайший купон
  const [bondSchedule, setBondSchedule] = useState<BondSchedule | null>(null);
  const [fundamentals, setFundamentals] = useState<AssetFundamentals | null>(null);
  const [fundamentalsLoading, setFundamentalsLoading] = useState(false);
  const [fundamentalsFailed, setFundamentalsFailed] = useState(false);
  useEffect(() => {
    if (demo || !isBond || !position.figi) return;
    let cancelled = false;
    fetchBondSchedule(token, position.figi)
      .then((bs) => {
        if (!cancelled) setBondSchedule(bs);
      })
      .catch(() => {
        if (!cancelled) setBondSchedule(null);
      });
    return () => {
      cancelled = true;
    };
  }, [token, position.figi, demo, isBond]);

  // Фундаментальные показатели подгружаем при открытии вкладки «Обзор»
  useEffect(() => {
    if (tab !== 'overview') return;
    if (demo || !position.figi) {
      setFundamentals(null);
      setFundamentalsFailed(false);
      return;
    }
    let cancelled = false;
    setFundamentalsLoading(true);
    setFundamentalsFailed(false);
    fetchAssetFundamentals(token, position.figi)
      .then((f) => {
        if (cancelled) return;
        setFundamentals(f);
        setFundamentalsFailed(!f);
      })
      .catch(() => {
        if (!cancelled) {
          setFundamentals(null);
          setFundamentalsFailed(true);
        }
      })
      .finally(() => {
        if (!cancelled) setFundamentalsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tab, token, position.figi, demo]);

  const maturity = bondSchedule && bondSchedule.maturity > 0 ? bondSchedule.maturity : null;
  const daysToMaturity = maturity !== null ? daysUntil(maturity) : null;
  const nextCouponDays = bondSchedule?.nextCoupon
    ? daysUntil(bondSchedule.nextCoupon.date)
    : null;
  const nextCouponTotal = bondSchedule?.nextCoupon
    ? bondSchedule.nextCoupon.amount * position.quantity
    : 0;

  const tabBtn = (k: Tab, label: string) => (
    <MotionPressable
      key={k}
      onPress={() => setTab(k)}
      style={[s.periodEq, tab === k && s.periodBtnActive]}
      accessibilityRole="button"
    >
      <Text style={[s.periodText, tab === k && s.periodTextActive]} numberOfLines={1} adjustsFontSizeToFit>{label}</Text>
    </MotionPressable>
  );

  return (
    <ScrollView contentContainerStyle={[s.page, { paddingBottom: 28 + insets.bottom }]}>
      <MotionPressable onPress={onBack} hitSlop={12} style={{ paddingVertical: 10 }} accessibilityRole="button">
        <Text style={[s.eye, { fontSize: 14 }]}>← К позициям</Text>
      </MotionPressable>
      <Text style={s.footer}>{DISCLAIMER_SHORT}</Text>

      <LiquidGlass intensity={0.36} borderRadius={22} blurAmount={28} style={{ padding: 18, marginTop: 6, marginBottom: 14 }}>
        <View style={[s.rowTop, { marginBottom: 6 }]}>
          <View style={s.tickerBadge}>
            <Text style={s.tickerText} numberOfLines={1}>
              {badgeText(position)}
            </Text>
          </View>
          <View style={s.rowMiddle}>
            <Text style={s.rowName}>{displayName(position)}</Text>
            <Text style={s.rowSub}>
              {instrumentLabel(position.type)} · лот {position.lot}
              {position.blocked ? ' · заблок.' : ''}
            </Text>
          </View>
        </View>

        <Text style={s.bigValue} numberOfLines={1} adjustsFontSizeToFit>
          {money(position.currentPrice, 2, cur)}
        </Text>
        <View style={[s.heroRow, { marginBottom: 0 }]}>
          <Pill value={position.yieldPercent} />
          <Text style={[s.heroProfit, { color: up ? C.green : C.red }]}>
            {up ? '+' : ''}
            {hidden ? '•••••' : fx ? '—' : money(position.yieldProfit, 2, baseCur)} · всего, с покупки
          </Text>
        </View>
      </LiquidGlass>

      {/* Для облигаций: срок до погашения и ближайший купон — справочные данные внизу экрана */}

      <View style={s.periodRowEq}>
        {tabBtn('price', 'Цена')}
        {tabBtn('overview', 'Обзор')}
        {tabBtn('income', isBond ? 'Купоны' : isShare ? 'Дивиденды' : 'Доход')}
        {tabBtn('ops', 'Операции')}
      </View>

      {tab === 'overview' && (
        <LiquidGlass intensity={0.3} borderRadius={20} blurAmount={26} style={[s.card, { marginTop: 12 }]}>
          <Text style={[s.sectionTitle, { marginTop: 0 }]}>О компании</Text>
          {fundamentalsLoading ? (
            <ActivityIndicator color={C.accent} style={{ marginVertical: 18 }} />
          ) : !position.figi || demo ? (
            <Text style={s.emptyHint}>Данные доступны для реального портфеля.</Text>
          ) : fundamentalsFailed || !fundamentals ? (
            <Text style={s.emptyHint}>Фундаментальные данные недоступны для этой бумаги.</Text>
          ) : (
            (() => {
              const f = fundamentals;
              const cur = f.currency || 'RUB';
              const num = (v: number, d = 2): string => (v ? fmt(v, d) : '—');
              const pctv = (v: number): string => (v ? `${fmt(v, 1)}%` : '—');
              const floatPct = f.freeFloat > 0 ? (f.freeFloat <= 1 ? f.freeFloat * 100 : f.freeFloat) : 0;
              const rows: Array<[string, string]> = [
                ['Капитализация', f.marketCap ? moneyShort(f.marketCap, cur) : '—'],
                ['P/E', num(f.pe)],
                ['P/B', num(f.pb)],
                ['P/S', num(f.ps)],
                ['EV/EBITDA', num(f.evEbitda)],
                ['Выручка (12 мес)', f.revenue ? moneyShort(f.revenue, cur) : '—'],
                ['Чистая прибыль (12 мес)', f.netIncome ? moneyShort(f.netIncome, cur) : '—'],
                ['EBITDA (12 мес)', f.ebitda ? moneyShort(f.ebitda, cur) : '—'],
                ['Маржа чистой прибыли', pctv(f.netMargin)],
                ['ROE', pctv(f.roe)],
                ['ROA', pctv(f.roa)],
                ['Долг / EBITDA', num(f.debtToEbitda)],
                ['Чистый долг / EBITDA', num(f.netDebtToEbitda)],
                ['Дивдоходность (12 мес)', pctv(f.dividendYield)],
                ['Дивиденд на акцию', f.dps ? money(f.dps, 2, cur) : '—'],
                ['Выплаты от прибыли', pctv(f.payoutRatio)],
                ['В свободном обращении', pctv(floatPct)],
                ['Диапазон за 52 недели', f.high52 && f.low52 ? `${moneyShort(f.low52, cur)} – ${moneyShort(f.high52, cur)}` : '—'],
                ['Бета', num(f.beta)],
                ['Сотрудников', f.employees ? fmt(f.employees, 0) : '—'],
              ];
              return rows.map(([k, v]) => (
                <View key={k} style={s.infoRow}>
                  <Text style={s.infoKey}>{k}</Text>
                  <Text style={s.infoVal}>{v}</Text>
                </View>
              ));
            })()
          )}
          <Text style={[s.axisText, { marginTop: 10 }]}>
            Данные Т-Инвестиций на текущую дату, расчётные мультипликаторы. Не инвестиционная рекомендация.
          </Text>
        </LiquidGlass>
      )}

      {tab === 'price' && (
        <>
          <LiquidGlass intensity={0.34} borderRadius={22} blurAmount={28} style={[s.chartCard, { marginTop: 12 }]}>
            <Text style={{ color: chgRub >= 0 ? C.green : C.red, fontSize: 14, fontWeight: '600' }}>
              за {periodLabel(period)}: {chgRub >= 0 ? '+' : ''}
              {money(chgRub, 2, cur)} ({signedPct(chgPct)})
            </Text>
            <Text style={s.axisText}>
              {first > 0 ? `от ${money(first, 2, cur)} до ${money(last, 2, cur)} · цена закрытия` : 'Цена закрытия по дням'}
            </Text>
            {/* Hover info for candle chart */}
            {candleHover.candle && (
              <View style={{ marginTop: 8, padding: 8, backgroundColor: C.card2, borderRadius: 8 }}>
                <Text style={{ color: C.text, fontSize: 13, fontWeight: '500' }}>
                  {candleHover.candle.t
                    ? detail?.interval === 'hour'
                      ? new Date(candleHover.candle.t).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
                      : new Date(candleHover.candle.t).toLocaleDateString('ru-RU', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })
                    : ''}
                </Text>
                <Text style={{ color: C.dim, fontSize: 12, marginTop: 2 }}>
                  O {money(candleHover.candle.open, 2, cur)}  H {money(candleHover.candle.high, 2, cur)}  L {money(candleHover.candle.low, 2, cur)}  C {money(candleHover.candle.close, 2, cur)}
                </Text>
              </View>
            )}
            <View style={{ marginTop: 8 }}>
              {demo ? (
                <Text style={s.emptyHint}>График доступен после подключения токена</Text>
              ) : loading && !detail ? (
                <ActivityIndicator color={C.accent} />
              ) : failed || !detail ? (
                <Text style={s.emptyHint}>Не удалось загрузить свечи</Text>
              ) : detail.candles.length > 1 ? (
                <CandleChart
                  candles={detail.candles}
                  width={Math.max(width - 74, 100)}
                  height={150}
                  interval={detail.interval}
                  onHover={setCandleHover}
                />
              ) : detail.closes.length > 1 ? (
                <Sparkline data={detail.closes.map((c) => c.price)} width={Math.max(width - 74, 100)} height={130} />
              ) : (
                <Text style={s.emptyHint}>Нет свечей за период</Text>
              )}
            </View>
            <View style={s.periodRowEq}>
              {PERIODS.map((p) => (
                <MotionPressable
                  key={p}
                  onPress={() => {
                    setPeriod(p);
                    setCandleHover({ candle: null, x: 0 });
                  }}
                  style={[s.periodEq, period === p && s.periodBtnActive]}
                  accessibilityRole="button"
                >
                  <Text style={[s.periodText, period === p && s.periodTextActive]} numberOfLines={1} adjustsFontSizeToFit>{periodLabel(p)}</Text>
                </MotionPressable>
              ))}
            </View>
          </LiquidGlass>

        </>
      )}

      {tab === 'income' && (
        <>
          <Text style={[s.sectionTitle, { marginTop: 12 }]}>
            {isBond ? 'Купоны и доходность' : isShare ? 'Дивиденды и доходность' : 'Доход'}
          </Text>
          {demo ? (
            <View style={s.card}>
              <Text style={s.emptyHint}>Доступно после подключения токена</Text>
            </View>
          ) : !isShare && !isBond ? (
            <View style={s.card}>
              <Text style={s.emptyHint}>Для этого типа бумаг выплаты не отображаются</Text>
            </View>
          ) : payouts === null ? (
            <View style={s.card}>
              <ActivityIndicator color={C.accent} />
            </View>
          ) : (
            <>
              <View style={s.card}>
                <View style={s.infoRow}>
                  <Text style={s.infoKey}>{isBond ? 'Купонов за 12 мес.' : 'Дивидендов за 12 мес.'}</Text>
                  <Text style={s.infoVal}>{hidden ? '•••••' : money(paidSum, 2, cur)}</Text>
                </View>
                <View style={s.infoRow}>
                  <Text style={s.infoKey}>Доходность за 12 мес.</Text>
                  <Text style={s.infoVal}>{fmt(yieldPct, 2)}%</Text>
                </View>
                <View style={s.infoRow}>
                  <Text style={s.infoKey}>Запланировано на год</Text>
                  <Text style={s.infoVal}>
                    {hidden ? '•••••' : money(plannedYear.reduce((a, x) => a + x.amount, 0), 2, cur)} · {fmt(plannedYieldPct, 2)}%
                  </Text>
                </View>
                <View style={s.infoRow}>
                  <Text style={s.infoKey}>После налога {taxRate}% (ориентировочно)</Text>
                  <Text style={s.infoVal}>{hidden ? '•••••' : money(paidSum * (1 - taxRate / 100), 2, cur)}</Text>
                </View>
              </View>

              <Text style={s.sectionTitle}>{isBond ? 'График купонов' : 'История выплат'}</Text>
              <View style={s.card}>
                {payouts.length === 0 ? (
                  <Text style={s.emptyHint}>Выплат в данных API не найдено</Text>
                ) : (
                  [...payouts]
                    .reverse()
                    .slice(0, 30)
                    .map((x, i) => (
                      <View key={`${x.t}-${i}`} style={s.infoRow}>
                        <Text style={s.infoKey}>
                          {dmy(x.t)}
                          {x.t > now ? ' · план' : ''}
                        </Text>
                        <Text style={[s.infoVal, { color: x.t > now ? C.dim : C.green }]}>
                          {hidden ? '••••• на бумагу' : `${money(x.amount, 2, x.currency)} на бумагу`}
                        </Text>
                      </View>
                    ))
                )}
              </View>
              <Text style={s.footer}>
                Налог удерживается брокером. Сумма после налога — ориентировочный расчёт по ставке {taxRate}%.
              </Text>
            </>
          )}
        </>
      )}

      {tab === 'ops' && (
        <>
          <Text style={[s.sectionTitle, { marginTop: 12 }]}>Операции за год</Text>
          <View style={s.card}>
            {demo ? (
              <Text style={s.emptyHint}>Доступно после подключения токена</Text>
            ) : !detail ? (
              <Text style={s.emptyHint}>{loading ? 'Загружаем операции…' : 'Операции не загрузились'}</Text>
            ) : detail.operations.length === 0 ? (
              <Text style={s.emptyHint}>Операций за последний год нет</Text>
            ) : (
              detail.operations.slice(0, 30).map((o, i) => (
                <View key={`${o.t}-${i}`} style={s.infoRow}>
                  <Text style={s.infoKey}>
                    {dmy(o.t)} · {OP_LABELS[o.kind] ?? o.kind.toLowerCase()}
                    {o.quantity > 0 ? ` · ${fmt(o.quantity, 0)} шт` : ''}
                  </Text>
                  <Text style={[s.infoVal, { color: o.payment >= 0 ? C.green : C.text }]}>
                    {hidden ? '•••••' : money(o.payment, 2, o.currency)}
                  </Text>
                </View>
              ))
            )}
          </View>
        </>
      )}
      {/* Справочные данные — всегда в самом низу экрана */}
      {isBond && (
        <View style={s.card}>
          <View style={s.infoRow}>
            <Text style={s.infoKey}>До погашения</Text>
            <Text style={s.infoVal}>
              {daysToMaturity !== null
                ? daysToMaturity > 0
                  ? `${daysToMaturity} дн · ${dateRu(maturity)}`
                  : 'погашена'
                : '—'}
            </Text>
          </View>
          <View style={s.infoRow}>
            <Text style={s.infoKey}>Купонов впереди</Text>
            <Text style={s.infoVal}>{bondSchedule ? bondSchedule.coupons.length : '—'}</Text>
          </View>
          {bondSchedule?.nextCoupon && (
            <View style={s.infoRow}>
              <Text style={s.infoKey}>Ближайший купон</Text>
              <Text style={s.infoVal}>
                {hidden ? '•••••' : money(nextCouponTotal, 2, cur)} ·{' '}
                {nextCouponDays !== null && nextCouponDays >= 0
                  ? `через ${nextCouponDays} дн`
                  : 'скоро'}
              </Text>
            </View>
          )}
          {yieldPct > 0 && (
            <View style={s.infoRow}>
              <Text style={s.infoKey}>Купонная доходность</Text>
              <Text style={s.infoVal}>{fmt(yieldPct, 2)}% годовых</Text>
            </View>
          )}
        </View>
      )}

      <Text style={s.sectionTitle}>Позиция</Text>
      <View style={s.card}>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Количество</Text>
          <Text style={s.infoVal}>{fmt(position.quantity, digits)} шт</Text>
        </View>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Средняя цена покупки</Text>
          <Text style={s.infoVal}>{hidden || fx ? '•••••' : money(avg, 2, baseCur)}</Text>
        </View>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Вложено</Text>
          <Text style={s.infoVal}>{hidden || fx ? '•••••' : money(position.invested, 0, baseCur)}</Text>
        </View>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Стоимость сейчас</Text>
          <Text style={s.infoVal}>{hidden || fx ? '•••••' : money(position.totalValue, 0, baseCur)}</Text>
        </View>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Прибыль (₽ и %)</Text>
          <Text style={[s.infoVal, { color: up ? C.green : C.red }]}>
            {up ? '+' : ''}
            {hidden || fx ? `••••• · ${signedPct(position.yieldPercent)}` : `${money(position.yieldProfit, 0, baseCur)} · ${signedPct(position.yieldPercent)}`}
          </Text>
        </View>
      </View>
    </ScrollView>
  );
};

// ============================================================================

// ==============================================================================

// ==============================================================================
