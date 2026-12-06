// Хранилище: токен — в защищённом хранилище, настройки — в AsyncStorage.
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Prefs } from '../types';

const TOKEN_KEY = 'tinkoff_readonly_token';
const PREFS_KEY = 'prefs-v2';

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
  textSize: 'normal',
  tabOrder: ['portfolio', 'goal', 'analytics', 'settings'],
  sortBy: 'value',
  profitFilter: 'all',
  search: '',
  compactMode: false,
  goalIncome: 50000,
  goalYear: new Date().getFullYear() + 5,
  goalMonthlyAdd: 0,
  goalInflation: null,
};

// Валидаторы для полей нового формата — чтобы старые сохранения не ломали типы
const VALID_THEMES = ['dark', 'light', 'system', 'glass'] as const;
const VALID_ACCENTS = ['gold', 'green', 'blue', 'purple', 'red', 'orange', 'teal', 'pink'] as const;
const VALID_TEXT_SIZES = ['small', 'normal', 'large'] as const;
const VALID_SORT = ['value', 'yield', 'name', 'type'] as const;
const VALID_PROFIT_FILTER = ['all', 'profit', 'loss'] as const;
const VALID_PERIODS = [7, 30, 90] as const;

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
    merged.textSize = oneOf(merged.textSize, VALID_TEXT_SIZES, 'normal');
    merged.sortBy = oneOf(merged.sortBy, VALID_SORT, 'value');
    merged.profitFilter = oneOf(merged.profitFilter, VALID_PROFIT_FILTER, 'all');
    merged.search = typeof merged.search === 'string' ? merged.search : '';
    merged.compactMode = merged.compactMode === true;
    merged.hideBelow = Number.isFinite(merged.hideBelow) ? merged.hideBelow : 0;
    merged.goalIncome = Number.isFinite(merged.goalIncome) && merged.goalIncome > 0 ? merged.goalIncome : 50000;
    merged.goalYear = Number.isFinite(merged.goalYear) ? merged.goalYear : new Date().getFullYear() + 5;
    merged.goalMonthlyAdd = Number.isFinite(merged.goalMonthlyAdd) ? merged.goalMonthlyAdd : 0;
    merged.goalInflation = typeof merged.goalInflation === 'number' && Number.isFinite(merged.goalInflation) ? merged.goalInflation : null;

    // Порядок вкладок должен содержать все три вкладки
    if (!Array.isArray(merged.tabOrder) || merged.tabOrder.length !== 4) {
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

/** Полное удаление локальных данных (токен + настройки) */
export const clearAll = async (): Promise<void> => {
  await Promise.all([
    removeToken().catch(() => undefined),
    AsyncStorage.multiRemove([PREFS_KEY, 'prefs-v1']).catch(() => undefined),
  ]);
};

// ============================================================================