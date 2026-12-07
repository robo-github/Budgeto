import React from 'react';

import { TradingAndPortfolioView } from '@/features/trading';

export default function PortfolioScreen() {
  return <TradingAndPortfolioView initialTab="portfolio" lockToPortfolio />;
}
