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
  heroDeepStart: '#060713',
  heroCobaltMid: '#0F1F6B',
  heroVioletEnd: '#2A1D7A',
  primarySoft: '#161B4D',
  emisSoft: '#23164D',
  needsSoft: '#161B4D',
  wantsSoft: '#451A03',
  savingsSoft: '#064E3B',
  tradingSoft: '#172347',
  dangerSoft: '#450A0A',
  warningSoft: '#451A03',
  successSoft: '#064E3B',
  background: '#05050B',
  card: '#0D1020',
  surfaceElevated: '#141932',
  text: '#F8FAFF',
  muted: '#8D99B8',
  border: '#1E2544',
  overlay: 'rgba(0, 0, 0, 0.78)',
  glassFill: 'rgba(18, 22, 46, 0.68)',
  glassBorder: 'rgba(151, 178, 255, 0.16)',
  tabBarBackground: '#0E1226',
  tabBarActiveBg: '#383BFF',
  tabBarActiveIcon: '#FFFFFF',
  skeletonBase: '#141932',
  skeletonHighlight: '#21284D',
};
