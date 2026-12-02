export interface ThemeColors {
  primary: string;
  primaryGradientStart: string;
  primaryGradientEnd: string;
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
  tabBarBackground: string;
  skeletonBase: string;
  skeletonHighlight: string;
}

export const palette = {
  primary: '#5B4BFF',
  primaryGradientStart: '#5B4BFF',
  primaryGradientEnd: '#8A7BFF',
  emis: '#6366F1',
  needs: '#3B82F6',
  wants: '#F59E0B',
  savings: '#10B981',
  trading: '#EC4899',
  danger: '#EF4444',
  warning: '#F59E0B',
  success: '#10B981',
  white: '#FFFFFF',
} as const;

export const lightColors: ThemeColors = {
  ...palette,
  primarySoft: '#EEF0FF',
  emisSoft: '#EEF2FF',
  needsSoft: '#EFF6FF',
  wantsSoft: '#FFFBEB',
  savingsSoft: '#ECFDF5',
  tradingSoft: '#FDF2F8',
  dangerSoft: '#FEF2F2',
  warningSoft: '#FFFBEB',
  successSoft: '#ECFDF5',
  background: '#F7F8FC',
  card: '#FFFFFF',
  surfaceElevated: '#F0F2F8',
  text: '#111827',
  muted: '#6B7280',
  border: '#E5E7EB',
  overlay: 'rgba(17, 24, 39, 0.45)',
  tabBarBackground: '#FFFFFF',
  skeletonBase: '#E5E7EB',
  skeletonHighlight: '#F3F4F6',
};

export const darkColors: ThemeColors = {
  ...palette,
  primarySoft: '#1E1B4B',
  emisSoft: '#1E1B4B',
  needsSoft: '#172554',
  wantsSoft: '#451A03',
  savingsSoft: '#064E3B',
  tradingSoft: '#500724',
  dangerSoft: '#450A0A',
  warningSoft: '#451A03',
  successSoft: '#064E3B',
  background: '#0B0D17',
  card: '#151827',
  surfaceElevated: '#1E2338',
  text: '#F3F4F6',
  muted: '#9CA3AF',
  border: '#24293E',
  overlay: 'rgba(0, 0, 0, 0.65)',
  tabBarBackground: '#151827',
  skeletonBase: '#1F2437',
  skeletonHighlight: '#2B314A',
};
