// Несколько портфелей: каждый — свой брокерский счёт (accountId) и своё имя.
// Активный портфель определяет, какой счёт показывается в приложении.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { profileTokenStorageKey } from './secure-store-key';

export interface PortfolioProfile {
  id: string;
  name: string;
  accountId: string;
}

const LIST_KEY = 'profiles-v1';
const ACTIVE_KEY = 'profiles-active-v1';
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
  const key = profileTokenStorageKey(id);
  const cleanToken = token.trim();
  if (!cleanToken) throw new Error('Токен пустой');
  await SecureStore.setItemAsync(key, cleanToken, { keychainService: key });
};

export const loadProfileToken = async (id: string): Promise<string> => {
  try {
    const key = profileTokenStorageKey(id);
    return (await SecureStore.getItemAsync(key, { keychainService: key })) ?? '';
  } catch {
    return '';
  }
};

export const removeProfileToken = async (id: string): Promise<boolean> => {
  try {
    const key = profileTokenStorageKey(id);
    await SecureStore.deleteItemAsync(key, { keychainService: key });
    return true;
  } catch {
    return false;
  }
};
