import {
  ArrowLeftRight,
  Bike,
  Briefcase,
  CandlestickChart,
  Car,
  Clock,
  Coffee,
  Coins,
  CreditCard,
  Film,
  Fuel,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Landmark,
  Laptop,
  LucideIcon,
  Navigation,
  PiggyBank,
  Plane,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Target,
  TrendingUp,
  Utensils,
  Wallet,
  Zap,
} from 'lucide-react-native';
import React from 'react';

const ICON_MAP: Record<string, LucideIcon> = {
  home: Home,
  sparkles: Sparkles,
  'piggy-bank': PiggyBank,
  utensils: Utensils,
  car: Car,
  zap: Zap,
  landmark: Landmark,
  'heart-pulse': HeartPulse,
  'shopping-bag': ShoppingBag,
  coffee: Coffee,
  film: Film,
  plane: Plane,
  'shield-check': ShieldCheck,
  'trending-up': TrendingUp,
  target: Target,
  wallet: Wallet,
  gift: Gift,
  briefcase: Briefcase,
  'credit-card': CreditCard,
  'candlestick-chart': CandlestickChart,
  bike: Bike,
  fuel: Fuel,
  clock: Clock,
  navigation: Navigation,
  coins: Coins,
  receipt: Receipt,
  'arrow-left-right': ArrowLeftRight,
  laptop: Laptop,
  'graduation-cap': GraduationCap,
  smartphone: Smartphone,
};

export type AppIconName = keyof typeof ICON_MAP;

interface AppIconProps {
  name: string;
  size?: number;
  color?: string;
  strokeWidth?: number;
}

export function AppIcon({
  name,
  size = 20,
  color = '#111827',
  strokeWidth = 2,
}: AppIconProps) {
  const IconComponent = ICON_MAP[name] ?? Wallet;
  return <IconComponent size={size} color={color} strokeWidth={strokeWidth} />;
}
