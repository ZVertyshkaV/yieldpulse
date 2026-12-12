// Зашифрованное хранилище токена.
//
// Зачем: expo-secure-store на Android шифрует данные ключом из Keystore,
// но приложения с root или отладкой через adb могут прочитать хранилище.
// Поэтому токен шифруем САМИ ключом, которого на диске нет.
//
// Схема:
//  1. Пользователь задаёт PIN (6 цифр) или подтверждает биометрию.
//  2. Из PIN выводим ключ через PBKDF2-SHA256, 150 000 итераций, соль случайная.
//  3. Ключ шифрует токен через AES-256-GCM (аутентифицированное шифрование —
//     подмена байтов тоже обнаружится).
//  4. На диск кладём только соль, вектор и шифротекст. Без PIN это мусор.
//
// Биометрия не заменяет PIN: она только разрешает доступ к уже разблокированному
// в этой сессии ключу. Если биометрия недоступна — работает PIN.
//
// Реализация на чистом JS (AES на react-native — через expo-crypto только хеши,
// поэтому AES берём из JS-библиотеки @noble/ciphers, она без нативных модулей).

import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { gcm } from '@noble/ciphers/aes.js';
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes, utf8ToBytes, bytesToUtf8 } from '@noble/ciphers/utils.js';

const VAULT_KEY = 'token_vault_v1';
const BIOMETRIC_FLAG = 'biometric_enabled';

/** Соль и вектор — не секрет, но должны быть случайными */
const SALT_LEN = 16;
const IV_LEN = 12;
const ITERATIONS = 150_000;

export type Vault = {
  v: 1;
  salt: string; // hex
  iv: string; // hex
  ct: string; // hex
  /** Сколько итераций — чтобы можно было поднять в будущем без поломки старых данных */
  it: number;
};

/** Ключ в памяти: пока он есть, токен можно расшифровать без PIN */
let sessionKey: Uint8Array | null = null;

const randomBytes = (n: number): Uint8Array => {
  const out = new Uint8Array(n);
  Crypto.getRandomValues(out);
  return out;
};

/** Вывести ключ из PIN. Тяжело специально: 150 000 итераций. */
const deriveKey = async (pin: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> =>
  pbkdf2Async(sha256, utf8ToBytes(pin), salt, { c: iterations, dkLen: 32 });

const toB64 = (u: Uint8Array): string => bytesToHex(u);

/** Зашифровать токен и положить на диск. Ключ остаётся в памяти до перезапуска. */
export const sealToken = async (token: string, pin: string): Promise<void> => {
  const salt = randomBytes(SALT_LEN);
  const iv = randomBytes(IV_LEN);
  const key = await deriveKey(pin, salt, ITERATIONS);
  const ct = gcm(key, iv).encrypt(utf8ToBytes(token));
  const vault: Vault = {
    v: 1,
    salt: toB64(salt),
    iv: toB64(iv),
    ct: toB64(ct),
    it: ITERATIONS,
  };
  await SecureStore.setItemAsync(VAULT_KEY, JSON.stringify(vault), { keychainService: VAULT_KEY });
  sessionKey = key;
};

/** Есть ли что расшифровывать */
export const hasVault = async (): Promise<boolean> => {
  try {
    return (await SecureStore.getItemAsync(VAULT_KEY, { keychainService: VAULT_KEY })) !== null;
  } catch {
    return false;
  }
};

/** Расшифровать токен по PIN. Неверный PIN — ошибка, ключ не запоминается. */
export const openToken = async (pin: string): Promise<string> => {
  const raw = await SecureStore.getItemAsync(VAULT_KEY, { keychainService: VAULT_KEY });
  if (!raw) throw new Error('VaultEmpty');
  const vault = JSON.parse(raw) as Vault;
  const salt = hexToBytes(vault.salt);
  const key = await deriveKey(pin, salt, vault.it ?? ITERATIONS);
  const plain = gcm(key, hexToBytes(vault.iv)).decrypt(hexToBytes(vault.ct));
  sessionKey = key;
  return bytesToUtf8(plain);
};

/** Расшифровать токен ключом из памяти (после биометрии) */
export const openWithSession = async (): Promise<string | null> => {
  if (!sessionKey) return null;
  try {
    const raw = await SecureStore.getItemAsync(VAULT_KEY, { keychainService: VAULT_KEY });
    if (!raw) return null;
    const vault = JSON.parse(raw) as Vault;
    const plain = gcm(sessionKey, hexToBytes(vault.iv)).decrypt(hexToBytes(vault.ct));
    return bytesToUtf8(plain);
  } catch {
    // Ключ не подошёл (PIN сменили или данные повреждены) — просим PIN заново
    sessionKey = null;
    return null;
  }
};

export const lockSession = (): void => {
  sessionKey = null;
};

export const isUnlocked = (): boolean => sessionKey !== null;

/** Сменить PIN: старый проверяется расшифровкой, новый шифрует заново */
export const changePin = async (oldPin: string, newPin: string): Promise<void> => {
  const token = await openToken(oldPin);
  await sealToken(token, newPin);
};

/** Удалить хранилище (сброс токена) */
export const wipeVault = async (): Promise<void> => {
  sessionKey = null;
  await SecureStore.deleteItemAsync(VAULT_KEY, { keychainService: VAULT_KEY });
  await SecureStore.deleteItemAsync(BIOMETRIC_FLAG, { keychainService: BIOMETRIC_FLAG });
};

/** Разрешена ли биометрия для быстрого входа */
export const isBiometricEnabled = async (): Promise<boolean> => {
  try {
    return (await SecureStore.getItemAsync(BIOMETRIC_FLAG, { keychainService: BIOMETRIC_FLAG })) === '1';
  } catch {
    return false;
  }
};

export const setBiometricEnabled = (on: boolean): Promise<void> =>
  SecureStore.setItemAsync(BIOMETRIC_FLAG, on ? '1' : '0', { keychainService: BIOMETRIC_FLAG });

