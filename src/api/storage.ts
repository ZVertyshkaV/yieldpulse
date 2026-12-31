
// Хранилище: токен — в защищённом хранилище, настройки — в AsyncStorage.
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Portfolio, Prefs, Tab } from '../types';

// Базовые монеты, которые можно скрыть — совпадает с BASE_COINS из api/crypto
const VALID_BASE_COINS = ['bitcoin', 'ethereum'] as const;

const TOKEN_KEY = 'tinkoff_readonly_token';
const PREFS_KEY = 'prefs-v2';
const SNAPSHOT_KEY = 'portfolio-snapshot-v1';

export const saveToken = (token: string): Promise<void> =>
  SecureStore.setItemAsync(TOKEN_KEY, token.trim(), {
    keychainService: TOKEN_KEY,
  });

export const loadToken = async (): Promise<string> => {
  try {
    return (await SecureStore.getItemAsync(TOKEN_KEY, { keychainService: TOKEN_KEY })) ?? '';
  } catch {
    // Хранилище может быть сброшено системой — тогда просто нет токена
    return '';
  }
};

export const removeToken = (): Promise<void> =>
  SecureStore.deleteItemAsync(TOKEN_KEY, { keychainService: TOKEN_KEY });

export const DEFAULT_PREFS: Prefs = {
  defaultPeriod: 30,
  showBlocked: true,
  hideBelow: 0,
  refreshOnOpen: true,
  autoRefresh: true,
  themeMode: 'dark',
  accent: 'gold',
  wallpaper: 'none',
  payoutNotify: true,
  materialYou: false,
  textSize: 'normal',
  tabOrder: ['portfolio', 'goal', 'analytics', 'settings'],
  sortBy: 'value',
  profitFilter: 'all',
  search: '',
  cryptoEnabled: true,
  refreshIntervalSec: 60,
  hideBalances: false,
  cryptoCurrency: 'rub',
  cryptoCoins: [],
  cryptoHiddenBase: [],
  calendarSoonDays: 14,
  defaultAnalyticsView: 'positions',
  defaultTab: 'portfolio',
  calendarShowCoupons: true,
  taxRate: 13,
  forecastEnabled: true,
  cryptoDays: 365,
  chartSmoothing: 5,
  chartHeight: 'normal',
  goalIncome: 50000,
  goalYear: new Date().getFullYear() + 5,
  goalDate: null,
  goalMonthlyAdd: 0,
  goalInflation: null,
  goalYield: null,

  // Первый запуск: свежая установка всегда проходит онбординг
  onboarded: false,
  lang: 'ru',
  lockEnabled: true,
  biometricEnabled: false,
};

// Валидаторы для полей нового формата — чтобы старые сохранения не ломали типы
const VALID_THEMES = ['dark', 'light', 'system', 'glass'] as const;
const VALID_ACCENTS = [
  'gold', 'amber', 'copper', 'green', 'blue', 'purple', 'red', 'orange', 'teal', 'pink',
  'lime', 'indigo', 'cyan', 'magenta', 'brown', 'steel',
] as const;
const VALID_TEXT_SIZES = ['small', 'normal', 'large'] as const;
const VALID_WALLPAPERS = [
  'none', 'live', 'circles', 'stripes', 'triangles', 'grid', 'waves', 'orbit', 'rhombus', 'chaos', 'mosaic',
] as const;
const VALID_SORT = ['value', 'yield', 'name', 'type'] as const;
const VALID_PROFIT_FILTER = ['all', 'profit', 'loss'] as const;
const VALID_PERIODS = [7, 30, 90, 180, 365, 'all'] as const;
const VALID_CRYPTO_DAYS = [7, 30, 90, 180, 365] as const;
const VALID_CHART_SMOOTHING = [0, 5, 10] as const;
const VALID_CHART_HEIGHTS = ['compact', 'normal', 'big'] as const;
const VALID_REFRESH = [30, 60, 120] as const;
const VALID_CRYPTO_CURRENCIES = ['rub', 'usd'] as const;
const VALID_SOON_DAYS = [7, 14, 30] as const;
const VALID_ANALYTICS_VIEWS = ['positions', 'sectors', 'income', 'calendar'] as const;
const VALID_TABS: readonly string[] = ['portfolio', 'goal', 'analytics', 'settings'];

const oneOf = <T,>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

export const loadPrefs = async (): Promise<Prefs> => {
  try {
    // Пробуем новый ключ, затем миграция со старого
    let raw = await AsyncStorage.getItem(PREFS_KEY);
    if (!raw) {
      const legacy = await AsyncStorage.getItem('prefs-v1');
      if (legacy) {
        raw = legacy;
        // Переносим в новый ключ и удаляем старый
        await AsyncStorage.setItem(PREFS_KEY, legacy).catch(() => undefined);
        await AsyncStorage.removeItem('prefs-v1').catch(() => undefined);
      }
    }
    if (!raw) return DEFAULT_PREFS;

    const parsed = JSON.parse(raw) as Partial<Prefs>;
    const merged: Prefs = { ...DEFAULT_PREFS, ...parsed };

    // Чистим поля от невалидных значений
    merged.defaultPeriod = oneOf(merged.defaultPeriod, VALID_PERIODS, 30);
    merged.themeMode = oneOf(merged.themeMode, VALID_THEMES, 'dark');
    merged.accent = oneOf(merged.accent, VALID_ACCENTS, 'gold');
    merged.wallpaper = oneOf(merged.wallpaper, VALID_WALLPAPERS, 'none');
    merged.payoutNotify = merged.payoutNotify !== false;
    merged.materialYou = merged.materialYou === true;
    merged.textSize = oneOf(merged.textSize, VALID_TEXT_SIZES, 'normal');
    merged.sortBy = oneOf(merged.sortBy, VALID_SORT, 'value');
    merged.profitFilter = oneOf(merged.profitFilter, VALID_PROFIT_FILTER, 'all');
    merged.search = ''; // поиск по позициям между запусками не восстанавливаем
    merged.cryptoEnabled = merged.cryptoEnabled !== false;
    merged.refreshIntervalSec = oneOf(merged.refreshIntervalSec, VALID_REFRESH, 60);
    merged.hideBalances = merged.hideBalances === true;
    merged.cryptoCurrency = oneOf(merged.cryptoCurrency, VALID_CRYPTO_CURRENCIES, 'rub');
    merged.calendarSoonDays = oneOf(merged.calendarSoonDays, VALID_SOON_DAYS, 14);
    merged.defaultAnalyticsView = oneOf(merged.defaultAnalyticsView, VALID_ANALYTICS_VIEWS, 'positions');
    merged.defaultTab = oneOf(merged.defaultTab, VALID_TABS as readonly Tab[], 'portfolio');
    merged.calendarShowCoupons = merged.calendarShowCoupons !== false;
    merged.taxRate = merged.taxRate === 15 ? 15 : 13;
    merged.forecastEnabled = merged.forecastEnabled !== false;
    merged.cryptoDays = oneOf(merged.cryptoDays, VALID_CRYPTO_DAYS, 365);
    merged.chartSmoothing = oneOf(merged.chartSmoothing, VALID_CHART_SMOOTHING, 5);
    merged.chartHeight = oneOf(merged.chartHeight, VALID_CHART_HEIGHTS, 'normal');
    // Свои монеты: чистим от мусора, не больше 8 штук
    merged.cryptoCoins = Array.isArray(merged.cryptoCoins)
      ? merged.cryptoCoins
          .filter(
            (c): c is { id: string; name: string; symbol: string } =>
              !!c &&
              typeof c.id === 'string' && c.id.length > 0 && c.id.length < 64 &&
              typeof c.name === 'string' && c.name.length < 64 &&
              typeof c.symbol === 'string' && c.symbol.length < 16,
          )
          .slice(0, 8)
      : [];
    // Скрытые базовые монеты: только известные id, без повторов
    merged.cryptoHiddenBase = Array.isArray(merged.cryptoHiddenBase)
      ? [...new Set((merged.cryptoHiddenBase as unknown[]).filter((id): id is string => typeof id === 'string' && (VALID_BASE_COINS as readonly string[]).includes(id)))]
      : [];
    merged.hideBelow = Number.isFinite(merged.hideBelow) ? Math.max(0, merged.hideBelow) : 0;
    merged.goalIncome = Number.isFinite(merged.goalIncome) && merged.goalIncome > 0 ? merged.goalIncome : 50000;
    merged.goalYear = Number.isFinite(merged.goalYear) ? merged.goalYear : new Date().getFullYear() + 5;
    // Своя дата цели: только реальная дата формата YYYY-MM-DD, иначе null.
    // Старые сохранения поля не содержат — это нормально, бейдж просто не показывается.
    const goalDateMatch = typeof merged.goalDate === 'string'
      ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(merged.goalDate)
      : null;
    let goalDateOk = false;
    if (goalDateMatch) {
      const gy = Number(goalDateMatch[1]);
      const gm = Number(goalDateMatch[2]);
      const gd = Number(goalDateMatch[3]);
      const probe = new Date(Date.UTC(gy, gm - 1, gd));
      goalDateOk = probe.getUTCFullYear() === gy && probe.getUTCMonth() === gm - 1 && probe.getUTCDate() === gd;
    }
    merged.goalDate = goalDateOk ? merged.goalDate : null;
    merged.goalMonthlyAdd = Number.isFinite(merged.goalMonthlyAdd) ? merged.goalMonthlyAdd : 0;
    // Инфляция ограничена разумным коридором: при значениях ниже -100 % рост
  // пополнений уходил в отрицательные степени и прогноз становился NaN
  merged.goalInflation =
    typeof merged.goalInflation === 'number' && Number.isFinite(merged.goalInflation) && merged.goalInflation >= -50 && merged.goalInflation <= 50
      ? merged.goalInflation
      : null;
  // Своя доходность цели: 0–100 % нетто, иначе считаем по факту (null)
  merged.goalYield =
    typeof merged.goalYield === 'number' && Number.isFinite(merged.goalYield) && merged.goalYield > 0 && merged.goalYield <= 100
      ? merged.goalYield
      : null;

  // Первый запуск и защита. У старой установки флага нет — тогда считаем,
  // что онбординг пройден: обновление не должно выкидывать на приветствие.
  // Старые сохранения до появления поля onboarded уже были настроены.
  // Не отправляем существующих пользователей в онбординг после обновления.
  merged.onboarded = parsed.onboarded === undefined ? true : parsed.onboarded === true;
  merged.lang = merged.lang === 'en' ? 'en' : 'ru';
  merged.lockEnabled = merged.lockEnabled === true;
  merged.biometricEnabled = merged.biometricEnabled === true;

    // Порядок вкладок должен содержать все четыре известные вкладки без повторов
    if (
      !Array.isArray(merged.tabOrder) ||
      merged.tabOrder.length !== 4 ||
      new Set(merged.tabOrder).size !== 4 ||
      !merged.tabOrder.every((t) => VALID_TABS.includes(t))
    ) {
      merged.tabOrder = DEFAULT_PREFS.tabOrder;
    }
    return merged;
  } catch {
    return DEFAULT_PREFS;
  }
};

export const savePrefs = async (prefs: Prefs): Promise<void> => {
  try {
    await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Не удалось сохранить — настройки останутся до перезапуска
  }
};

// Офлайн-снимок: последний удачно загруженный портфель. Нужен, чтобы при потере сети
// показать реальные цифры с пометкой «Нет сети», а не пустой экран с ошибкой.
export interface PortfolioSnapshot {
  portfolio: Portfolio;
  at: number;
}

export const saveSnapshot = async (portfolio: Portfolio): Promise<void> => {
  try {
    const value: PortfolioSnapshot = { portfolio, at: Date.now() };
    await AsyncStorage.setItem(SNAPSHOT_KEY, JSON.stringify(value));
  } catch {
    // Кэш по best-effort: при переполнении хранилища работаем без офлайн-снимка.
  }
};

export const loadSnapshot = async (): Promise<PortfolioSnapshot | null> => {
  try {
    const raw = await AsyncStorage.getItem(SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PortfolioSnapshot;
    if (!parsed?.portfolio || !Number.isFinite(parsed.at)) return null;
    return parsed;
  } catch {
    return null;
  }
};

/** Удалить офлайн-снимок вместе с токеном или при очистке кэша. */
export const removeSnapshot = (): Promise<void> =>
  AsyncStorage.removeItem(SNAPSHOT_KEY).catch(() => undefined);

/** Полное удаление локальных данных (токен + настройки + офлайн-снимок) */
export const clearAll = async (): Promise<void> => {
  await Promise.all([
    removeToken().catch(() => undefined),
    AsyncStorage.multiRemove([PREFS_KEY, 'prefs-v1', SNAPSHOT_KEY]).catch(() => undefined),
  ]);
};

// ============================================================================

// ==============================================================================

// ==============================================================================

