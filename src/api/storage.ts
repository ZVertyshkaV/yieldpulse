// Хранилище токена в защищённом хранилище Android (EncryptedSharedPreferences).
// expo-secure-store в build-time требует expo-crypto — он добавлен в зависимости.
import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'tinkoff_readonly_token';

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