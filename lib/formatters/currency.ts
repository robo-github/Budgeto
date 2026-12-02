import { CurrencyCode, CurrencyConfig } from '@/types';

export const CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
  INR: {
    code: 'INR',
    symbol: '₹',
    locale: 'en-IN',
    subunitsPerUnit: 100,
    decimalDigits: 2,
  },
};

export const DEFAULT_CURRENCY: CurrencyCode = 'INR';

export interface FormatCurrencyOptions {
  currency?: CurrencyCode;
  /** Always show .00 even for whole rupee amounts (default: false, shows decimals only when non-zero paise exist) */
  alwaysShowDecimals?: boolean;
  /** Show + sign for positive values */
  showPlusSign?: boolean;
}

/**
 * Formats an integer digit string using the Indian numbering system (xx,xx,xxx).
 */
export function formatIndianIntegerString(digits: string): string {
  const cleaned = digits.replace(/^0+(?=\d)/, '');
  if (cleaned.length <= 3) {
    return cleaned;
  }
  const lastThree = cleaned.slice(-3);
  const rest = cleaned.slice(0, -3);
  const groupedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${groupedRest},${lastThree}`;
}

/**
 * Converts a rupee number or numeric string into integer paise.
 * Throws if input is NaN or infinite. Uses rounding to nearest paisa.
 */
export function rupeesToPaise(rupees: number): number {
  if (!Number.isFinite(rupees)) {
    throw new Error('Amount must be a finite number');
  }
  return Math.round(rupees * 100);
}

/**
 * Converts integer paise to rupees as a number (for chart coordinates / input display only).
 */
export function paiseToRupees(paise: number): number {
  if (!Number.isFinite(paise)) {
    return 0;
  }
  return Math.round(paise) / 100;
}

/**
 * Parses a user-entered rupee string (with optional commas/spaces) into integer paise.
 * Returns null if invalid, negative, zero (when allowZero is false), or has >2 decimal places.
 */
export function parseRupeeInputToPaise(
  raw: string,
  options: { allowZero?: boolean } = {}
): number | null {
  const normalized = raw.replace(/[₹,\s]/g, '').trim();
  if (!normalized) {
    return null;
  }
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return null;
  }
  const [wholePart = '0', fracPart = ''] = normalized.split('.');
  const whole = Number.parseInt(wholePart, 10);
  const paddedFrac = fracPart.padEnd(2, '0');
  const paiseFraction = Number.parseInt(paddedFrac, 10);
  const totalPaise = whole * 100 + paiseFraction;

  if (!Number.isSafeInteger(totalPaise)) {
    return null;
  }
  if (!options.allowZero && totalPaise <= 0) {
    return null;
  }
  return totalPaise;
}

/**
 * Formats integer paise into a localized currency string (e.g., 15000000 -> "₹1,50,000").
 */
export function formatCurrency(
  amountPaise: number,
  options: FormatCurrencyOptions = {}
): string {
  const {
    currency = DEFAULT_CURRENCY,
    alwaysShowDecimals = false,
    showPlusSign = false,
  } = options;

  const config = CURRENCIES[currency];
  const safePaise = Number.isFinite(amountPaise) ? Math.round(amountPaise) : 0;
  const isNegative = safePaise < 0;
  const absPaise = Math.abs(safePaise);

  const wholeUnits = Math.floor(absPaise / config.subunitsPerUnit);
  const remainderPaise = absPaise % config.subunitsPerUnit;

  const formattedWhole = formatIndianIntegerString(String(wholeUnits));
  const shouldShowDecimals = alwaysShowDecimals || remainderPaise > 0;
  const decimalPart = shouldShowDecimals
    ? `.${String(remainderPaise).padStart(config.decimalDigits, '0')}`
    : '';

  const sign = isNegative ? '-' : showPlusSign && safePaise > 0 ? '+' : '';
  return `${sign}${config.symbol}${formattedWhole}${decimalPart}`;
}

/**
 * Formats integer paise in compact Indian notation (K, L, Cr) for dense UI badges/charts.
 */
export function formatCompactCurrency(
  amountPaise: number,
  currency: CurrencyCode = DEFAULT_CURRENCY
): string {
  const config = CURRENCIES[currency];
  const safePaise = Number.isFinite(amountPaise) ? Math.round(amountPaise) : 0;
  const isNegative = safePaise < 0;
  const absRupees = Math.abs(safePaise) / config.subunitsPerUnit;
  const sign = isNegative ? '-' : '';

  if (absRupees >= 10_000_000) {
    const cr = absRupees / 10_000_000;
    return `${sign}${config.symbol}${trimTrailingZeros(cr.toFixed(2))}Cr`;
  }
  if (absRupees >= 100_000) {
    const lakh = absRupees / 100_000;
    return `${sign}${config.symbol}${trimTrailingZeros(lakh.toFixed(2))}L`;
  }
  if (absRupees >= 1_000) {
    const k = absRupees / 1_000;
    return `${sign}${config.symbol}${trimTrailingZeros(k.toFixed(1))}K`;
  }
  return formatCurrency(safePaise, { currency });
}

function trimTrailingZeros(value: string): string {
  return value.replace(/\.0+$|(\.\d*[1-9])0+$/, '$1');
}

