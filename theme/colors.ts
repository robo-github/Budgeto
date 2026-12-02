export interface ThemeColors {
  primary: string;
  primaryGradientStart: string;
  primaryGradientMid: string;
  primaryGradientEnd: string;
  heroDeepStart: string;
  heroCobaltMid: string;
  heroVioletEnd: string;
  periwinkle: string;
  lavender: string;
  obsidian: string;
  primarySoft: string;
  emis: string;
  emisSoft: string;
  needs: string;
  needsSoft: string;
  wants: string;
  wantsSoft: string;
  savings: string;
  savingsSoft: string;
  trading: string;
  tradingSoft: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
  success: string;
  successSoft: string;
  background: string;
  card: string;
  surfaceElevated: string;
  text: string;
  muted: string;
  border: string;
  overlay: string;
  white: string;
  glassFill: string;
  glassBorder: string;
  tabBarBackground: string;
  tabBarActiveBg: string;
  tabBarActiveIcon: string;
  skeletonBase: string;
  skeletonHighlight: string;
}

export const palette = {
  primary: '#383BFF',
  primaryGradientStart: '#0B1D6E',
  primaryGradientMid: '#383BFF',
  primaryGradientEnd: '#6729FF',
  heroDeepStart: '#060611',
  heroCobaltMid: '#122B8E',
  heroVioletEnd: '#383BFF',
  periwinkle: '#97B2FF',
  lavender: '#BAAEFF',
  obsidian: '#060611',
  emis: '#6729FF',
  needs: '#383BFF',
  wants: '#F59E0B',
  savings: '#10B981',
  trading: '#97B2FF',
  danger: '#EF4444',
  warning: '#F59E0B',
  success: '#10B981',
  white: '#FFFFFF',
} as const;

export const lightColors: ThemeColors = {
  ...palette,
  primarySoft: '#ECEEFF',
  emisSoft: '#F3EEFF',
  needsSoft: '#ECEEFF',
  wantsSoft: '#FFFBEB',
  savingsSoft: '#ECFDF5',
  tradingSoft: '#EEF3FF',
  dangerSoft: '#FEF2F2',
  warningSoft: '#FFFBEB',
  successSoft: '#ECFDF5',
  background: '#F5F7FB',
  card: '#FFFFFF',
  surfaceElevated: '#EFF2F8',
  text: '#060611',
  muted: '#64748B',
  border: '#E5E8F0',
  overlay: 'rgba(6, 6, 17, 0.55)',
  glassFill: 'rgba(255, 255, 255, 0.14)',
  glassBorder: 'rgba(255, 255, 255, 0.24)',
  tabBarBackground: '#F0F2F7',
  tabBarActiveBg: '#060611',
  tabBarActiveIcon: '#FFFFFF',
  skeletonBase: '#E5E8F0',
  skeletonHighlight: '#F8FAFC',
};

export const darkColors: ThemeColors = {
  ...palette,
  primarySoft: '#161B4D',
  emisSoft: '#23164D',
  needsSoft: '#161B4D',
  wantsSoft: '#451A03',
  savingsSoft: '#064E3B',
  tradingSoft: '#172347',
  dangerSoft: '#450A0A',
  warningSoft: '#451A03',
  successSoft: '#064E3B',
  background: '#060611',
  card: '#101223',
  surfaceElevated: '#181C33',
  text: '#FFFFFF',
  muted: '#94A3B8',
  border: '#202642',
  overlay: 'rgba(0, 0, 0, 0.72)',
  glassFill: 'rgba(255, 255, 255, 0.10)',
  glassBorder: 'rgba(255, 255, 255, 0.18)',
  tabBarBackground: '#131629',
  tabBarActiveBg: '#383BFF',
  tabBarActiveIcon: '#FFFFFF',
  skeletonBase: '#181C33',
  skeletonHighlight: '#242A4A',
};
