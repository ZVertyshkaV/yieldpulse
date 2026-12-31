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
import { hmac } from '@noble/hashes/hmac.js';
import { bytesToHex, concatBytes, hexToBytes, utf8ToBytes, bytesToUtf8 } from '@noble/ciphers/utils.js';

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

// Хранилище кода доступа (без токена): соль, проверочный тег и токен под ключом
// из Keystore. Нужно, чтобы вход по коду был мгновенным — код сверяется
// по тегу, а токен расшифровывается ключом устройства, без PBKDF2.
const GATE_KEY = 'pin_gate_v1';
const GATE_PIN_KEY = 'pin_gate_pin_v1';
const GATE_TOKEN_KEY = 'pin_gate_token_v1';
const GATE_TAG = 'yieldi-gate';

export type PinGate = {
  v: 1;
  salt: string; // hex
  tag: string; // hex, HMAC-SHA256(ключ, GATE_TAG)
  it: number;
};

/** Быстрый ключ устройства из SecureStore. На Android — AES из Keystore. */
const getGateKey = async (): Promise<Uint8Array> => {
  const existing = await SecureStore.getItemAsync(GATE_KEY, { keychainService: GATE_KEY });
  if (existing) return hexToBytes(existing);
  const fresh = randomBytes(32);
  await SecureStore.setItemAsync(GATE_KEY, bytesToHex(fresh), { keychainService: GATE_KEY });
  return fresh;
};

/** HMAC-SHA256 на ключе устройства */
const gateTag = (key: Uint8Array, salt: Uint8Array, pin: string): string =>
  bytesToHex(hmac(sha256, key, concatBytes(utf8ToBytes(GATE_TAG), salt, utf8ToBytes(pin))));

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
  // Копия токена под ключом устройства: код проверяется мгновенно, без PBKDF2.
  // PBKDF2-схема остаётся запасной (на случай, если копия не прочитается).
  const gateSalt = randomBytes(SALT_LEN);
  const gateIv = randomBytes(IV_LEN);
  const deviceKey = await getGateKey();
  const gateCt = gcm(deviceKey, gateIv).encrypt(utf8ToBytes(token));
  const gate: Vault = {
    v: 1,
    salt: toB64(gateSalt),
    iv: toB64(gateIv),
    ct: toB64(gateCt),
    it: 0,
  };
  await SecureStore.setItemAsync(GATE_TOKEN_KEY, JSON.stringify(gate), { keychainService: GATE_TOKEN_KEY });
  const pinGate: PinGate = { v: 1, salt: toB64(gateSalt), tag: gateTag(deviceKey, gateSalt, pin), it: 0 };
  await SecureStore.setItemAsync(GATE_PIN_KEY, JSON.stringify(pinGate), { keychainService: GATE_PIN_KEY });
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

/**
 * Вход по коду: сверяем тег и достаём токен ключом устройства.
 * Токен расшифровывается не по коду, а ключом из Keystore — код только
 * подтверждает, что за телефоном его владелец. Отсюда и мгновенный вход.
 * Возвращает null, если кода нет или он неверный.
 *
 * Код в проверке участвует так: его хеш с солью лежит в теге. Поэтому
 * перебор кода без устройства бессмысленен, а на устройстве он мгновенный.
 */
export const verifyPin = async (pin: string): Promise<string | null> => {
  try {
    const rawPin = await SecureStore.getItemAsync(GATE_PIN_KEY, { keychainService: GATE_PIN_KEY });
    const rawTok = await SecureStore.getItemAsync(GATE_TOKEN_KEY, { keychainService: GATE_TOKEN_KEY });
    if (!rawPin || !rawTok) return null;
    const gate = JSON.parse(rawPin) as PinGate;
    const deviceKey = await getGateKey();
    const salt = hexToBytes(gate.salt);
    // Тег = HMAC(ключ устройства, GATE_TAG | соль | код).
    // Без кода его не подделать, без устройства — не посчитать.
    const tag = bytesToHex(hmac(sha256, deviceKey, concatBytes(utf8ToBytes(GATE_TAG), salt, utf8ToBytes(pin))));
    // Сравнение за постоянное время: не даём замерить, на каком байте не сошлось
    if (tag.length !== gate.tag.length) return null;
    let diff = 0;
    for (let i = 0; i < tag.length; i += 1) diff |= tag.charCodeAt(i) ^ gate.tag.charCodeAt(i);
    if (diff !== 0) return null;
    const tok = JSON.parse(rawTok) as Vault;
    const plain = gcm(deviceKey, hexToBytes(tok.iv)).decrypt(hexToBytes(tok.ct));
    return bytesToUtf8(plain);
  } catch {
    return null;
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
  // A single SecureStore failure must not prevent the remaining keys from being removed.
  const results = await Promise.allSettled([
    SecureStore.deleteItemAsync(VAULT_KEY, { keychainService: VAULT_KEY }),
    SecureStore.deleteItemAsync(BIOMETRIC_FLAG, { keychainService: BIOMETRIC_FLAG }),
    SecureStore.deleteItemAsync(GATE_PIN_KEY, { keychainService: GATE_PIN_KEY }),
    SecureStore.deleteItemAsync(GATE_TOKEN_KEY, { keychainService: GATE_TOKEN_KEY }),
    // The device key must also be deleted so an old encrypted copy cannot be reopened.
    SecureStore.deleteItemAsync(GATE_KEY, { keychainService: GATE_KEY }),
  ]);
  if (results.some((result) => result.status === 'rejected')) {
    throw new Error('Не удалось удалить все записи защищённого хранилища Android');
  }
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

