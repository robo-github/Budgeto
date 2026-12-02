import { TextStyle } from 'react-native';

export const fontFamilies = {
  displayMedium: 'Outfit_500Medium',
  displaySemibold: 'Outfit_600SemiBold',
  displayBold: 'Outfit_700Bold',
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  interRegular: 'Inter_400Regular',
  interMedium: 'Inter_500Medium',
  interSemibold: 'Inter_600SemiBold',
  interBold: 'Inter_700Bold',
} as const;

export const tabularNumsStyle: TextStyle = {
  fontVariant: ['tabular-nums'],
};

export const typography = {
  display: {
    fontFamily: fontFamilies.displayBold,
    fontSize: 38,
    lineHeight: 46,
    letterSpacing: -1.1,
  } satisfies TextStyle,
  title: {
    fontFamily: fontFamilies.displaySemibold,
    fontSize: 25,
    lineHeight: 32,
    letterSpacing: -0.6,
  } satisfies TextStyle,
  heading: {
    fontFamily: fontFamilies.displaySemibold,
    fontSize: 19,
    lineHeight: 26,
    letterSpacing: -0.35,
  } satisfies TextStyle,
  body: {
    fontFamily: fontFamilies.regular,
    fontSize: 15,
    lineHeight: 22,
  } satisfies TextStyle,
  bodyMedium: {
    fontFamily: fontFamilies.medium,
    fontSize: 15,
    lineHeight: 22,
  } satisfies TextStyle,
  bodySemibold: {
    fontFamily: fontFamilies.semibold,
    fontSize: 15,
    lineHeight: 22,
  } satisfies TextStyle,
  caption: {
    fontFamily: fontFamilies.medium,
    fontSize: 12,
    lineHeight: 16,
  } satisfies TextStyle,
} as const;

export type TypographyVariant = keyof typeof typography;

