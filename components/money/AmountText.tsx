import React, { useEffect, useRef, useState } from 'react';
import { StyleProp, Text, TextStyle } from 'react-native';

import {
  formatCompactCurrency,
  formatCurrency,
  FormatCurrencyOptions,
} from '@/lib/formatters';
import { TypographyVariant, useAppTheme } from '@/theme';

interface AmountTextProps extends FormatCurrencyOptions {
  amountPaise: number;
  variant?: TypographyVariant;
  color?: string;
  decimalColor?: string;
  compact?: boolean;
  animate?: boolean;
  /** Renders ".XX" decimal part in softer translucent opacity like flagship fintech UIs */
  splitDecimals?: boolean;
  durationMs?: number;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}

export function AmountText({
  amountPaise,
  variant = 'heading',
  color,
  decimalColor,
  compact = false,
  animate = false,
  splitDecimals = false,
  durationMs = 450,
  style,
  numberOfLines = 1,
  currency,
  alwaysShowDecimals,
  showPlusSign,
}: AmountTextProps) {
  const { colors, typography, tabularNums, reducedMotion } = useAppTheme();
  const [displayPaise, setDisplayPaise] = useState(amountPaise);
  const previousPaiseRef = useRef(amountPaise);

  useEffect(() => {
    if (!animate || reducedMotion) {
      previousPaiseRef.current = amountPaise;
      return;
    }

    const from = previousPaiseRef.current;
    const to = amountPaise;
    if (from === to) {
      return;
    }

    let rafId = 0;
    const startTime = Date.now();

    const step = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(from + (to - from) * eased);
      setDisplayPaise(current);

      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        previousPaiseRef.current = to;
      }
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      previousPaiseRef.current = to;
    };
  }, [amountPaise, animate, durationMs, reducedMotion]);

  const effectivePaise = !animate || reducedMotion ? amountPaise : displayPaise;

  const formatted = compact
    ? formatCompactCurrency(effectivePaise, currency)
    : formatCurrency(effectivePaise, {
        currency,
        alwaysShowDecimals: splitDecimals ? true : alwaysShowDecimals,
        showPlusSign,
      });

  const mainColor = color ?? colors.text;

  if (splitDecimals && !compact && formatted.includes('.')) {
    const dotIndex = formatted.lastIndexOf('.');
    const wholePart = formatted.slice(0, dotIndex);
    const decimalPart = formatted.slice(dotIndex);

    return (
      <Text
        style={[
          typography[variant],
          tabularNums,
          { color: mainColor },
          style,
        ]}
        numberOfLines={numberOfLines}
        adjustsFontSizeToFit={variant === 'display'}
        minimumFontScale={0.75}
        accessibilityLabel={formatted}
      >
        {wholePart}
        <Text
          style={{
            color: decimalColor ?? mainColor,
            opacity: decimalColor ? 1 : 0.52,
          }}
        >
          {decimalPart}
        </Text>
      </Text>
    );
  }

  return (
    <Text
      style={[
        typography[variant],
        tabularNums,
        { color: mainColor },
        style,
      ]}
      numberOfLines={numberOfLines}
      adjustsFontSizeToFit={variant === 'display'}
      minimumFontScale={0.75}
      accessibilityLabel={formatted}
    >
      {formatted}
    </Text>
  );
}
