import { IndicesQuoteResponse, MetalsQuoteResponse } from './backend';

export interface TickerItem {
  id: string;
  label: string;
  priceText: string;
  deltaText: string | null;
  tone: 'gold' | 'up' | 'down' | 'neutral';
}

const SYMBOL_DISPLAY_LABELS: Record<string, string> = {
  INDY: 'NIFTY 50 ETF',
  INDA: 'INDIA ETF',
  INFY: 'INFOSYS ADR',
  'USD/INR': 'USD/INR',
};

function formatSymbolPrice(symbol: string, price: number): string {
  const isInrQuoted =
    symbol === 'USD/INR' ||
    symbol.endsWith(':NSE') ||
    symbol.endsWith(':BSE');
  const formatted = price.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return isInrQuoted ? `₹${formatted}` : `$${formatted}`;
}

/** Formats live metals and index proxy payloads into scrolling ticker items cleanly. */
export function buildMarketTickerItems(
  metals: MetalsQuoteResponse | null,
  indices: IndicesQuoteResponse | null
): TickerItem[] {
  const items: TickerItem[] = [];

  if (metals?.status === 'live') {
    if (metals.gold24kPer10gInr != null) {
      items.push({
        id: 'metal-gold-24k',
        label: 'GOLD 24K/10g',
        priceText: `₹${metals.gold24kPer10gInr.toLocaleString('en-IN')}`,
        deltaText: null,
        tone: 'gold',
      });
    }
    if (metals.gold22kPer10gInr != null) {
      items.push({
        id: 'metal-gold-22k',
        label: 'GOLD 22K/10g',
        priceText: `₹${metals.gold22kPer10gInr.toLocaleString('en-IN')}`,
        deltaText: null,
        tone: 'gold',
      });
    }
    if (metals.silverPerKgInr != null) {
      items.push({
        id: 'metal-silver-1kg',
        label: 'SILVER/1kg',
        priceText: `₹${metals.silverPerKgInr.toLocaleString('en-IN')}`,
        deltaText: null,
        tone: 'neutral',
      });
    }
  }

  if (indices?.status === 'live') {
    for (const quote of indices.items) {
      const up = quote.change >= 0;
      const arrow = up ? '▲' : '▼';
      const sign = up ? '+' : '';
      items.push({
        id: `idx-${quote.symbol}`,
        label: SYMBOL_DISPLAY_LABELS[quote.symbol] ?? quote.symbol,
        priceText: formatSymbolPrice(quote.symbol, quote.price),
        deltaText: `${arrow} ${sign}${quote.percentChange.toFixed(2)}%`,
        tone: up ? 'up' : 'down',
      });
    }
  }

  return items;
}
