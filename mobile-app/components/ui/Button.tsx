/**
 * Button — Primary design system component (v2)
 *
 * Design System Rules:
 *  - Primary: Pill-shaped, signature gradient (secondary → secondaryContainer at 135°)
 *  - Secondary: Pill-shaped, surface-container-high background, on_surface text. No border.
 *  - Tertiary: Text-only using secondary color, slight background tint on hover.
 *  - Danger: Error container background, error text.
 *
 * v2 additions:
 *  - Spring press animation (scale 0.97) for tactile feedback
 *  - All buttons use Animated.View for smooth press
 */
import React, { useRef } from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ActivityIndicator,
  ViewStyle,
  View,
  Animated,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { palette, typography, radius, spacing, shadows } from '../../lib/theme';

type ButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'danger';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  fullWidth?: boolean;
  style?: ViewStyle;
}

export default function Button({
  title,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  icon,
  fullWidth = false,
  style,
}: ButtonProps) {
  const isDisabled = disabled || loading;
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const onPressIn = () => {
    Animated.spring(scaleAnim, {
      toValue: 0.97,
      useNativeDriver: true,
      speed: 50,
      bounciness: 4,
    }).start();
  };

  const onPressOut = () => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
      speed: 30,
      bounciness: 6,
    }).start();
  };

  if (variant === 'primary') {
    return (
      <Animated.View style={[
        fullWidth && styles.fullWidth,
        style,
        { transform: [{ scale: scaleAnim }] },
      ]}>
        <TouchableOpacity
          onPress={onPress}
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          disabled={isDisabled}
          activeOpacity={0.9}
        >
          <LinearGradient
            colors={isDisabled ? ['#94a3b8', '#b0b8c4'] : ['#0051d5', '#316bf3']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.primaryBtn, shadows.ambient]}
          >
            {loading ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <View style={styles.btnContent}>
                {icon && <View style={styles.iconContainer}>{icon}</View>}
                <Text style={styles.primaryText}>{title}</Text>
              </View>
            )}
          </LinearGradient>
        </TouchableOpacity>
      </Animated.View>
    );
  }

  const variantStyles = getVariantStyles(variant);

  return (
    <Animated.View style={[{ transform: [{ scale: scaleAnim }] }, fullWidth && styles.fullWidth, style]}>
      <TouchableOpacity
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        disabled={isDisabled}
        activeOpacity={0.7}
        style={[
          styles.base,
          variantStyles.container,
          isDisabled && styles.disabled,
        ]}
      >
        {loading ? (
          <ActivityIndicator color={variantStyles.textColor} size="small" />
        ) : (
          <View style={styles.btnContent}>
            {icon && <View style={styles.iconContainer}>{icon}</View>}
            <Text style={[styles.text, { color: variantStyles.textColor }]}>{title}</Text>
          </View>
        )}
      </TouchableOpacity>
    </Animated.View>
  );
}

function getVariantStyles(variant: ButtonVariant) {
  switch (variant) {
    case 'secondary':
      return {
        container: { backgroundColor: palette.surfaceContainerHigh } as ViewStyle,
        textColor: palette.onSurface,
      };
    case 'tertiary':
      return {
        container: { backgroundColor: 'transparent', paddingHorizontal: spacing.md } as ViewStyle,
        textColor: palette.secondary,
      };
    case 'danger':
      return {
        container: { backgroundColor: palette.errorContainer } as ViewStyle,
        textColor: palette.error,
      };
    default:
      return {
        container: {} as ViewStyle,
        textColor: palette.onSurface,
      };
  }
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.full,
    paddingVertical: spacing.md + 2,
    paddingHorizontal: spacing.xxl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtn: {
    borderRadius: radius.full,
    paddingVertical: spacing.md + 4,
    paddingHorizontal: spacing.xxl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  iconContainer: {
    marginRight: 2,
  },
  primaryText: {
    ...typography.labelLg,
    color: '#ffffff',
    fontWeight: '600',
  },
  text: {
    ...typography.labelLg,
    fontWeight: '600',
  },
  disabled: {
    opacity: 0.5,
  },
  fullWidth: {
    width: '100%',
  },
});
