// Несколько портфелей: каждый — свой брокерский счёт (accountId) и своё имя.
// Активный портфель определяет, какой счёт показывается в приложении.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

export interface PortfolioProfile {
  id: string;
  name: string;
  accountId: string;
}

const LIST_KEY = 'profiles-v1';
const ACTIVE_KEY = 'profiles-active-v1';
// SecureStore accepts only letters, digits, '.', '-' and '_'. Colon made every profile-token write fail on Android.
const TOKEN_PREFIX = 'profile-token.';

const tokenKey = (id: string): string => `${TOKEN_PREFIX}${id.replace(/[^A-Za-z0-9._-]/g, '_')}`;

export const loadProfiles = async (): Promise<PortfolioProfile[]> => {
  try {
    const raw = await AsyncStorage.getItem(LIST_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((p): p is PortfolioProfile => Boolean(p && typeof p === 'object' && typeof (p as PortfolioProfile).id === 'string'))
      .map((p) => ({
        id: p.id,
        name: typeof p.name === 'string' && p.name.trim() ? p.name : 'Портфель',
        accountId: typeof p.accountId === 'string' ? p.accountId : '',
      }));
  } catch {
    return [];
  }
};

export const saveProfiles = async (list: PortfolioProfile[]): Promise<void> => {
  await AsyncStorage.setItem(LIST_KEY, JSON.stringify(list));
};

export const loadActiveId = async (): Promise<string | null> => {
  try {
    return await AsyncStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
};

export const saveActiveId = async (id: string): Promise<void> => {
  await AsyncStorage.setItem(ACTIVE_KEY, id);
};

// Токен конкретного портфеля — в защищённом хранилище
export const saveProfileToken = async (id: string, token: string): Promise<void> => {
  await SecureStore.setItemAsync(tokenKey(id), token.trim(), { keychainService: tokenKey(id) });
};

export const loadProfileToken = async (id: string): Promise<string> => {
  try {
    return (await SecureStore.getItemAsync(tokenKey(id), { keychainService: tokenKey(id) })) ?? '';
  } catch {
    return '';
  }
};

export const removeProfileToken = async (id: string): Promise<boolean> => {
  try {
    await SecureStore.deleteItemAsync(tokenKey(id), { keychainService: tokenKey(id) });
    return true;
  } catch {
    return false;
  }
};
