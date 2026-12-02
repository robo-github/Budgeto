import { palette } from '@/theme/colors';
import { Bucket, Category, SplitRatio } from '@/types';

export interface BudgetPreset {
  id: '50-30-20' | '60-20-20' | '70-20-10';
  label: string;
  description: string;
  ratio: SplitRatio;
}

export const BUDGET_PRESETS: BudgetPreset[] = [
  {
    id: '50-30-20',
    label: '50 / 30 / 20',
    description: 'Balanced classic split for steady savings',
    ratio: { needs: 50, wants: 30, savings: 20 },
  },
  {
    id: '60-20-20',
    label: '60 / 20 / 20',
    description: 'Extra room for higher essential living costs',
    ratio: { needs: 60, wants: 20, savings: 20 },
  },
  {
    id: '70-20-10',
    label: '70 / 20 / 10',
    description: 'Practical when fixed expenses take most income',
    ratio: { needs: 70, wants: 20, savings: 10 },
  },
];

export const DEFAULT_SPLIT_RATIO: SplitRatio = {
  needs: 50,
  wants: 30,
  savings: 20,
};

export const DEFAULT_BUCKETS: Bucket[] = [
  {
    id: 'bucket-emis',
    type: 'emis',
    name: 'EMIs',
    color: palette.emis,
    icon: 'credit-card',
    ratio: 0,
  },
  {
    id: 'bucket-needs',
    type: 'needs',
    name: 'Needs',
    color: palette.needs,
    icon: 'home',
    ratio: 50,
  },
  {
    id: 'bucket-wants',
    type: 'wants',
    name: 'Wants',
    color: palette.wants,
    icon: 'sparkles',
    ratio: 30,
  },
  {
    id: 'bucket-savings',
    type: 'savings',
    name: 'Savings & Investing',
    color: palette.savings,
    icon: 'piggy-bank',
    ratio: 20,
  },
  {
    id: 'bucket-trading',
    type: 'trading',
    name: 'Trading Capital',
    color: palette.trading,
    icon: 'candlestick-chart',
    ratio: 0,
  },
];

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat-emi-payment', bucketId: 'bucket-emis', name: 'Loan EMI', icon: 'credit-card', isCustom: false },
  { id: 'cat-rent', bucketId: 'bucket-needs', name: 'Rent', icon: 'home', isCustom: false },
  { id: 'cat-food', bucketId: 'bucket-needs', name: 'Food & Groceries', icon: 'utensils', isCustom: false },
  { id: 'cat-transport', bucketId: 'bucket-needs', name: 'Transport & Fuel', icon: 'car', isCustom: false },
  { id: 'cat-bills', bucketId: 'bucket-needs', name: 'Bills & Recharge', icon: 'zap', isCustom: false },
  { id: 'cat-emi', bucketId: 'bucket-needs', name: 'EMI & Loans', icon: 'landmark', isCustom: false },
  { id: 'cat-health', bucketId: 'bucket-needs', name: 'Health', icon: 'heart-pulse', isCustom: false },
  { id: 'cat-shopping', bucketId: 'bucket-wants', name: 'Shopping', icon: 'shopping-bag', isCustom: false },
  { id: 'cat-dining', bucketId: 'bucket-wants', name: 'Dining Out', icon: 'coffee', isCustom: false },
  { id: 'cat-entertainment', bucketId: 'bucket-wants', name: 'Entertainment', icon: 'film', isCustom: false },
  { id: 'cat-travel', bucketId: 'bucket-wants', name: 'Travel', icon: 'plane', isCustom: false },
  { id: 'cat-emergency', bucketId: 'bucket-savings', name: 'Emergency Fund', icon: 'shield-check', isCustom: false },
  { id: 'cat-investing', bucketId: 'bucket-savings', name: 'Investing', icon: 'trending-up', isCustom: false },
  { id: 'cat-goals', bucketId: 'bucket-savings', name: 'Goal Transfer', icon: 'target', isCustom: false },
  { id: 'cat-trading-cap', bucketId: 'bucket-trading', name: 'Trading Margin', icon: 'candlestick-chart', isCustom: false },
];

export const GIG_PLATFORMS = [
  'Swiggy',
  'Zomato',
  'Zepto',
  'Rapido',
  'Other',
] as const;

export const CUSTOM_CATEGORY_ICONS = [
  'home',
  'utensils',
  'car',
  'zap',
  'shopping-bag',
  'coffee',
  'film',
  'plane',
  'heart-pulse',
  'bike',
  'fuel',
  'wallet',
] as const;

export const BUCKET_WARNING_THRESHOLD = 0.8;
export const BUCKET_LIMIT_THRESHOLD = 1.0;
export const HIGH_DEBT_LOAD_THRESHOLD = 0.4;
