// Мост к локальному Expo-модулю `modules/liquid-glass`.
//
// Важно: модуль опционален. В Expo Go или в сборке без prebuild его нет —
// приложение обязано продолжить работу на обычном fallback (expo-blur),
// поэтому мы не используем requireNativeView напрямую без проверки.
import { requireNativeView, requireOptionalNativeModule } from 'expo';
import { Platform, type ViewProps } from 'react-native';
import type { ComponentType } from 'react';

export type MaterialYouPayload = {
  available: boolean;
  dark: boolean;
  accent: string;
  accentContainer: string;
  accent2: string;
  neutral: string;
  onAccent: string;
};

type LiquidGlassModuleType = {
  getMaterialYouColors(): Promise<MaterialYouPayload>;
};

export const LiquidGlassModule: LiquidGlassModuleType | null = (() => {
  try {
    return requireOptionalNativeModule<LiquidGlassModuleType>('LiquidGlass');
  } catch {
    return null;
  }
})();

export const androidApi = (): number => {
  if (Platform.OS !== 'android') return 0;
  const v = Platform.Version;
  return typeof v === 'number' ? v : parseInt(String(v), 10) || 0;
};

export type NativeLiquidGlassProps = ViewProps & {
  intensity?: number;
  radius?: number;
  chromatic?: number;
  // Цвета передаём как [r, g, b] в диапазоне 0..1: так не зависим от формата
  // color-пропсов и одинаково работает на всех версиях Expo Modules.
  tint?: number[];
  highlight?: number[];
};

// Нативный view регистрируем только на Android 13+: на старых версиях
// не грузим класс с AGSL-полями вообще.
export const NativeLiquidGlassView: ComponentType<NativeLiquidGlassProps> | null = (() => {
  if (!LiquidGlassModule || Platform.OS !== 'android' || androidApi() < 33) return null;
  try {
    return requireNativeView<NativeLiquidGlassProps>('LiquidGlass', 'LiquidGlassView');
  } catch {
    return null;
  }
})();

// AGSL RuntimeShader доступен с Android 13 (API 33). Ниже — только expo-blur
// и полупрозрачные слои, без шейдера и без риска падения на старых GPU.
export const supportsAgsLiquidGlass = (): boolean =>
  Platform.OS === 'android' && androidApi() >= 33 && NativeLiquidGlassView !== null;
