
// Блок «Криптовалюты»: базовые Bitcoin и Ethereum плюс любые монеты из поиска
// CoinGecko (например, Hamster Kombat), интерактивный график с ценой под пальцем.
// Справочный текст — внизу блока.
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AppState,
  GestureResponderEvent,
  PanResponder,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { MotionPressable } from './Motion';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';

import {
  type Cached,
  type ChartRange,
  type CoinChartPoint,
  type CoinId,
  type CoinMeta,
  type CoinQuote,
  fetchCoinChart,
  fetchCoinQuotes,
  fetchCoinSearch,
} from '../api/crypto';
import { C } from '../theme';
import { s } from '../styles';
import { money, moneyShort, signedPct } from '../utils/format';
import { Pill } from './ui';
import { CryptoDetailScreen } from './CryptoDetail';
import { LiquidGlass } from './glass/LiquidGlass';

/**
 * Цена монеты без округления до нуля. Обычные деньги режут копейки,
 * но у монетки за 0,4 ₽ это дало бы «0 ₽» — поэтому подбираем знаки после запятой.
 */
const priceText = (n: number, currency: string): string => {
  const abs = Math.abs(n);
  if (!Number.isFinite(abs) || abs === 0) return money(0, 2, currency);
  if (abs >= 1) return money(n, 2, currency);
  // 0,1–1 ₽ — 4 знака; 0,01–0,1 — 6; мельче — 8
  const digits = abs >= 0.1 ? 4 : abs >= 0.01 ? 6 : 8;
  return money(n, digits, currency);
};

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_CUSTOM = 8; // больше карточек котировок не влезает по смыслу
const BASE_COINS: CoinMeta[] = [
  { id: 'bitcoin', name: 'Bitcoin', symbol: 'BTC' },
  { id: 'ethereum', name: 'Ethereum', symbol: 'ETH' },
];
const RANGES: Array<{ v: ChartRange; label: string; days: number }> = [
  { v: 7, label: '7 д', days: 7 },
  { v: 30, label: '30 д', days: 30 },
  { v: 90, label: '90 д', days: 90 },
  { v: 180, label: '6 мес', days: 180 },
  { v: 365, label: '1 год', days: 365 },
];

export type CryptoCurrency = 'rub' | 'usd';
const CURRENCY_CODE: Record<CryptoCurrency, string> = { rub: 'RUB', usd: 'USD' };
const CURRENCY_WORD: Record<CryptoCurrency, string> = { rub: 'в ₽', usd: 'в $' };

// Подпись монеты: «Bitcoin · BTC» или, если меты нет, сам id
const coinTitle = (id: CoinId, metas: CoinMeta[]): string => {
  const m = metas.find((x) => x.id === id);
  return m ? `${m.name} · ${m.symbol.toUpperCase()}` : id;
};

// Change over the last ms milliseconds based on chart points
const changeSince = (pts: CoinChartPoint[], ms: number): number | null => {
  if (pts.length < 2) return null;
  const last = pts[pts.length - 1];
  const base = ms > 0 ? pts.find((p) => p.t >= last.t - ms) : pts[0];
  if (!base) return null;
  return base.price > 0 ? (last.price / base.price - 1) * 100 : null;
};

const pad2 = (x: number) => String(x).padStart(2, '0');
// Short date; a year alone is enough when the range spans several years
const shortDate = (t: number, yearsSpan: number): string => {
  const d = new Date(t);
  return yearsSpan >= 2 ? String(d.getFullYear()) : `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${String(d.getFullYear()).slice(2)}`;
};
const fullDate = (t: number): string => {
  const d = new Date(t);
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`;
};

// ---------- Chart with labels and a crosshair line under the finger ----------
// Один палец — цена на дату, два пальца — диапазон. И то и другое уходит в
// заголовок блока (сверху), а не под график с кнопками периодов.
// Стабильный пустой массив: иначе ?? [] создаёт новый объект каждый рендер
// и PanResponder пересоздаётся на каждом кадре.
const EMPTY_POINTS: CoinChartPoint[] = [];

export type CryptoHover = {
  point: CoinChartPoint | null;
  range: [CoinChartPoint, CoinChartPoint] | null;
};

const CryptoChart: React.FC<{
  points: CoinChartPoint[];
  width: number;
  height: number;
  currency: CryptoCurrency;
  onHover: (h: CryptoHover) => void;
  // Смена ключа сбрасывает выбранный диапазон (кнопка «сбросить» в заголовке)
  resetKey?: number;
}> = ({ points, width, height, currency, onHover, resetKey = 0 }) => {
  const [active, setActive] = useState<number | null>(null);
  const [range, setRange] = useState<[number, number] | null>(null);
  const code = CURRENCY_CODE[currency];
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gid = `crypto-${uid}`;
  // «Липкий» курсор: точка меняется, только когда палец ушёл достаточно далеко
  // от её центра. Дрожание пальца на ±2 px при удержании больше не мигает датой.
  const stickXRef = useRef<number | null>(null);
  const STICK_PX = 10;
  const JITTER_PX = 3;

  // Новые данные графика: индексы курсора и диапазона могут указывать мимо — сбрасываем
  React.useEffect(() => {
    setActive(null);
    setRange(null);
    stickXRef.current = null;
  }, [points]);

  // Кнопка «сбросить» в заголовке блока
  React.useEffect(() => {
    setRange(null);
  }, [resetKey]);

  // Точка и диапазон уходят в заголовок блока; эффект обязан сидеть до раннего return
  React.useEffect(() => {
    const point = active !== null && active < points.length ? points[active] : null;
    const rg =
      range && range[0] < points.length && range[1] < points.length
        ? ([points[range[0]], points[range[1]]] as [CoinChartPoint, CoinChartPoint])
        : null;
    onHover({ point, range: rg });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, range, points]);

  const hasGeom = width > 0 && height > 0 && points.length >= 2;
  const pad = { l: 6, r: 6, t: 18, b: 16 };
  const w = Math.max(width - pad.l - pad.r, 1);
  const h = Math.max(height - pad.t - pad.b, 1);

  const min = Math.min(...points.map((p) => p.price));
  const max = Math.max(...points.map((p) => p.price));
  const priceRange = max - min || 1;
  const t0 = points[0].t;
  const t1 = points[points.length - 1].t;
  const span = t1 - t0 || 1;
  const yearsSpan = span / (365 * DAY_MS);

  const xOf = (t: number) => pad.l + ((t - t0) / span) * w;
  const yOf = (v: number) => pad.t + h - ((v - min) / priceRange) * h;

  // Индекс точки, ближайшей к горизонтальной координате касания
  const indexAt = (x: number) => {
    const t = t0 + Math.min(Math.max((x - pad.l) / w, 0), 1) * span;
    let best = 0;
    for (let i = 1; i < points.length; i++)
      if (Math.abs(points[i].t - t) < Math.abs(points[best].t - t)) best = i;
    return best;
  };

  // Касание: панель отдаёт скролл экрана при движении вниз и включается
  // только когда палец пошёл вбок или работают два пальца
  const pan = useMemo(() => {
    const handle = (e: GestureResponderEvent) => {
      const ts = e.nativeEvent.touches;
      if (ts.length >= 2 && points.length > 1) {
        const a = indexAt(ts[0].locationX);
        const b = indexAt(ts[1].locationX);
        setRange([Math.min(a, b), Math.max(a, b)]);
        setActive(null);
        stickXRef.current = null;
      } else if (ts.length === 1 && points.length > 1 && width > 0) {
        const x = ts[0].locationX;
        const lastX = stickXRef.current;
        // Микродвижения пальца игнорируем совсем
        if (lastX !== null && Math.abs(x - lastX) < JITTER_PX) return;
        // Новая точка — только если палец вышел из «липкой» зоны текущей
        setActive((prev) => {
          if (prev !== null && prev < points.length) {
            const cx = xOf(points[prev].t);
            if (Math.abs(x - cx) < Math.max(STICK_PX, (w / points.length) * 0.5)) return prev;
          }
          stickXRef.current = x;
          return indexAt(x);
        });
        setRange(null);
      }
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (e, g) =>
        g.numberActiveTouches >= 2 ||
        (Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy)),
      onPanResponderGrant: (e) => {
        stickXRef.current = null;
        handle(e);
      },
      onPanResponderMove: handle,
      onPanResponderRelease: () => {
        stickXRef.current = null;
      },
      // Палец удерживается на графике: прокрутка экрана не отбирает касание,
      // поэтому вертикальное движение не мигает датой
      onPanResponderTerminationRequest: () => false,
      onPanResponderTerminate: () => {
        setActive(null);
        stickXRef.current = null;
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, width, height]);

  if (!hasGeom) return null;

  const up = points[points.length - 1].price >= points[0].price;
  const color = up ? C.green : C.red;

  const line = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(p.t).toFixed(1)} ${yOf(p.price).toFixed(1)}`)
    .join(' ');
  const bottom = (pad.t + h).toFixed(1);
  const area = `${line} L${(pad.l + w).toFixed(1)} ${bottom} L${pad.l} ${bottom} Z`;

  const maxIdx = points.reduce((b, p, i, a) => (p.price > a[b].price ? i : b), 0);
  const minIdx = points.reduce((b, p, i, a) => (p.price < a[b].price ? i : b), 0);
  const lastIdx = points.length - 1;

  // A price label never leaves the chart bounds
  const place = (v: number, x: number) => {
    const half = (moneyShort(v, code).length * 3.3);
    if (x - half < pad.l) return { x: pad.l, anchor: 'start' as const };
    if (x + half > width - pad.r) return { x: width - pad.r, anchor: 'end' as const };
    return { x, anchor: 'middle' as const };
  };
  const label = (v: number) => moneyShort(v, code);

  const cur = points[lastIdx];
  const act = active !== null && active < points.length ? points[active] : null;
  const curPos = place(cur.price, xOf(cur.t));
  const maxPos = place(max, xOf(points[maxIdx].t));
  const minPos = place(min, xOf(points[minIdx].t));
  const rangeFrom = range && range[0] < points.length ? points[range[0]] : null;
  const rangeTo = range && range[1] < points.length ? points[range[1]] : null;

  return (
    <View {...pan.panHandlers} style={{ width, height }} accessibilityLabel="График цены. Проведите пальцем, чтобы увидеть цену на дату; два пальца — диапазон">
      <Svg width={width} height={height} pointerEvents="none">
        <Defs>
          <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={color} stopOpacity={0.3} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Path d={area} fill={`url(#${gid})`} />
        <Path d={line} stroke={color} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />

        {/* Выбранный диапазон: подсветка и границы */}
        {rangeFrom && rangeTo && (
          <>
            <Rect
              x={xOf(rangeFrom.t)}
              y={pad.t}
              width={Math.max(xOf(rangeTo.t) - xOf(rangeFrom.t), 0)}
              height={h}
              fill={C.accent}
              fillOpacity={0.12}
            />
            <Path d={`M${xOf(rangeFrom.t).toFixed(1)} ${pad.t} L${xOf(rangeFrom.t).toFixed(1)} ${bottom}`} stroke={C.accent} strokeWidth={1.5} />
            <Path d={`M${xOf(rangeTo.t).toFixed(1)} ${pad.t} L${xOf(rangeTo.t).toFixed(1)} ${bottom}`} stroke={C.accent} strokeWidth={1.5} />
          </>
        )}

        {act && !range && active !== lastIdx && (
          <>
            <Path d={`M${xOf(act.t).toFixed(1)} ${pad.t} L${xOf(act.t).toFixed(1)} ${bottom}`} stroke={C.dim} strokeWidth={1} strokeDasharray="3 3" />
            <Circle cx={xOf(act.t)} cy={yOf(act.price)} r={4.5} fill={C.text} />
          </>
        )}

        {/* Period extremes: hidden while the finger is down, the header shows the exact value */}
        {max > min && !act && !range && maxIdx !== lastIdx && (
          <>
            <Circle cx={xOf(points[maxIdx].t)} cy={yOf(max)} r={3} fill={color} />
            <SvgText x={maxPos.x} y={Math.max(yOf(max) - 5, 10)} fill={C.dim} fontSize={10} textAnchor={maxPos.anchor}>
              {`макс ${label(max)}`}
            </SvgText>
          </>
        )}
        {max > min && !act && !range && minIdx !== lastIdx && (
          <>
            <Circle cx={xOf(points[minIdx].t)} cy={yOf(min)} r={3} fill={color} />
            <SvgText x={minPos.x} y={Math.min(yOf(min) + 14, height - 4)} fill={C.dim} fontSize={10} textAnchor={minPos.anchor}>
              {`мин ${label(min)}`}
            </SvgText>
          </>
        )}

        {/* Current price */}
        <Circle cx={xOf(cur.t)} cy={yOf(cur.price)} r={4} fill={color} />
        <SvgText x={curPos.x} y={Math.max(Math.min(yOf(cur.price) - 7, height - 18), 10)} fill={color} fontSize={11} fontWeight="700" textAnchor={curPos.anchor}>
          {label(cur.price)}
        </SvgText>

        {/* Start and end dates of the range */}
        <SvgText x={pad.l} y={height - 2} fill={C.dim} fontSize={10} textAnchor="start">
          {shortDate(t0, yearsSpan)}
        </SvgText>
        <SvgText x={width - pad.r} y={height - 2} fill={C.dim} fontSize={10} textAnchor="end">
          {shortDate(t1, yearsSpan)}
        </SvgText>
      </Svg>
    </View>
  );
};

export const CryptoSection: React.FC<{
  currency: CryptoCurrency;
  initialDays?: ChartRange;
  // Свои монеты из настроек и их изменение (добавление/удаление)
  customCoins?: CoinMeta[];
  onCoinsChange?: (coins: CoinMeta[]) => void;
  // Скрытые базовые монеты (bitcoin, ethereum) и их изменение
  hiddenBase?: CoinId[];
  onHiddenBaseChange?: (ids: CoinId[]) => void;
}> = ({ currency, initialDays, customCoins = [], onCoinsChange, hiddenBase = [], onHiddenBaseChange }) => {
  const { width } = useWindowDimensions();
  const [quotes, setQuotes] = useState<Cached<CoinQuote[]> | null>(null);
  const [quotesError, setQuotesError] = useState(false);
  // Стартуем с пустого выбора: монета появится из первого элемента списка,
  // а если пользователь всё убрал — останется пусто.
  const [coin, setCoin] = useState<CoinId>('');
  const [range, setRange] = useState<ChartRange>(initialDays ?? 365);
  const [chart, setChart] = useState<Cached<CoinChartPoint[]> | null>(null);
  const [chartError, setChartError] = useState(false);
  const [hover, setHover] = useState<CryptoHover>({ point: null, range: null });
  // Смена ключа сбрасывает диапазон в графике (кнопка «сбросить»)
  const [chartResetKey, setChartResetKey] = useState(0);

  // Поиск монеты: строка ввода, результаты, признак открытого поиска
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<CoinMeta[] | null>(null);
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchError, setSearchError] = useState(false);
  // Открытая полноэкранная карточка монеты (клик по карточке котировки)
  const [openId, setOpenId] = useState<string | null>(null);

  // Видимые монеты: базовые минус скрытые + выбранные пользователем
  const visibleBase = BASE_COINS.filter((b) => !hiddenBase.includes(b.id));
  const metas: CoinMeta[] = [...visibleBase, ...customCoins.filter((c) => !visibleBase.some((b) => b.id === c.id))];
  const metasKey = metas.map((m) => m.id).join(',');
  const hasCoin = metas.some((m) => m.id === coin);

  // Quotes: at once and then every 60 seconds (fetchCoinQuotes caches for 60 seconds too)
  useEffect(() => {
    let cancelled = false;
    const ids = metas.map((m) => m.id);
    // Все монеты убраны: с пустым списком в API не стучимся
    if (ids.length === 0) {
      setQuotes({ data: [], stale: false });
      setQuotesError(false);
      return;
    }
    let timer: ReturnType<typeof setTimeout> | null = null;
    const stop = () => {
      if (timer) clearTimeout(timer);
      timer = null;
    };
    const schedule = () => {
      // Multiple callers can settle the same shared in-flight request (for
      // example, a foreground event while the previous poll is still active).
      // Always replace the timer so only one polling loop survives.
      stop();
      if (!cancelled && AppState.currentState === 'active') {
        timer = setTimeout(run, 60_000);
      }
    };
    const run = () => {
      if (cancelled || AppState.currentState !== 'active') return;
      fetchCoinQuotes(ids)
        .then((r) => {
          if (cancelled) return;
          setQuotes(r);
          setQuotesError(false);
        })
        .catch(() => {
          if (!cancelled) setQuotesError(true);
        })
        .finally(schedule);
    };
    if (AppState.currentState === 'active') run();
    const sub = AppState.addEventListener('change', (state) => {
      stop();
      if (state === 'active') run();
    });
    return () => {
      cancelled = true;
      stop();
      sub.remove();
    };
    // metas пересобирается при каждом рендере — зависим только от списка id
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metasKey]);

  // Chart of the selected coin, range and currency
  useEffect(() => {
    let cancelled = false;
    setChart(null);
    setChartError(false);
    setHover({ point: null, range: null });
    // Выбранная монета убрана — графика нет
    if (!metasKey.split(',').filter(Boolean).includes(coin)) return;
    fetchCoinChart(coin, range, currency)
      .then((r) => {
        if (!cancelled) setChart(r);
      })
      .catch(() => {
        if (!cancelled) setChartError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [coin, range, currency, metasKey]);

  // Поиск с задержкой: не стучимся в API на каждой букве
  useEffect(() => {
    const q = query.trim();
    if (!searchOpen || q.length < 2) {
      setFound(null);
      setSearchError(false);
      setSearchBusy(false);
      return;
    }
    let cancelled = false;
    setFound(null);
    setSearchBusy(true);
    setSearchError(false);
    const t = setTimeout(() => {
      fetchCoinSearch(q)
        .then((r) => {
          if (!cancelled) setFound(r);
        })
        .catch(() => {
          if (!cancelled) {
            setFound(null);
            setSearchError(true);
          }
        })
        .finally(() => {
          if (!cancelled) setSearchBusy(false);
        });
    }, 450);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query, searchOpen]);

  const addCoin = (m: CoinMeta) => {
    if (metas.some((x) => x.id === m.id)) {
      setCoin(m.id);
      setSearchOpen(false);
      setQuery('');
      return;
    }
    if (customCoins.length >= MAX_CUSTOM) return;
    onCoinsChange?.([...customCoins, m]);
    setCoin(m.id);
    setSearchOpen(false);
    setQuery('');
    setFound(null);
  };

  // Убрать монету: базовая — в скрытые, своя — совсем
  const removeCoin = (id: CoinId) => {
    const rest = metas.filter((m) => m.id !== id);
    if (BASE_COINS.some((b) => b.id === id)) onHiddenBaseChange?.([...hiddenBase, id]);
    else onCoinsChange?.(customCoins.filter((c) => c.id !== id));
    // Выбранная монета ушла — берём первую из оставшихся
    if (coin === id) setCoin(rest[0]?.id ?? '');
  };

  // Убрать все монеты разом: список пуст, поиск закрыт
  const removeAll = () => {
    onCoinsChange?.([]);
    onHiddenBaseChange?.(BASE_COINS.map((b) => b.id));
    setCoin('');
    setSearchOpen(false);
    setQuery('');
    setFound(null);
  };

  // Выбранная монета ушла из списка (убрали крестиком или кнопкой «Убрать все»)
  // — не держим биткоин в состоянии. Иначе после «Убрать все» и перезапуска
  // приложение снова стартует на биткоине, которого в списке нет.
  useEffect(() => {
    if (metas.length === 0) {
      if (coin !== '') setCoin('');
      return;
    }
    if (!metas.some((m) => m.id === coin)) setCoin(metas[0].id);
    // metas пересобирается каждый рендер — зависим от списка id и текущего выбора
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metasKey, coin]);

  const days = RANGES.find((r) => r.v === range)?.days ?? 365;
  const pts = chart?.data ?? EMPTY_POINTS;
  const change = pts.length > 1 ? changeSince(pts, days * DAY_MS) : null;
  const chartWidth = Math.max(width - 74, 100);

  // The selected currency is the main number, the other one is a subtitle
  const main = (q: CoinQuote) => priceText(currency === 'usd' ? q.usd : q.rub, currency === 'usd' ? 'USD' : 'RUB');
  const secondary = (q: CoinQuote) => (currency === 'usd' ? money(q.rub, 0, 'RUB') : money(q.usd, 2, 'USD'));

  const changeColor = change === null ? C.dim : change >= 0 ? C.green : C.red;
  const rangeLabel = days >= 365 ? '1 год' : `${days} дней`;

  return (
    <>
      <Text style={s.sectionTitle}>Криптовалюты</Text>

      {!quotes && !quotesError && <Text style={s.hint}>Загружаем котировки…</Text>}
      {!quotes && quotesError && <Text style={s.hint}>Не удалось загрузить котировки CoinGecko</Text>}

      {quotes && (
        <>
          {quotes.stale && <Text style={s.hint}>Данные устарели: последнее обновление не удалось</Text>}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {/* Убранная монета не показывается, даже если котировка ещё в кэше */}
            {quotes.data.filter((q) => metas.some((m) => m.id === q.id)).map((q) => {
              const on = q.id === coin;
              const canRemove = BASE_COINS.some((b) => b.id === q.id)
                ? !!onHiddenBaseChange
                : !!onCoinsChange;
              return (
                <MotionPressable
                  key={q.id}
                  onPress={() => setOpenId(q.id)}
                  style={{ width: '48%', flexGrow: 0, flexShrink: 0 }}
                  accessibilityRole="button"
                >
                  <LiquidGlass intensity={0.28} borderRadius={20} blurAmount={24} style={[s.card, s.statCard, { marginBottom: 0 }, on && { borderColor: C.accent }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text style={[s.statLabel, { flex: 1, marginBottom: 0 }]} numberOfLines={1}>
                      {coinTitle(q.id, metas)}
                    </Text>
                    {canRemove && (
                      <MotionPressable onPress={(event) => { event.stopPropagation(); removeCoin(q.id); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Убрать ${q.id}`}>
                        <Text style={{ color: C.dim, fontSize: 15, paddingHorizontal: 2 }}>✕</Text>
                      </MotionPressable>
                    )}
                  </View>
                  <Text style={[s.statValue, { marginTop: 6 }]} numberOfLines={1} adjustsFontSizeToFit>
                    {main(q)}
                  </Text>
                  <Text style={[s.statHint, { marginTop: 4 }]}>{secondary(q)}</Text>
                  <View style={{ marginTop: 8, alignSelf: 'flex-start' }}>
                    <Pill value={q.change24h} />
                  </View>
                  </LiquidGlass>
                </MotionPressable>
              );
            })}
          </View>
        </>
      )}

      {/* Добавление любой монеты через поиск CoinGecko; «Убрать все» рядом */}
      {!searchOpen ? (
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 8, alignItems: 'center' }}>
          <MotionPressable onPress={() => setSearchOpen(true)} style={s.chipBtn} accessibilityRole="button">
            <Text style={s.chipText}>＋ Добавить монету</Text>
          </MotionPressable>
          {metas.length > 0 && (onCoinsChange || onHiddenBaseChange) && (
            <MotionPressable onPress={removeAll} style={s.chipBtn} accessibilityRole="button" accessibilityLabel="Убрать все монеты">
              <Text style={[s.chipText, { color: C.red }]}>Убрать все</Text>
            </MotionPressable>
          )}
          {hiddenBase.length > 0 && (
            <MotionPressable
              onPress={() => onHiddenBaseChange?.([])}
              style={s.chipBtn}
              accessibilityRole="button"
              accessibilityLabel="Вернуть Bitcoin и Ethereum"
            >
              <Text style={s.chipText}>Вернуть базовые</Text>
            </MotionPressable>
          )}
        </View>
      ) : (
        <LiquidGlass intensity={0.26} borderRadius={20} blurAmount={24} style={[s.card, { marginTop: 8 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TextInput
              style={[s.input, { flex: 1, marginBottom: 0 }]}
              value={query}
              onChangeText={setQuery}
              placeholder="Название или тикер, например hamster"
              placeholderTextColor={C.dim}
              autoFocus
              accessibilityLabel="Поиск монеты"
            />
            <MotionPressable onPress={() => { setSearchOpen(false); setQuery(''); }} hitSlop={8} accessibilityRole="button">
              <Text style={{ color: C.dim, fontSize: 15 }}>✕</Text>
            </MotionPressable>
          </View>
          {searchBusy && <Text style={s.emptyHint}>Ищем…</Text>}
          {!searchBusy && searchError && <Text style={s.emptyHint}>Поиск не удался: нет сети</Text>}
          {!searchBusy && !searchError && found !== null && found.length === 0 && query.trim().length >= 2 && (
            <Text style={s.emptyHint}>Ничего не найдено</Text>
          )}
          {!searchBusy && found && found.length > 0 && (
            <View style={{ marginTop: 6 }}>
              {found.map((m) => (
                <MotionPressable
                  key={m.id}
                  onPress={() => addCoin(m)}
                  style={[s.infoRow, { paddingVertical: 9 }]}
                  accessibilityRole="button"
                  accessibilityLabel={`Добавить ${m.name}`}
                >
                  <Text style={s.infoKey} numberOfLines={1}>
                    {m.name} · {m.symbol.toUpperCase()}
                  </Text>
                  <Text style={[s.infoVal, { color: C.accent }]}>добавить</Text>
                </MotionPressable>
              ))}
            </View>
          )}
          {customCoins.length >= MAX_CUSTOM && <Text style={s.emptyHint}>Максимум {MAX_CUSTOM} своих монет</Text>}
        </LiquidGlass>
      )}

      <LiquidGlass intensity={0.34} borderRadius={22} blurAmount={28} style={[s.chartCard, { marginTop: 10 }]}>
        {/* Заголовок: выбранная монета и период; выбранная дата — над графиком */}
        <Text style={s.axisText}>
          {metas.length === 0 ? 'Монет нет' : coinTitle(coin, metas)} · {rangeLabel} · {CURRENCY_WORD[currency]}{chart?.stale ? ' · данные устарели' : ''}
        </Text>

        {/* Выбранный диапазон двух пальцев — сверху, с кнопкой «сбросить» */}
        {hover.range ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
            <Text style={{ color: hover.range[1].price >= hover.range[0].price ? C.green : C.red, fontSize: 16, fontWeight: '600', flex: 1 }} numberOfLines={1}>
              {hover.range[0].price > 0
                ? signedPct((hover.range[1].price / hover.range[0].price - 1) * 100)
                : '—'}
              <Text style={{ color: C.dim, fontSize: 12, fontWeight: '600' }}>
                {'  '}{fullDate(hover.range[0].t)} — {fullDate(hover.range[1].t)}
              </Text>
            </Text>
            <MotionPressable onPress={() => setChartResetKey((k) => k + 1)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Сбросить диапазон">
              <Text style={{ color: C.accent, fontSize: 13, fontWeight: '500' }}>сбросить</Text>
            </MotionPressable>
          </View>
        ) : hover.point ? (
          <Text style={{ color: C.text, fontSize: 16, fontWeight: '600', marginTop: 4 }}>
            {priceText(hover.point.price, CURRENCY_CODE[currency])}            <Text style={{ color: C.dim, fontSize: 12, fontWeight: '600' }}>  {fullDate(hover.point.t)}</Text>
          </Text>
        ) : (
          <Text style={{ color: changeColor, fontSize: 14, fontWeight: '600', marginTop: 4 }}>
            {change === null ? 'нет данных за период' : `за ${rangeLabel}: ${signedPct(change)}`}
          </Text>
        )}

        <View style={{ marginTop: 8 }}>
          {metas.length === 0 ? (
            <Text style={s.emptyHint}>Монет нет. Нажмите «Добавить монету» — например, хомстера</Text>
          ) : !hasCoin ? (
            <Text style={s.emptyHint}>Монета не выбрана</Text>
          ) : chartError && !chart ? (
            <Text style={s.emptyHint}>График не загрузился</Text>
          ) : !chart ? (
            <Text style={s.emptyHint}>Загружаем график…</Text>
          ) : pts.length > 1 ? (
            <CryptoChart points={pts} width={chartWidth} height={170} currency={currency} onHover={setHover} resetKey={chartResetKey} />
          ) : (
            <Text style={s.emptyHint}>Нет данных за период</Text>
          )}
        </View>
        <Text style={[s.axisText, { marginTop: 4 }]}>Палец по графику — цена на дату; два пальца — диапазон</Text>

        <View style={s.periodRowEq}>
          {RANGES.map((r) => (
            <MotionPressable
              key={String(r.v)}
              onPress={() => setRange(r.v)}
              style={[s.periodEq, range === r.v && s.periodBtnActive]}
              accessibilityRole="button"
            >
              <Text style={[s.periodText, range === r.v && s.periodTextActive]} numberOfLines={1} adjustsFontSizeToFit>{r.label}</Text>
            </MotionPressable>
          ))}
        </View>

        {/* Reference text always at the bottom of the block */}
        <Text style={[s.footer, { marginTop: 12, marginBottom: 0 }]}>
          Курсы справочные, источник — CoinGecko, обновление раз в минуту. Криптовалюты — высокорисковый актив,
          возможна полная потеря вложенных средств. Это не индивидуальная инвестиционная рекомендация.
        </Text>
      </LiquidGlass>

      {openId !== null && (
        <CryptoDetailScreen
          coinId={openId}
          metas={metas}
          currency={currency}
          initialDays={range}
          onClose={() => setOpenId(null)}
        />
      )}
    </>
  );
};

// ============================================================================

// ==============================================================================
