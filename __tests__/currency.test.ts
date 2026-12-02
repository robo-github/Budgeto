import {
  formatCompactCurrency,
  formatCurrency,
  formatIndianIntegerString,
  paiseToRupees,
  parseRupeeInputToPaise,
  rupeesToPaise,
} from '@/lib/formatters/currency';

describe('Indian currency formatting and paise math', () => {
  test('formats Indian grouping accurately across magnitudes', () => {
    expect(formatIndianIntegerString('0')).toBe('0');
    expect(formatIndianIntegerString('500')).toBe('500');
    expect(formatIndianIntegerString('15000')).toBe('15,000');
    expect(formatIndianIntegerString('150000')).toBe('1,50,000');
    expect(formatIndianIntegerString('12500000')).toBe('1,25,00,000');
  });

  test('formats paise into INR string without floating point drift', () => {
    expect(formatCurrency(0)).toBe('₹0');
    expect(formatCurrency(1_500_000)).toBe('₹15,000');
    expect(formatCurrency(15_000_000)).toBe('₹1,50,000');
    expect(formatCurrency(15_000_050)).toBe('₹1,50,000.50');
    expect(formatCurrency(15_000_005)).toBe('₹1,50,000.05');
    expect(formatCurrency(-250_000)).toBe('-₹2,500');
    expect(formatCurrency(250_000, { showPlusSign: true })).toBe('+₹2,500');
    expect(formatCurrency(50_000, { alwaysShowDecimals: true })).toBe('₹500.00');
  });

  test('formats compact INR values', () => {
    expect(formatCompactCurrency(50_000)).toBe('₹500');
    expect(formatCompactCurrency(1_500_000)).toBe('₹15K');
    expect(formatCompactCurrency(15_000_000)).toBe('₹1.5L');
    expect(formatCompactCurrency(1_250_000_000)).toBe('₹1.25Cr');
    expect(formatCompactCurrency(-1_500_000)).toBe('-₹15K');
  });

  test('converts between rupees and paise cleanly', () => {
    expect(rupeesToPaise(15000)).toBe(1_500_000);
    expect(rupeesToPaise(19.99)).toBe(1999);
    expect(rupeesToPaise(0.1 + 0.2)).toBe(30);
    expect(paiseToRupees(1_500_050)).toBe(15000.5);
  });

  test('parses user rupee inputs with strict validation', () => {
    expect(parseRupeeInputToPaise('15,000')).toBe(1_500_000);
    expect(parseRupeeInputToPaise('₹1,50,000.75')).toBe(15_000_075);
    expect(parseRupeeInputToPaise('100.5')).toBe(10_050);
    expect(parseRupeeInputToPaise('0')).toBeNull();
    expect(parseRupeeInputToPaise('0', { allowZero: true })).toBe(0);
    expect(parseRupeeInputToPaise('-500')).toBeNull();
    expect(parseRupeeInputToPaise('10.123')).toBeNull();
    expect(parseRupeeInputToPaise('abc')).toBeNull();
  });
});

