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
  sm: 12,
  chip: 16,
  button: 999,
  card: 24,
  cardLg: 28,
  pill: 999,
} as const;

export const MIN_TOUCH_TARGET = 44;

export const shadows: Record<'card' | 'floating', ViewStyle> = {
  card: {
    shadowColor: '#060611',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.05,
    shadowRadius: 18,
    elevation: 3,
  },
  floating: {
    shadowColor: '#383BFF',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.28,
    shadowRadius: 22,
    elevation: 10,
  },
};
