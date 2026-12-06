// Хранилище: токен — в защищённом хранилище, настройки — в AsyncStorage.
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Prefs } from '../types';

const TOKEN_KEY = 'tinkoff_readonly_token';
const PREFS_KEY = 'prefs-v1';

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
  tabOrder: ['portfolio', 'analytics', 'settings'],
};

export const loadPrefs = async (): Promise<Prefs> => {
  try {
    const raw = await AsyncStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<Prefs>;
    const merged: Prefs = { ...DEFAULT_PREFS, ...parsed };
    // Порядок вкладок должен содержать все три вкладки
    if (!Array.isArray(merged.tabOrder) || merged.tabOrder.length !== 3) {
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

// ============================================================================
