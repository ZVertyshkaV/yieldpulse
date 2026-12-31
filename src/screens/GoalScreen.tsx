
// "Goal" screen: how much passive income (net, RUB per year) the portfolio brings and when
// it reaches the wanted amount. Large controls, clear blocks and honest captions.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { MotionPressable, useReducedMotion } from '../components/Motion';
import Svg, { Circle, Defs, LinearGradient, Line, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LiquidGlass } from '../components/glass/LiquidGlass';

import type { IncomeSummary } from '../api/client';
import { buildGoalPlan, type GoalPlan, type PlannedIncome } from '../api/goal';
import type { Portfolio, Prefs } from '../types';
import { C } from '../theme';
import { s } from '../styles';
import { fmt, money, moneyShort, plural } from '../utils/format';
import { DISCLAIMER_SHORT } from '../legal';

const pad2 = (n: number): string => String(n).padStart(2, '0');

// ISO YYYY-MM-DD -> ДД.ММ.ГГГГ. Дата хранится без времени, поэтому парсим в полдень,
// чтобы часовой пояс не сдвинул день на ±1.
export const isoToDmy = (iso: string): string => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const d = new Date(`${iso}T12:00:00`);
  if (!Number.isFinite(d.getTime())) return '';
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`;
};

// ДД.ММ.ГГГГ -> ISO. Возвращает null для несуществующей даты (31.02 и т.п.).
export const dmyToIso = (text: string): string | null => {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(text.trim());
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return `${year}-${pad2(month)}-${pad2(day)}`;
};

// Маска ввода: оставляем только цифры и сами ставим точки.
export const maskDmy = (raw: string): string => {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  const parts = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean);
  return parts.join('.');
};

const dateFromToday = (yearsAhead: number): string => {
  const d = new Date();
  d.setFullYear(d.getFullYear() + yearsAhead);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};

type Props = {
  data: Portfolio;
  income: IncomeSummary | null;
  incomeLoading?: boolean;
  planned: PlannedIncome | null; // null — выплаты ещё грузятся
  prefs: Prefs;
  onPrefs: (patch: Partial<Prefs>) => void;
  demo: boolean;
};

const INFLATION_OPTIONS: Array<{ v: number | null; label: string }> = [
  { v: null, label: 'Выкл' },
  { v: 4, label: '4%' },
  { v: 6, label: '6%' },
  { v: 8, label: '8%' },
];

const years = (n: number) => `${n} ${plural(n, ['год', 'года', 'лет'])}`;
// Years ahead offered as preset chips
const YEAR_STEPS = [1, 2, 3, 5, 7, 10, 15, 20];

// ---------- Progress ring ----------
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const ProgressRing: React.FC<{ progress: number; size: number }> = ({ progress, size }) => {
  const stroke = 12;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const percent = Math.floor(clamped * 100);
  const reduceMotion = useReducedMotion();
  const animatedProgress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion) {
      animatedProgress.setValue(clamped);
      return;
    }
    const animation = Animated.timing(animatedProgress, {
      toValue: clamped,
      duration: 650,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [animatedProgress, clamped, reduceMotion]);

  const strokeOffset = animatedProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [circ, 0],
  });

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.line} strokeWidth={stroke} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={clamped >= 1 ? C.green : C.accent}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circ} ${circ}`}
          strokeDashoffset={strokeOffset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={{ position: 'absolute', alignItems: 'center' }}>
        <Text style={{ color: C.text, fontSize: 26, fontWeight: '600' }}>{percent}%</Text>
        <Text style={{ color: C.dim, fontSize: 12 }}>от цели</Text>
      </View>
    </View>
  );
};

// ---------- Forecast chart ----------
// Красивые деления оси Y: 2,5k, 5k, 7,5k, 10k, 12,5k … от меньшего к большему
export const niceTicks = (max: number, count = 5): number[] => {
  if (!(max > 0)) return [1000];
  const raw = max / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((x) => x >= raw) ?? 10 * mag;
  const top = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let v = step; v <= top + step * 1e-9; v += step) out.push(Number(v.toFixed(6)));
  return out;
};

// Подпись деления: 10k, 12.25k, 500 (точку оставляем, только если она есть)
export const fmtAxis = (v: number): string => {
  // Разряды через неразрывный пробел: «1 200 000» читается, «1200000» — нет.
  const grp = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
  if (v >= 1_000_000) {
    const m = v / 1_000_000;
    const t = m >= 10 ? m.toFixed(0) : m.toFixed(1).replace(/\.0$/, '');
    return `${t}\u00A0млн`;
  }
  if (v >= 1000) {
    const k = v / 1000;
    const t = k >= 100 ? k.toFixed(0) : k.toFixed(1).replace(/\.0$/, '');
    return `${t}\u00A0тыс`;
  }
  return grp(v);
};

const ForecastChart: React.FC<{ plan: GoalPlan; target: number; width: number; height: number; cur: string; hidden?: boolean }> = ({
  plan,
  target,
  width,
  height,
  cur,
  hidden = false,
}) => {
  const pts = plan.points;
  // Выбранный год: тап по графику показывает сумму за этот год
  const [sel, setSel] = useState<number | null>(null);
  if (width <= 0 || height <= 0 || pts.length < 2) return null;

  // Left padding leaves room for the money labels on the Y axis
  const pad = { l: 74, r: 12, t: 14, b: 26 };
  const w = Math.max(width - pad.l - pad.r, 1);
  const h = Math.max(height - pad.t - pad.b, 1);
  const hasTarget = target > 0;
  const yTicks = niceTicks(Math.max(hasTarget ? target * 1.15 : 0, ...pts.map((p) => p.income), 1));
  const maxY = yTicks[yTicks.length - 1];

  const xOf = (i: number) => pad.l + (i / (pts.length - 1)) * w;
  const yOf = (v: number) => pad.t + h - (v / maxY) * h;
  const path = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)} ${yOf(p.income).toFixed(1)}`)
    .join(' ');

  const step = Math.max(1, Math.round((pts.length - 1) / 4));
  const labelIdx: number[] = [];
  for (let i = 0; i < pts.length - 1; i += step) labelIdx.push(i);
  // Последний год подписываем, если он не налезает на предыдущую подпись
  if (labelIdx.length === 0 || pts.length - 1 - labelIdx[labelIdx.length - 1] >= step * 0.6) {
    labelIdx.push(pts.length - 1);
  }

  // Money labels of the Y axis: top, middle, bottom and the target line
  const yLabels = yTicks.map((v) => ({ v, y: yOf(v) + 4 }));

  // Градиент под линией
  const gid = 'forecastFill';

  // Ближайший год к точке касания
  const pick = (x: number) => {
    const i = Math.round(((x - pad.l) / w) * (pts.length - 1));
    setSel(Math.max(0, Math.min(pts.length - 1, i)));
  };

  const selPoint = sel !== null ? pts[sel] : null;

  return (
    <View>
      <Svg width={width} height={height} onPress={(e) => pick(e.nativeEvent.locationX)}>
      <Defs>
        <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={C.accent} stopOpacity={0.25} />
          <Stop offset="1" stopColor={C.accent} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      {!hidden && yLabels.map((l) => (
        <SvgText key={l.y} x={pad.l - 8} y={l.y} fill={C.dim} fontSize={11} textAnchor="end">
          {fmtAxis(l.v)}
        </SvgText>
      ))}
      {yTicks.map((v) => (
        <Line key={v} x1={pad.l} x2={width - pad.r} y1={yOf(v)} y2={yOf(v)} stroke={C.line} strokeWidth={1} />
      ))}
      {hasTarget && (
        <>
          <Line
            x1={pad.l}
            x2={width - pad.r}
            y1={yOf(target)}
            y2={yOf(target)}
            stroke={C.green}
            strokeDasharray="4 4"
            strokeWidth={1.5}
          />
          <SvgText x={width - pad.r} y={yOf(target) - 6} fill={C.green} fontSize={11} textAnchor="end">
            цель
          </SvgText>
        </>
      )}
      <Path d={`${path} L${width - pad.r} ${pad.t + h} L${pad.l} ${pad.t + h} Z`} fill={`url(#${gid})`} />
      <Path d={path} stroke={C.accent} strokeWidth={2.5} fill="none" strokeLinejoin="round" />
      {/* Подпись у последней точки: сколько пассивного дохода будет в целевом году */}
      {!hidden && (() => {
        const last = pts[pts.length - 1];
        const lx = xOf(pts.length - 1);
        const ly = yOf(last.income);
        // Год рядом с суммой, чтобы было понятно, к какому году относится доход
        const label = `${fmtAxis(last.income)}/год · ${last.year}`;
        const textW = label.length * 6.2;
        // Если выбран какой-то год, подпись конца не показываем — она бы налезала на плашку
        if (sel !== null) {
          return <Circle cx={lx} cy={ly} r={3.5} fill={C.accent} />;
        }
        return (
          <>
            <SvgText
              x={Math.min(lx, width - pad.r - textW)}
              y={Math.max(ly - 9, pad.t + 9)}
              fill={C.accent}
              fontSize={11}
              fontWeight="600"
              textAnchor="end"
            >
              {label}
            </SvgText>
            <Circle cx={lx} cy={ly} r={3.5} fill={C.accent} />
          </>
        );
      })()}
      {plan.reachIndex !== null && (
        <Circle cx={xOf(plan.reachIndex)} cy={yOf(pts[plan.reachIndex].income)} r={4.5} fill={C.green} />
      )}
      {labelIdx.map((i) => (
        <SvgText
          key={i}
          x={xOf(i)}
          y={height - 6}
          fill={sel === i ? C.accent : C.dim}
          fontSize={11}
          fontWeight={sel === i ? '600' : '400'}
          textAnchor={i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle'}
        >
          {String(pts[i].year)}
        </SvgText>
      ))}

      {/* Выбранный год: вертикальная линия, точка и плашка с суммой */}
      {sel !== null && selPoint && (() => {
        const px = xOf(sel);
        const py = yOf(selPoint.income);
        const lines = [
          `${selPoint.year} год`,
          hidden ? '•••••/год' : `${money(selPoint.income, 0, cur)}/год`,
          hidden ? '•••••/мес' : `${money(selPoint.income / 12, 0, cur)}/мес`,
        ];
        const boxW = Math.max(...lines.map((t) => t.length)) * 6.4 + 18;
        const boxH = 58;
        const bx = Math.min(Math.max(px - boxW / 2, pad.l), width - pad.r - boxW);
        const by = py - boxH - 12 < pad.t ? py + 12 : py - boxH - 12;
        return (
          <>
            <Line x1={px} x2={px} y1={pad.t} y2={pad.t + h} stroke={C.accent} strokeWidth={1} strokeDasharray="3 3" />
            <Circle cx={px} cy={py} r={5} fill={C.accent} stroke={C.bg} strokeWidth={2} />
            <Rect x={bx} y={by} width={boxW} height={boxH} rx={9} fill={C.card2} stroke={C.line} strokeWidth={1} />
            {lines.map((t, k) => (
              <SvgText
                key={t}
                x={bx + 9}
                y={by + 18 + k * 16}
                fill={k === 0 ? C.dim : C.text}
                fontSize={k === 0 ? 10 : 12}
                fontWeight={k === 0 ? '400' : '600'}
              >
                {t}
              </SvgText>
            ))}
          </>
        );
      })()}
    </Svg>
      <Text style={s.axisText}>
        {sel === null
          ? 'Нажми на график — покажу доход в этом году.'
          : `Нажми в другом месте, чтобы посмотреть другой год.`}
      </Text>
    </View>
  );
};

const Row: React.FC<{ k: string; v: string; color?: string }> = ({ k, v, color }) => (
  <View style={s.infoRow}>
    <Text style={s.infoKey}>{k}</Text>
    <Text style={[s.infoVal, color ? { color } : null]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
      {v}
    </Text>
  </View>
);

export const GoalScreen: React.FC<Props> = ({ data, income, incomeLoading = false, planned, prefs, onPrefs, demo }) => {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const currentYear = new Date().getFullYear();

  const [targetDraft, setTargetDraft] = useState(String(prefs.goalIncome));
  const [addDraft, setAddDraft] = useState(prefs.goalMonthlyAdd ? String(prefs.goalMonthlyAdd) : '');
  // Своя доходность портфеля, % нетто. Пусто — считаем по фактическим выплатам
  const [yieldDraft, setYieldDraft] = useState(prefs.goalYield !== null ? String(prefs.goalYield) : '');

  const [yearDraft, setYearDraft] = useState('');
  const [customYear, setCustomYear] = useState(false);

  const [dateDraft, setDateDraft] = useState(prefs.goalDate ? isoToDmy(prefs.goalDate) : '');
  const [dateError, setDateError] = useState<string | null>(null);

  useEffect(() => setTargetDraft(String(prefs.goalIncome)), [prefs.goalIncome]);
  useEffect(() => setAddDraft(prefs.goalMonthlyAdd ? String(prefs.goalMonthlyAdd) : ''), [prefs.goalMonthlyAdd]);
  useEffect(() => setYieldDraft(prefs.goalYield !== null ? String(prefs.goalYield) : ''), [prefs.goalYield]);
  useEffect(() => {
    setDateDraft(prefs.goalDate ? isoToDmy(prefs.goalDate) : '');
    setDateError(null);
  }, [prefs.goalDate]);

  // Preset years in advance from today; the saved year is always among the chips
  const yearOptions = useMemo(() => {
    const base = YEAR_STEPS.map((n) => currentYear + n);
    if (!base.includes(prefs.goalYear)) base.push(prefs.goalYear);
    return base.sort((a, b) => a - b);
  }, [currentYear, prefs.goalYear]);
  const isPresetYear = YEAR_STEPS.includes(prefs.goalYear - currentYear);

  // "Custom" keeps its own input: a typed year equal to a preset must not hide the field
  useEffect(() => {
    if (isPresetYear) setCustomYear(false);
  }, [isPresetYear]);

  const commitYear = () => {
    const y = Number(yearDraft.replace(/\D/g, ''));
    // Выбор года — это режим «только год»: пользовательская дата больше не актуальна.
    if (y >= currentYear && y <= currentYear + 50) onPrefs({ goalYear: y, goalDate: null });
    setYearDraft('');
  };

  // Своя дата: сохраняем ISO-строку и синхронизируем год, чтобы прогноз
  // и «пополнение к …» считались по той же точке на шкале.
  const commitDate = () => {
    const iso = dmyToIso(dateDraft);
    if (!iso) {
      setDateError('Введите дату в формате ДД.ММ.ГГГГ');
      return;
    }
    const year = Number(iso.slice(0, 4));
    if (year < currentYear || year > currentYear + 50) {
      setDateError(`Год должен быть от ${currentYear} до ${currentYear + 50}`);
      return;
    }
    setDateError(null);
    onPrefs({ goalDate: iso, goalYear: year });
  };

  const applyPresetDate = (yearsAhead: number) => {
    const iso = dateFromToday(yearsAhead);
    setDateError(null);
    onPrefs({ goalDate: iso, goalYear: Number(iso.slice(0, 4)) });
  };

  const clearDate = () => {
    setDateError(null);
    onPrefs({ goalDate: null });
  };

  const goalDateText = prefs.goalDate ? isoToDmy(prefs.goalDate) : '';
  const goalTargetText = goalDateText ? `к ${goalDateText}` : `к ${prefs.goalYear}`;
  // Если задана своя дата и она раньше сегодняшней — срок цели истёк
  // Дата без времени истекает в конце локального дня, а не в полночь UTC.
  // Сравнение new Date('YYYY-MM-DD') с Date.now() ошибочно помечало цель
  // просроченной уже утром в день, который пользователь выбрал.
  const goalDateExpired = Boolean(prefs.goalDate) && (() => {
    const [year, month, day] = (prefs.goalDate as string).split('-').map(Number);
    const targetDay = new Date(year, month - 1, day);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return targetDay.getTime() < today.getTime();
  })();

  const loading = incomeLoading || planned === null;
  const plan = useMemo(
    () =>
      buildGoalPlan({
        value: data.totalValue,
        income: loading ? null : income,
        planned: loading ? null : planned,
        target: prefs.goalIncome,
        currentYear,
        goalYear: prefs.goalYear,
        monthlyAdd: prefs.goalMonthlyAdd,
        inflationPct: prefs.goalInflation,
        taxRate: prefs.taxRate,
        yieldOverride: prefs.goalYield,
      }),
    [data.totalValue, income, planned, loading, prefs.goalIncome, currentYear, prefs.goalYear, prefs.goalMonthlyAdd, prefs.goalInflation, prefs.taxRate, prefs.goalYield],
  );

  const cur = data.currency || 'RUB';
  const hidden = prefs.hideBalances;
  const showMoney = (value: number, digits = 0): string => hidden ? '•••••' : money(value, digits, cur);
  const showMoneyShort = (value: number): string => hidden ? '•••••' : moneyShort(value, cur);
  const chartWidth = Math.max(width - 68, 0);
  // Итог горизонта: последняя точка графика (12 лет), а не «10 лет» —
  // раньше подпись «через 10 лет» не совпадала с концом линии на графике.
  const lastPoint = plan.points[plan.points.length - 1];
  const skipped = income?.skippedFx ?? 0;

  const basisText =
    plan.manualYield !== null
      ? `Основа: ваша доходность ${fmt(plan.manualYield, 1)}% нетто — ${money(plan.manualIncome ?? 0, 0, cur)} в год. Фактические выплаты не учитываются`
      : plan.basis === 'fact'
        ? `Основа: фактические выплаты за 12 месяцев (${showMoney(plan.factNet ?? 0)} нетто)`
        : plan.basis === 'plan'
          ? `Основа: объявленные выплаты на 12 месяцев (${showMoney(plan.plannedNet ?? 0)} нетто). Факта за год нет`
          : 'Основа: выплат не найдено, оценка по условной доходности 6% годовых до налога';

  let banner: { text: string; color: string };
  // Дата цели для подписей: своя дата (ДД.ММ.ГГГГ) или просто год
  const targetLabel = goalDateText ? `к ${goalDateText}` : `к ${prefs.goalYear}`;
  if (demo) {
    banner = { text: 'Демо-режим: прогноз на вымышленных данных', color: C.dim };
  } else if (loading) {
    banner = { text: 'Загружаем доходы и план выплат…', color: C.dim };
  } else if (prefs.goalIncome <= 0) {
    banner = { text: 'Укажите желаемый доход в год', color: C.dim };
  } else if (plan.reachIndex === null) {
    banner = { text: `В горизонте ${years(plan.horizon)} цель не достигается`, color: C.red };
  } else if (plan.reachIndex === 0) {
    banner = { text: 'Цель уже достигнута', color: C.green };
  } else if (plan.goalYearPast || goalDateExpired) {
    banner = { text: `Срок цели прошёл, цель достижима через ${years(plan.reachIndex)}`, color: C.dim };
  } else if ((plan.shiftYears ?? 0) >= 0) {
    banner = {
      text: `Цель ${targetLabel} — достижима на ${years(plan.shiftYears ?? 0)} раньше`,
      color: C.green,
    };
  } else {
    banner = {
      text: `Цель ${targetLabel} — на ${years(-(plan.shiftYears ?? 0))} позже срока`,
      color: C.red,
    };
  }

  const commitParams = () => {
    const patch: Partial<Prefs> = {};
    const t = Number(targetDraft.replace(/\s/g, '').replace(',', '.'));
    if (Number.isFinite(t) && t > 0) patch.goalIncome = Math.round(t);
    else setTargetDraft(String(prefs.goalIncome));
    const a = Number(addDraft.replace(/\s/g, '').replace(',', '.') || 0);
    patch.goalMonthlyAdd = Number.isFinite(a) && a >= 0 ? Math.round(a) : 0;
    // Своя доходность: пустое поле — вернуться к расчёту по факту
    const yRaw = yieldDraft.replace(/\s/g, '').replace(',', '.');
    if (yRaw === '') {
      patch.goalYield = null;
    } else {
      const y = Number(yRaw);
      if (Number.isFinite(y) && y > 0 && y <= 100) patch.goalYield = y;
      else setYieldDraft(prefs.goalYield !== null ? String(prefs.goalYield) : '');
    }
    if (Object.keys(patch).length > 0) onPrefs(patch);
  };

  return (
    <ScrollView
      contentContainerStyle={[s.page, { paddingBottom: 28 + insets.bottom }]}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      {demo && (
        <View style={s.demoBanner}>
          <Text style={s.demoText}>Демо-режим · данные вымышленные</Text>
        </View>
      )}

      {/* Main block: goal and progress */}
      {/* Карточка цели — плотная тёмная плашка, без матовой дымки:
          на ней много мелкого серого текста, размытие его съедало. */}
      <LiquidGlass intensity={0.38} borderRadius={22} blurAmount={28} style={[s.card, { paddingVertical: 24, alignItems: 'center' }]}>
        <ProgressRing progress={plan.progress} size={168} />
        <Text style={[s.statLabel, { marginTop: 16 }]}>Пассивный доход сейчас, нетто</Text>
        <Text style={[s.bigValue, { fontSize: 28 }]} numberOfLines={1} adjustsFontSizeToFit>
          {showMoney(plan.currentNet)}
        </Text>
        <Text style={[s.label, { marginTop: 4 }]}>Цель: {showMoney(prefs.goalIncome)} в год</Text>

        {goalDateText ? (
          <View style={s.goalDateBadge}>
            <Text style={[s.goalDateBadgeIcon, { color: C.accent }]} accessibilityElementsHidden>
              ▣
            </Text>
            <View style={{ flex: 1 }}>
              <Text style={s.goalDateBadgeLabel}>Ваша дата цели</Text>
              <Text style={s.goalDateBadgeValue}>{goalDateText}</Text>
            </View>
            <Text style={s.goalDateBadgePhrase}>{'добавлено\nвами'}</Text>
          </View>
        ) : (
          <View style={s.goalDateEmpty}>
            <Text style={[s.goalDateEmptyText, { color: C.accent }]}>＋</Text>
            <Text style={s.goalDateEmptyText}>Свою дату цели можно указать в параметрах</Text>
          </View>
        )}

        <Text style={[s.updateFootnote, { color: banner.color }]}>{banner.text}</Text>
        {!loading && !demo && <Text style={s.updateFootnote}>{basisText}</Text>}
        {skipped > 0 && (
          <Text style={[s.hint, { color: C.red, textAlign: 'center' }]}>
            Не учтено выплат в валюте без курса: {skipped}. Доход может быть занижен.
          </Text>
        )}
      </LiquidGlass>

      {/* Parameters */}
      <Text style={s.sectionTitle}>Параметры цели</Text>
      <View style={s.card}>
        <Text style={s.inputLabel}>Желаемый доход, ₽ в год (после налога)</Text>
        <TextInput
          style={s.input}
          keyboardType="number-pad"
          value={targetDraft}
          onChangeText={setTargetDraft}
          secureTextEntry={hidden}
          onSubmitEditing={commitParams}
          placeholder="например, 150000"
          placeholderTextColor={C.dim}
        />

        <Text style={s.inputLabel}>Пополнение, ₽ в месяц</Text>
        <TextInput
          style={s.input}
          keyboardType="number-pad"
          value={addDraft}
          onChangeText={setAddDraft}
          secureTextEntry={hidden}
          onSubmitEditing={commitParams}
          placeholder="0"
          placeholderTextColor={C.dim}
        />

        {/* Доходность портфеля: только для этой вкладки, другие экраны не меняет */}
        <Text style={s.inputLabel}>Доходность портфеля, % в год (после налога)</Text>
        <TextInput
          style={s.input}
          keyboardType="decimal-pad"
          value={yieldDraft}
          onChangeText={setYieldDraft}
          onSubmitEditing={commitParams}
          placeholder={
            plan.manualYield === null && !loading
              ? `по факту ${fmt(plan.netYield * 100, 1)}%`
              : 'например, 8.5'
          }
          placeholderTextColor={C.dim}
        />
        <Text style={s.hint}>
          Пустое поле — прогноз по фактическим выплатам за 12 месяцев. Своя доходность
          меняет только эту вкладку.
        </Text>

        <MotionPressable style={[s.btn, s.btnPrimary]} onPress={commitParams} accessibilityRole="button">
          <Text style={s.btnPrimaryText}>Применить параметры</Text>
        </MotionPressable>

        <Text style={[s.inputLabel, { marginTop: 14 }]}>Год достижения</Text>
        <View style={s.periodRowWrap}>
          {yearOptions.map((y) => (
            <MotionPressable
              key={y}
              onPress={() => onPrefs({ goalYear: y, goalDate: null })}
              style={[s.periodThird, prefs.goalYear === y && !prefs.goalDate && s.periodBtnActive]}
              accessibilityRole="button"
            >
              <Text style={[s.periodText, prefs.goalYear === y && !prefs.goalDate && s.periodTextActive]} numberOfLines={1} adjustsFontSizeToFit>
                {y}
                <Text style={{ color: C.dim, fontSize: 11 }}> · {years(y - currentYear)}</Text>
              </Text>
            </MotionPressable>
          ))}
          <MotionPressable
            onPress={() => setCustomYear((v) => !v)}
            style={[s.periodThird, customYear && s.periodBtnActive]}
            accessibilityRole="button"
          >
            <Text style={[s.periodText, customYear && s.periodTextActive]}>Своя</Text>
          </MotionPressable>
        </View>
        {customYear && (
          <View style={{ marginTop: 10 }}>
            <Text style={s.inputLabel}>Свой год ({currentYear}–{currentYear + 50})</Text>
            <TextInput
              style={s.input}
              keyboardType="number-pad"
              value={yearDraft}
              onChangeText={setYearDraft}
              onSubmitEditing={commitYear}
              placeholder={String(currentYear + 4)}
              placeholderTextColor={C.dim}
            />
          </View>
        )}

        <Text style={[s.inputLabel, { marginTop: 14 }]}>Своя дата цели (необязательно)</Text>
        <TextInput
          style={s.input}
          keyboardType="number-pad"
          value={dateDraft}
          onChangeText={(t) => {
            setDateDraft(maskDmy(t));
            if (dateError) setDateError(null);
          }}
          onSubmitEditing={commitDate}
          placeholder="12.05.2026"
          placeholderTextColor={C.dim}
          maxLength={10}
          accessibilityLabel="Своя дата цели в формате день, месяц, год"
        />
        <View style={s.goalDatePresetRow}>
          <MotionPressable onPress={() => applyPresetDate(1)} style={s.periodBtn} accessibilityRole="button">
            <Text style={s.periodText}>Через год</Text>
          </MotionPressable>
          <MotionPressable onPress={() => applyPresetDate(3)} style={s.periodBtn} accessibilityRole="button">
            <Text style={s.periodText}>Через 3 года</Text>
          </MotionPressable>
          <MotionPressable onPress={() => applyPresetDate(5)} style={s.periodBtn} accessibilityRole="button">
            <Text style={s.periodText}>Через 5 лет</Text>
          </MotionPressable>
          {prefs.goalDate && (
            <MotionPressable onPress={clearDate} style={s.periodBtn} accessibilityRole="button">
              <Text style={[s.periodText, { color: C.red }]}>Убрать</Text>
            </MotionPressable>
          )}
        </View>
        {dateError && <Text style={[s.errorText, { marginTop: 6 }]}>{dateError}</Text>}
        <MotionPressable
          style={[s.btn, s.btnPrimary, { marginTop: 10 }]}
          onPress={commitDate}
          accessibilityRole="button"
        >
          <Text style={s.btnPrimaryText}>Сохранить дату</Text>
        </MotionPressable>
        <Text style={s.hint}>
          Дата видна отдельным бейджем вверху. Год из неё подставляется в прогноз, а сам
          день сохраняется и показывается в бейдже и параметрах.
        </Text>

        <Text style={[s.inputLabel, { marginTop: 14 }]}>Рост пополнений с инфляцией</Text>
        <View style={s.periodRowEq}>
          {INFLATION_OPTIONS.map((o) => (
            <MotionPressable
              key={o.label}
              onPress={() => onPrefs({ goalInflation: o.v })}
              style={[s.periodEq, prefs.goalInflation === o.v && s.periodBtnActive]}
              accessibilityRole="button"
            >
              <Text style={[s.periodText, prefs.goalInflation === o.v && s.periodTextActive]}>{o.label}</Text>
            </MotionPressable>
          ))}
        </View>
      </View>

      {/* What we have and what is needed */}
      <Text style={s.sectionTitle}>Доход</Text>
      <View style={s.card}>
        <Row k="По плану на 12 месяцев, нетто" v={loading ? '…' : plan.plannedNet !== null ? showMoney(plan.plannedNet) : 'нет выплат в плане'} />
        <Row k="Факт за 12 месяцев, нетто" v={loading ? '…' : plan.factNet !== null ? showMoney(plan.factNet) : 'операций нет'} />
        <Row k="Доходность нетто" v={`${fmt(plan.netYield * 100, 2)}%`} />
        <Row k="Стоимость портфеля" v={showMoney(data.totalValue)} />
      </View>

      <Text style={s.sectionTitle}>Что нужно</Text>
      <View style={s.card}>
        <Row
          k={`Капитал для цели при текущей доходности`}
          v={plan.requiredCapital !== null ? showMoney(plan.requiredCapital) : '—'}
        />
        <Row
          k={`Пополнение в месяц, чтобы успеть ${goalTargetText}`}
          v={
            plan.requiredMonthly === null
              ? plan.goalYearPast || goalDateExpired
                ? 'год цели прошёл'
                : '—'
              : plan.requiredMonthly === 0
                ? 'не нужно'
                : showMoney(plan.requiredMonthly)
          }
        />
        <Row k={`Портфель в ${lastPoint.year} году`} v={showMoneyShort(lastPoint.portfolio)} />
        <Row k={`Доход в ${lastPoint.year} году, в год`} v={showMoney(lastPoint.income)} />
      </View>

      {/* Forecast */}
      <Text style={s.sectionTitle}>Прогноз дохода по годам</Text>
      <View style={s.card}>
        <ForecastChart plan={plan} target={prefs.goalIncome} width={chartWidth} height={190} cur={cur} hidden={hidden} />
        <Text style={s.axisText}>
          Доход реинвестируется, цены активов не растут — осторожная оценка. Пополнения растут с инфляцией, если она задана.
        </Text>
      </View>
      <Text style={s.footer}>{DISCLAIMER_SHORT}</Text>
      <Text style={s.footer}>Налог {Math.round(prefs.taxRate)}% уже учтён в ежегодном доходе.</Text>
    </ScrollView>
  );
};
