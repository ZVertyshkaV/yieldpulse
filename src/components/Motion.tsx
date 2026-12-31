import React, { createContext, useContext, useEffect, useRef, useState, type ComponentProps } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

type MotionPressableProps = Omit<ComponentProps<typeof Pressable>, 'style'> & {
  style?: StyleProp<ViewStyle>;
};

const ReducedMotionContext = createContext(false);

export const useReducedMotion = (): boolean => useContext(ReducedMotionContext);

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Read the OS accessibility preference once for the whole application. */
export const MotionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReduceMotion(enabled);
      })
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  return (
    <ReducedMotionContext.Provider value={reduceMotion}>
      {children}
    </ReducedMotionContext.Provider>
  );
};

/**
 * Shared press feedback for all interactive surfaces.
 * A short spring gives a tactile response without changing hit targets.
 */
export const MotionPressable: React.FC<MotionPressableProps> = ({
  children,
  disabled = false,
  onPressIn,
  onPressOut,
  style,
  ...props
}) => {
  const scale = useRef(new Animated.Value(1)).current;
  const reduceMotion = useContext(ReducedMotionContext);

  const animateTo = (toValue: number) => {
    if (reduceMotion || disabled) {
      scale.setValue(1);
      return;
    }
    Animated.spring(scale, {
      toValue,
      useNativeDriver: true,
      speed: 28,
      bounciness: 2,
    }).start();
  };

  return (
    <AnimatedPressable
      {...props}
      disabled={disabled}
      onPressIn={(event) => {
        animateTo(0.975);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        animateTo(1);
        onPressOut?.(event);
      }}
      style={[
        style,
        { transform: [{ scale }] },
      ]}
    >
      {children}
    </AnimatedPressable>
  );
};

/** A short, low-amplitude entrance transition for the active screen. */
export const ScreenTransition: React.FC<{
  children: React.ReactNode;
  duration?: number;
}> = ({ children, duration = 220 }) => {
  const progress = useRef(new Animated.Value(0)).current;
  const reduceMotion = useContext(ReducedMotionContext);

  useEffect(() => {
    if (reduceMotion) {
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [duration, progress, reduceMotion]);

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [10, 0],
  });

  return (
    <Animated.View
      style={{
        flex: 1,
        opacity: progress,
        transform: [{ translateY }],
      }}
    >
      {children}
    </Animated.View>
  );
};
