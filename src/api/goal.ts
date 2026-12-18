
// Прогноз пассивного дохода. Все суммы — рубли. Доходы — НЕТТО (после НДФЛ 13%), налог учитывается один раз.
import type { IncomeSummary } from './client';

export const NDFL = 0.13; // ставка по умолчанию; в расчёте используется ставка из настроек
// Базовый горизонт: меньше 12 лет прогноз бессмысленно длинный, а год цели
// может быть и 2040 — тогда считаем ровно до него (но не больше 50 лет).
export const HORIZON_YEARS = 12;
export const MAX_HORIZON_YEARS = 50;
// Фолбэк, если ни фактических, ни плановых выплат нет: условная доходность 6% годовых до налога
export const FALLBACK_GROSS_YIELD = 0.06;

export interface PlannedIncome {
  gross: number; // ожидаемые выплаты на 12 месяцев, в рублях до налога
  count: number; // сколько выплат найдено
}

export interface GoalInput {
  value: number; // стоимость портфеля, ₽
  income: IncomeSummary | null; // факт за последние 12 месяцев
  planned: PlannedIncome | null; // план на следующие 12 месяцев (null — ещё грузится)
  target: number; // желаемый доход в год, нетто, ₽
  currentYear: number;
  goalYear: number;
  monthlyAdd: number; // пополнение в месяц, ₽
  inflationPct: number | null; // рост пополнений с инфляцией, % в год; null — пополнения постоянные
  taxRate: number; // ставка НДФЛ, %
  // Своя доходность портфеля, % годовых НЕТТО (после налога). null — по факту выплат.
  // Задаётся только на вкладке «Цель» и не влияет на другие экраны.
  yieldOverride?: number | null;
}

// plan — основа из объявленных выплат; fact — из операций за год; estimate — фолбэк 6%
export type Basis = 'plan' | 'fact' | 'estimate';

export interface YearPoint {
  year: number;
  income: number; // нетто-доход в этом году
  portfolio: number; // стоимость на начало года
}

export interface GoalPlan {
  points: YearPoint[];
  /** Сколько лет от текущего года покрывает прогноз (12…50) */
  horizon: number;
  basis: Basis;
  factNet: number | null; // факт за 12 месяцев, нетто (null — операций нет)
  plannedNet: number | null; // план на 12 месяцев, нетто (null — выплат нет)
  currentNet: number; // основа прогноза, нетто в год
  netYield: number; // доходность нетто в год (своя, если задана)
  manualYield: number | null; // своя доходность, % нетто; null — считаем по факту
  manualIncome: number | null; // доход по своей доходности в год, ₽; null — по факту
  progress: number; // currentNet / target, без округления
  reachIndex: number | null; // через сколько лет цель (0 — уже достигнута), null — в горизонте нет
  reachYear: number | null;
  yearsLeft: number;
  goalYearPast: boolean;
  shiftYears: number | null; // >0 — раньше года цели, <0 — позже
  requiredCapital: number | null; // капитал, при котором доход = цели, при текущей доходности
  requiredMonthly: number | null; // пополнение в месяц, чтобы успеть к году цели; 0 — уже хватает
}

const netOf = (gross: number, rate: number): number => gross * (1 - rate);

// Доход в году idx при данном пополнении: портфель растёт на доход и пополнения
const simulate = (value: number, yieldNet: number, monthly: number, infl: number, years: number): number[] => {
  const incomes: number[] = [];
  let portfolio = value;
  for (let i = 0; i <= years; i++) {
    incomes.push(portfolio * yieldNet);
    portfolio = portfolio + portfolio * yieldNet + monthly * 12 * Math.pow(1 + infl, i);
  }
  return incomes;
};

export const buildGoalPlan = (input: GoalInput): GoalPlan => {
  const { value, income, planned, target, currentYear, goalYear, monthlyAdd, inflationPct } = input;
  const safeValue = Number.isFinite(value) && value > 0 ? value : 0;
  const safeTarget = Number.isFinite(target) && target > 0 ? target : 0;
  // Коридор ±50 %: при меньшей базе степень уходила в отрицательные значения
  const inflRaw = inflationPct !== null && Number.isFinite(inflationPct) ? inflationPct / 100 : 0;
  const infl = Math.max(-0.5, Math.min(0.5, inflRaw));
  const add = Number.isFinite(monthlyAdd) && monthlyAdd > 0 ? monthlyAdd : 0;

  // Из выплаты вычитаем только налог с дивидендов/купонов. Налог с продажи бумаг
  // к пассивному доходу отношения не имеет и раньше занижал программу.
  const factNet =
    income && income.dividends + income.coupons > 0
      ? income.dividends - (income.dividendTax ?? 0) + income.coupons - (income.couponTax ?? 0)
      : null;
  const tax = (Number.isFinite(input.taxRate) && input.taxRate > 0 ? input.taxRate : 13) / 100;
  const plannedNet = planned && planned.count > 0 && planned.gross > 0 ? netOf(planned.gross, tax) : null;

  // Основа: факт за полный год надёжнее — объявленные выплаты могут быть ещё не все.
  // Если факта нет (например, новый счёт), берём объявленный план; если и его нет — условную доходность.
  let basis: Basis;
  let currentNet: number;
  if (factNet !== null) {
    basis = 'fact';
    currentNet = factNet;
  } else if (plannedNet !== null) {
    basis = 'plan';
    currentNet = plannedNet;
  } else {
    basis = 'estimate';
    currentNet = safeValue * netOf(FALLBACK_GROSS_YIELD, tax);
  }
  const netYield = safeValue > 0 ? currentNet / safeValue : 0;

  // Своя доходность: пользователь ввёл «ожидаю 8% нетто». Тогда прогноз идёт
  // по ней, а не по фактическим выплатам. basis помечаем отдельно, чтобы экран
  // честно сказал, откуда взята цифра.
  const manual =
    typeof input.yieldOverride === 'number' && Number.isFinite(input.yieldOverride) && input.yieldOverride > 0
      ? input.yieldOverride / 100
      : null;
  const useYield = manual ?? netYield;
  const manualIncome = manual !== null ? safeValue * manual : null;

  // Горизонт: минимум 12 лет, но если цель далёкая (например, 2045) — считаем
  // до неё, чтобы график не обрывался раньше нужной точки.
  const horizon = Math.max(HORIZON_YEARS, Math.min(Math.max(goalYear - currentYear, 0), MAX_HORIZON_YEARS));

  const incomes = simulate(safeValue, useYield, add, infl, horizon);
  const points: YearPoint[] = [];
  let portfolio = safeValue;
  for (let i = 0; i <= horizon; i++) {
    points.push({ year: currentYear + i, income: incomes[i], portfolio });
    portfolio = portfolio + incomes[i] + add * 12 * Math.pow(1 + infl, i);
  }

  const reachIdx = points.findIndex((p) => safeTarget > 0 && p.income >= safeTarget);
  const reachIndex = reachIdx === -1 ? null : reachIdx;
  const yearsLeft = goalYear - currentYear;
  const goalYearPast = yearsLeft < 0;
  const shiftYears = reachIndex === null ? null : yearsLeft - reachIndex;

  // Сколько капитала нужно при текущей доходности
  const requiredCapital = safeTarget > 0 && useYield > 0 ? safeTarget / useYield : null;

  // Минимальное пополнение в месяц, чтобы к году цели доход достиг цели (бисекция)
  let requiredMonthly: number | null = null;
  if (safeTarget > 0 && yearsLeft >= 1 && yearsLeft <= horizon && useYield > 0) {
    const enough = (m: number) => simulate(safeValue, useYield, m, infl, yearsLeft)[yearsLeft] >= safeTarget;
    if (enough(0)) {
      requiredMonthly = 0;
    } else if (enough(1e9)) {
      let lo = 0;
      let hi = 1e9;
      for (let k = 0; k < 60; k++) {
        const mid = (lo + hi) / 2;
        if (enough(mid)) hi = mid;
        else lo = mid;
      }
      requiredMonthly = Math.ceil(hi / 100) * 100;
    }
  }

  return {
    points,
    horizon,
    basis,
    factNet,
    plannedNet,
    currentNet,
    netYield: useYield,
    manualYield: manual !== null ? manual * 100 : null,
    manualIncome,
    progress: safeTarget > 0 ? currentNet / safeTarget : 0,
    reachIndex,
    reachYear: reachIndex === null ? null : currentYear + reachIndex,
    yearsLeft,
    goalYearPast,
    shiftYears,
    requiredCapital,
    requiredMonthly,
  };
};

// ============================================================================

// ==============================================================================
