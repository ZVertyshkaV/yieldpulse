// Расчёт сценариев достижения цели пассивного дохода.
//
// Модель: портфель приносит дивиденды и купоны, которые реинвестируются,
// плюс ежегодные пополнения. Капитал растёт, значит растёт и доход.
//
// Считаем два сценария:
//   • Основной     — текущая дивидендная доходность сохраняется
//   • Осторожный   — доходность падает, часть выплат уходит на налоги/просадки
//
// Это НЕ инвестиционная рекомендация — только арифметика на текущих данных.

import type { Portfolio, Position } from '../types';

const DAY_MS = 86_400_000;
const YEAR_MS = 365 * DAY_MS;

// НДФЛ с дивидендов/купонов для резидента РФ
const NDFL = 0.13;
// Осторожный сценарий: считаем, что доходность реализации на четверть ниже
const CONSERVATIVE_FACTOR = 0.78;

export type GoalYear = {
  year: number;
  // Ожидаемый пассивный доход за год (нетто), ₽
  income: number;
  // Стоимость портфеля на конец года, ₽
  portfolio: number;
  // Внесено пополнений за год, ₽
  contributions: number;
};

export type GoalScenario = {
  id: 'base' | 'safe';
  label: string;
  years: GoalYear[];
  // Год, когда доход впервые достигает цели (null — не в горизонте)
  reachYear: number | null;
};

export type GoalPlan = {
  // Цель: сколько пассивного дохода в год хочу, ₽
  target: number;
  // Целевая дата (год), которую задал пользователь
  targetYear: number;
  // Текущий пассивный доход за последние 12 месяцев (нетто), ₽
  currentIncome: number;
  // Прогресс, 0..1
  progress: number;
  // Реальная текущая доходность портфеля, %
  yieldPct: number;
  // Сценарии
  base: GoalScenario;
  safe: GoalScenario;
  // Год достижения в основном сценарии
  reachYear: number | null;
  // Опережение (+) или отставание (−) от плана, лет
  shift: number | null;
  // Цель с поправкой на инфляцию на горизонте (если включено)
  inflationTarget: number | null;
  // Сколько лет осталось до целевой даты
  yearsLeft: number;
};

// ---------- Вспомогательные ----------

/** Годовая доходность портфеля в долях: выплаты за год / стоимость портфеля */
const portfolioYield = (income: number, value: number): number => {
  if (value <= 0 || income <= 0) return 0;
  return income / value;
};

/**
 * Прогноз на N лет вперёд.
 *
 * Каждый год:
 *   доход = портфель × доходность × (1 − налог)
 *   портфель += доход (реинвест) + пополнения
 *
 * @param value           текущая стоимость портфеля
 * @param annualYield     годовая доходность в долях
 * @param targetIncome    цель по доходу, ₽/год
 * @param years           горизонт в годах
 * @param monthlyAdd      регулярное пополнение в месяц, ₽
 */
const project = (
  value: number,
  annualYield: number,
  targetIncome: number,
  years: number,
  monthlyAdd: number,
  netFactor: number,
): GoalScenario => {
  const rows: GoalYear[] = [];
  let portfolio = Math.max(value, 0);
  let reachYear: number | null = null;
  const startYear = new Date().getFullYear();
  let contributions = monthlyAdd * 12;

  for (let i = 1; i <= years; i++) {
    const gross = portfolio * annualYield;
    const net = gross * netFactor;
    portfolio = portfolio + net + contributions;

    // Достижение цели: доход за год стал не меньше цели
    if (reachYear === null && net >= targetIncome && targetIncome > 0) {
      reachYear = startYear + i;
    }

    rows.push({
      year: startYear + i,
      income: Math.round(net),
      portfolio: Math.round(portfolio),
      contributions: Math.round(contributions),
    });

    // Пополнения тоже немного индексируются (примерно как зарплата)
    contributions = contributions * 1.01;
  }

  return {
    id: netFactor < 1 ? 'safe' : 'base',
    label: netFactor < 1 ? 'Осторожный' : 'Основной',
    years: rows,
    reachYear,
  };
};

// ---------- Публичный расчёт ----------

export const buildGoalPlan = (
  portfolio: Portfolio | null,
  currentIncome: number,
  targetIncome: number,
  targetYear: number,
  monthlyAdd: number,
  inflationPct: number | null,
  horizonYears = 12,
): GoalPlan | null => {
  if (!portfolio) return null;

  const value = portfolio.totalValue;
  const now = new Date();
  const baseYear = now.getFullYear();
  const yearsLeft = Math.max(targetYear - baseYear, 0);

  const yieldPct = portfolioYield(currentIncome, value);

  const base = project(value, yieldPct, targetIncome, horizonYears, monthlyAdd, 1 - NDFL);
  const safe = project(
    value,
    yieldPct,
    targetIncome,
    horizonYears,
    monthlyAdd,
    (1 - NDFL) * CONSERVATIVE_FACTOR,
  );

  const progress = targetIncome > 0 ? Math.min(currentIncome / targetIncome, 1) : 0;

  // Опережение/отставание: сколько лет между планом и прогнозом
  const shift = base.reachYear !== null ? targetYear - base.reachYear : null;

  // Цель с поправкой на инфляцию к целевому году
  const inflationTarget =
    inflationPct !== null && yearsLeft > 0
      ? Math.round(targetIncome * Math.pow(1 + inflationPct / 100, yearsLeft))
      : null;

  return {
    target: Math.round(targetIncome),
    targetYear,
    currentIncome: Math.round(currentIncome),
    progress,
    yieldPct: yieldPct * 100,
    base,
    safe,
    reachYear: base.reachYear,
    shift,
    inflationTarget,
    yearsLeft,
  };
};

/** Что можно отдать в пассивный доход: дивиденды + купоны, если известны */
export const passiveIncomeFrom = (
  income: { dividends: number; coupons: number } | null,
  positions: Position[],
  value: number,
): number => {
  if (income && income.dividends + income.coupons > 0) {
    return (income.dividends + income.coupons) * (1 - NDFL);
  }
  // Фолбэк: если операций за год нет, оцениваем по консервативной ставке
  // 6% годовых на стоимость портфеля — лучше, чем ноль на графике
  return Math.round(value * 0.06 * (1 - NDFL));
};

/** Доля портфеля, которая приносит доход (акции, облигации, фонды) */
export const incomeAssetsShare = (positions: Position[]): number => {
  const total = positions.reduce((a, p) => a + p.totalValue, 0);
  if (total <= 0) return 0;
  const earning = positions
    .filter((p) => /share|bond|etf/i.test(p.type))
    .reduce((a, p) => a + p.totalValue, 0);
  return earning / total;
};

/** Год, когда цель достижима, текстом */
export const reachText = (plan: GoalPlan): string => {
  if (plan.currentIncome >= plan.target) return 'Цель достигнута';
  if (plan.reachYear === null) return 'Не достигается в горизонте';
  return `${plan.reachYear}`;
};

// ============================================================================