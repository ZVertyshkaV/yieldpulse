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

// Нативный слой блика включаем на Android 13+; настоящий blur отдельно
// обеспечивает expo-blur через общий BlurTargetView.
export const NativeLiquidGlassView: ComponentType<NativeLiquidGlassProps> | null = (() => {
  if (!LiquidGlassModule || Platform.OS !== 'android' || androidApi() < 33) return null;
  try {
    return requireNativeView<NativeLiquidGlassProps>('LiquidGlass', 'LiquidGlassView');
  } catch {
    return null;
  }
})();

// На Android 13+ поверх BlurView добавляется лёгкий нативный блик и кромка.
export const supportsNativeLiquidGlass = (): boolean =>
  Platform.OS === 'android' && androidApi() >= 33 && NativeLiquidGlassView !== null;
