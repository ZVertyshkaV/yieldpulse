// Кросс-версионный «жидкое стекло» для Expo/RN.
//
// Android 13+  — нативный AGSL RuntimeShader (модуль modules/liquid-glass):
//               оттенок, диагональный блик, хроматическая дисперсия, светлая кромка.
// Android 12  — expo-blur (Dimezis BlurView) + слой Material You оттенка.
// Android 24–30 — без размытия: полупрозрачная заливка + градиент, чтобы не было лагов.
// iOS          — expo-blur (нативный UIBlurEffect).
//
// Компонент можно использовать и вне темы «стекло»: тогда он просто рисует
// обычную карточку с цветом fallbackColor, не создавая ни blur, ни shader.
import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';

import { C, withAlpha } from '../../theme';
import { useGlass } from './GlassContext';
import { androidApi, NativeLiquidGlassView, supportsAgsLiquidGlass } from './native';

export type LiquidGlassProps = {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  /** Насыщенность стекла, 0..1. Влияет на прозрачность и яркость блика. */
  intensity?: number;
  /** Радиус скругления; применяется и к нативной подложке, и к обрезке контента. */
  borderRadius?: number;
  /**
   * Цвет обычной карточки и «страховка» на старых Android.
   * Если не задан — используется C.card из текущей темы.
   */
  fallbackColor?: string;
  /** Оттенок стекла. По умолчанию — accentContainer Material You или C.accent. */
  tintColor?: string;
  /** Цвет блика/кромки. По умолчанию белый. */
  highlightColor?: string;
  /** Цвет рамки; по умолчанию полупрозрачная светлая кромка. */
  borderColor?: string;
  borderWidth?: number;
  /** Сила blur для fallback, 0..100 (как intensity у expo-blur). */
  blurAmount?: number;
  /** Тинт blur на iOS. */
  blurTint?: 'light' | 'dark' | 'default';
  /** Хроматическая дисперсия, 0..1. Работает только на AGSL-пути. */
  chromatic?: number;
  /** Принудительно отключить нативный шейдер (полезно для отладки). */
  enableNative?: boolean;
  pointerEvents?: ViewProps['pointerEvents'];
};

const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

// #RGB / #RRGGBB -> [r, g, b] 0..1. Невалидный цвет заменяем тёплым нейтральным,
// а не синим: синяя подложка давала холодный оттенок на всех карточках сразу.
export const hexToRgb = (hex: string): [number, number, number] => {
  const raw = (hex || '').replace('#', '').trim();
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
  const n = parseInt(full.slice(0, 6), 16);
  if (!Number.isFinite(n) || full.length < 6) return [0.72, 0.71, 0.68];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

export const LiquidGlass: React.FC<LiquidGlassProps> = ({
  children,
  style,
  contentStyle,
  intensity = 0.62,
  borderRadius = 20,
  fallbackColor,
  tintColor,
  highlightColor,
  borderColor,
  borderWidth = 1,
  blurAmount = 34,
  blurTint = 'default',
  chromatic = 0.28,
  enableNative = true,
  pointerEvents,
}) => {
  const glass = useGlass();
  const radius = Math.max(0, borderRadius);
  const tint = tintColor ?? glass.tint ?? C.accent;
  const highlight = highlightColor ?? glass.highlight ?? '#FFFFFF';
  const edge = borderColor ?? withAlpha(highlight, glass.enabled ? 0.24 : 0.0);

  // BlurView ищет BlurTargetView по node handle в момент mount. Даём подложке
  // смонтироваться и только потом показываем blur — иначе на Android он молча
  // откатится в «none» и blur не появится.
  const [targetReady, setTargetReady] = useState(false);
  useEffect(() => {
    if (!glass.enabled) {
      setTargetReady(false);
      return;
    }
    const id = setTimeout(() => setTargetReady(Boolean(glass.target?.current)), 0);
    return () => clearTimeout(id);
  }, [glass.enabled, glass.target]);

  if (!glass.enabled) {
    return (
      <View
        pointerEvents={pointerEvents}
        style={[
          styles.base,
          {
            borderRadius: radius,
            backgroundColor: fallbackColor ?? C.card,
            borderColor: borderColor ?? C.line,
            borderWidth,
          },
          style,
        ]}
      >
        {contentStyle ? <View style={contentStyle}>{children}</View> : children}
      </View>
    );
  }

  const useNative = enableNative && supportsAgsLiquidGlass();
  // Нативный AGSL-шейдер — это НЕ размытие, а цветной градиент с рамкой:
  // фон под карточкой он не трогает, поэтому карточка читается как ровная
  // мутная плашка. Настоящее размытие даёт только BlurView, и он нужен
  // всегда, когда подложка доступна. Раньше здесь стояло `!useNative`,
  // из-за чего на Android 13+ размытия не было вообще.
  const useAndroidBlur = Platform.OS === 'android' && androidApi() >= 31 && Boolean(glass.target) && targetReady;
  const useIosBlur = Platform.OS === 'ios' && !useNative;

  return (
    <View
      pointerEvents={pointerEvents}
      style={[
        styles.base,
        {
          borderRadius: radius,
          // Заливка тоньше: чем плотнее цвет, тем меньше видно размытие под ним
        style,
        {
          borderRadius: radius,
          // Surface tint is applied after caller styles so a legacy card style
          // cannot accidentally make the glass fully opaque.
          backgroundColor: fallbackColor ?? withAlpha(tint, 0.045),
          borderColor: edge,
          borderWidth,
        },
      ]}
    >
      {useNative && NativeLiquidGlassView ? (
        <>
          {/* First blur the content behind the surface, then draw the native rim
              and light streak above it. This keeps the refraction cue visible. */}
          {useAndroidBlur && (
            <BlurView
              pointerEvents="none"
              style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
              intensity={blurAmount}
              tint={blurTint}
              blurTarget={glass.target ?? undefined}
              blurMethod="dimezisBlurView"
            />
          )}
          <NativeLiquidGlassView
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
            intensity={clamp01(intensity)}
            radius={radius}
            chromatic={clamp01(chromatic)}
            tint={hexToRgb(tint)}
            highlight={hexToRgb(highlight)}
          />
        </>
      ) : (
        <>
          {(useAndroidBlur || useIosBlur) && (
            <BlurView
              pointerEvents="none"
              style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
              blurMethod="dimezisBlurViewSdk31Plus"
              blurTarget={glass.target ?? undefined}
              blurReductionFactor={3}
              tint={blurTint}
              intensity={blurAmount}
            />
          )}
          <LinearGradient
            pointerEvents="none"
            colors={[
              // Белёсая дымка сверху делала серый текст нечитаемым: градиент
              // теперь тёмный и почти ровный, блик остался только на кромке.
              withAlpha(tint, 0.16 + 0.1 * clamp01(intensity)),
              withAlpha(tint, 0.1),
              withAlpha(tint, 0.06),
            ]}
            locations={[0, 0.46, 1]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          {/* Тонкий верхний блик: имитирует отражение на кромке стекла */}
          <View
            pointerEvents="none"
            style={[styles.topSheen, { backgroundColor: withAlpha(highlight, 0.065) }]}
          />
        </>
      )}

      {contentStyle ? <View style={contentStyle}>{children}</View> : children}
    </View>
  );
};

const styles = StyleSheet.create({
  base: {
    overflow: 'hidden',
    borderWidth: 1,
  },
  topSheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1.5,
  },
});

export default LiquidGlass;
