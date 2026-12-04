import { buildMarketTickerItems } from '../lib/api/marketTicker';

describe('LiveMarketTicker formatting', () => {
  it('builds formatted Metals and Twelve Data items when live', () => {
    const items = buildMarketTickerItems(
      {
        status: 'live',
        gold24kPer10gInr: 111_643,
        gold22kPer10gInr: 102_339,
        silverPerKgInr: 136_832,
        asOfIso: '2026-12-04T06:00:00Z',
        disclaimer: 'Estimates',
      },
      {
        status: 'live',
        items: [
          {
            symbol: 'INDY',
            name: 'iShares India 50 ETF',
            price: 47.01,
            change: 0.42,
            percentChange: 0.9,
          },
          {
            symbol: 'USD/INR',
            name: 'US Dollar / Indian Rupee',
            price: 92.88,
            change: -0.05,
            percentChange: -0.05,
          },
        ],
        asOfIso: '2026-12-04T06:00:00Z',
        disclaimer: 'Estimates',
      }
    );

    expect(items).toHaveLength(5);
    expect(items[0]).toMatchObject({
      label: 'GOLD 24K/10g',
      priceText: '₹1,11,643',
      tone: 'gold',
    });
    expect(items[3]).toMatchObject({
      label: 'NIFTY 50 ETF',
      priceText: '$47.01',
      deltaText: '▲ +0.90%',
      tone: 'up',
    });
    expect(items[4]).toMatchObject({
      label: 'USD/INR',
      priceText: '₹92.88',
      deltaText: '▼ -0.05%',
      tone: 'down',
    });
  });

  it('returns empty array when feeds are unconfigured or missing', () => {
    expect(buildMarketTickerItems(null, null)).toEqual([]);
    expect(
      buildMarketTickerItems(
        {
          status: 'unconfigured',
          gold24kPer10gInr: null,
          gold22kPer10gInr: null,
          silverPerKgInr: null,
          asOfIso: '2026-12-04T06:00:00Z',
          disclaimer: 'Estimates',
        },
        {
          status: 'error',
          items: [],
          asOfIso: '2026-12-04T06:00:00Z',
          disclaimer: 'Estimates',
        }
      )
    ).toEqual([]);
  });
});
