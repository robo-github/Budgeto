import { ViewStyle } from 'react-native';

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radii = {
  sm: 10,
  chip: 12,
  button: 16,
  card: 22,
  cardLg: 24,
  pill: 999,
} as const;

export const MIN_TOUCH_TARGET = 44;

export const shadows: Record<'card' | 'floating', ViewStyle> = {
  card: {
    shadowColor: '#0B0D17',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 3,
  },
  floating: {
    shadowColor: '#5B4BFF',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.24,
    shadowRadius: 20,
    elevation: 8,
  },
};

