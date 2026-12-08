import {
  buildNotionPagePropertiesForTrade,
  diffNotionSyncedTrades,
  extractNotionDatabaseId,
  mapNotionPageToTrade,
  NOTION_VERSION,
  validateBudgetoTradeSchema,
} from '../lib/api/notionTrades';
import { TradeEntry } from '../types';

describe('Notion Trade Journal integration helpers', () => {
  it('targets Notion API version 2025-09-03', () => {
    expect(NOTION_VERSION).toBe('2025-09-03');
  });

  it('validates Budgeto trade columns on a data source schema', () => {
    const validPnl = validateBudgetoTradeSchema({
      Symbol: { id: 'title', name: 'Symbol', type: 'title' },
      'P&L': { id: 'pnl', name: 'P&L', type: 'number' },
      Date: { id: 'dt', name: 'Date', type: 'date' },
    });
    expect(validPnl.valid).toBe(true);
    expect(validPnl.missing).toEqual([]);
    expect(validPnl.detectedColumns).toEqual(['Symbol', 'P&L', 'Date']);

    const validEntryExit = validateBudgetoTradeSchema({
      Ticker: { id: 'title', name: 'Ticker', type: 'title' },
      'Entry Price': { id: 'ep', name: 'Entry Price', type: 'number' },
      'Exit Price': { id: 'xp', name: 'Exit Price', type: 'number' },
    });
    expect(validEntryExit.valid).toBe(true);

    const missingPnl = validateBudgetoTradeSchema({
      Symbol: { id: 'title', name: 'Symbol', type: 'title' },
      Notes: { id: 'notes', name: 'Notes', type: 'rich_text' },
    });
    expect(missingPnl.valid).toBe(false);
    expect(missingPnl.missing.length).toBe(1);

    const missingTitle = validateBudgetoTradeSchema({
      'P&L': { id: 'pnl', name: 'P&L', type: 'number' },
    });
    expect(missingTitle.valid).toBe(false);
  });
  it('extracts and hyphenates Notion database IDs from raw IDs, UUIDs, and URLs', () => {
    const rawHex = '1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d';
    const expectedUuid = '1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d';

    expect(extractNotionDatabaseId(rawHex)).toBe(expectedUuid);
    expect(extractNotionDatabaseId(expectedUuid)).toBe(expectedUuid);
    expect(
      extractNotionDatabaseId(
        `https://www.notion.so/myworkspace/Trade-Journal-${rawHex}?v=99999999999999999999999999999999`
      )
    ).toBe(expectedUuid);
    expect(extractNotionDatabaseId('short-id')).toBeNull();
    expect(extractNotionDatabaseId('')).toBeNull();
  });

  it('maps flexible Notion database rows into Budgeto TradeEntry items', () => {
    const mapped = mapNotionPageToTrade({
      id: 'aaaa1111-bbbb-2222-cccc-333344445555',
      created_time: '2026-12-07T09:30:00.000Z',
      properties: {
        Symbol: { type: 'title', title: [{ plain_text: 'reliance' }] },
        Date: { type: 'date', date: { start: '2026-12-06' } },
        Side: { type: 'select', select: { name: 'Buy' } },
        Instrument: { type: 'select', select: { name: 'Stock' } },
        Tag: { type: 'select', select: { name: 'Swing' } },
        Quantity: { type: 'number', number: 10 },
        'Entry Price': { type: 'number', number: 1200 },
        'Exit Price': { type: 'number', number: 1260 },
        Charges: { type: 'number', number: 40 },
        Notes: {
          type: 'rich_text',
          rich_text: [{ plain_text: 'Breakout retest' }],
        },
      },
    });

    expect(mapped).not.toBeNull();
    expect(mapped!.id).toBe('notion-aaaa1111bbbb2222cccc333344445555');
    expect(mapped!.symbol).toBe('RELIANCE');
    expect(mapped!.date).toBe('2026-12-06');
    expect(mapped!.side).toBe('buy');
    expect(mapped!.instrument).toBe('stock');
    expect(mapped!.tag).toBe('swing');
    expect(mapped!.quantity).toBe(10);
    // (1260 - 1200) * 10 - 40 = 560 INR -> 56,000 paise
    expect(mapped!.realizedPnlPaise).toBe(56_000);
    expect(mapped!.notes).toBe('Breakout retest');
  });

  it('uses explicit P&L column when present and skips missing columns on push', () => {
    const fromPnlOnly = mapNotionPageToTrade({
      id: '1234',
      properties: {
        Trade: { type: 'title', title: [{ plain_text: 'NIFTY CE' }] },
        Instrument: { type: 'select', select: { name: 'F&O' } },
        'Net P&L': { type: 'formula', formula: { number: -450 } },
      },
    });
    expect(fromPnlOnly!.instrument).toBe('fno');
    expect(fromPnlOnly!.realizedPnlPaise).toBe(-45_000);

    const sampleTrade: TradeEntry = {
      id: 't-local',
      date: '2026-12-07',
      instrument: 'crypto',
      symbol: 'BTCUSD',
      side: 'sell',
      quantity: 1,
      entryPricePaise: 1_000_000,
      exitPricePaise: 900_000,
      chargesPaise: 500,
      realizedPnlPaise: 99_500,
      tag: 'intraday',
      notes: 'Clean setup',
      createdAt: '2026-12-07T10:00:00Z',
    };

    const props = buildNotionPagePropertiesForTrade(sampleTrade, {
      Ticker: { id: 'title', name: 'Ticker', type: 'title' },
      'P&L': { id: 'pnl', name: 'P&L', type: 'number' },
      Date: { id: 'dt', name: 'Date', type: 'date' },
    });

    expect(Object.keys(props).sort()).toEqual(['Date', 'P&L', 'Ticker']);
    expect(props['P&L']).toEqual({ number: 995 });
  });

  it('prefers rich_text Instrument symbol over serial No. title and handles Market Segment + text Quantity', () => {
    const mapped = mapNotionPageToTrade({
      id: '3fd552f3-0d04-80c1-9436-f7ed271a8c5e',
      properties: {
        'No.': { type: 'title', title: [{ plain_text: '42' }] },
        Instrument: { type: 'rich_text', rich_text: [{ plain_text: 'WIPRO' }] },
        'Market Segment': { type: 'select', select: { name: 'Stock' } },
        Direction: { type: 'select', select: { name: 'LONG' } },
        Quantity: { type: 'rich_text', rich_text: [{ plain_text: '25' }] },
        'Net P&L': { type: 'number', number: -160 },
        Date: { type: 'date', date: { start: '2026-10-19' } },
      },
    });

    expect(mapped).not.toBeNull();
    expect(mapped!.symbol).toBe('WIPRO');
    expect(mapped!.instrument).toBe('stock');
    expect(mapped!.side).toBe('buy');
    expect(mapped!.quantity).toBe(25);
    expect(mapped!.realizedPnlPaise).toBe(-16_000);
  });

  it('diffs incoming Notion trades to detect only added or modified rows', () => {
    const existing: TradeEntry[] = [
      {
        id: 'notion-1',
        date: '2026-12-08',
        instrument: 'stock',
        symbol: 'INFY',
        side: 'buy',
        quantity: 10,
        entryPricePaise: 150_000,
        exitPricePaise: 152_000,
        chargesPaise: 500,
        realizedPnlPaise: 19_500,
        tag: 'intraday',
        createdAt: '2026-12-08T10:00:00Z',
      },
      {
        id: 'notion-2',
        date: '2026-12-08',
        instrument: 'fno',
        symbol: 'NIFTY',
        side: 'buy',
        quantity: 50,
        entryPricePaise: 10_000,
        exitPricePaise: 11_000,
        chargesPaise: 1_000,
        realizedPnlPaise: 49_000,
        tag: 'intraday',
        createdAt: '2026-12-08T11:00:00Z',
      },
    ];

    const unchanged = diffNotionSyncedTrades(existing, existing);
    expect(unchanged.changed).toEqual([]);

    const withNewAndEdited = diffNotionSyncedTrades(
      [
        { ...existing[0]!, realizedPnlPaise: 21_500 },
        existing[1]!,
        {
          id: 'notion-3',
          date: '2026-12-08',
          instrument: 'stock',
          symbol: 'TCS',
          side: 'buy',
          quantity: 2,
          entryPricePaise: 400_000,
          exitPricePaise: 405_000,
          chargesPaise: 200,
          realizedPnlPaise: 9_800,
          tag: 'swing',
          createdAt: '2026-12-08T12:00:00Z',
        },
      ],
      existing
    );

    expect(withNewAndEdited.added.map((t) => t.symbol)).toEqual(['TCS']);
    expect(withNewAndEdited.updated.map((t) => t.symbol)).toEqual(['INFY']);
    expect(withNewAndEdited.changed).toHaveLength(2);
    expect(withNewAndEdited.removedIds).toEqual([]);

    // Deleted entry in Notion should mark missing notion-* IDs for removal, but keep manual local entries
    const localManual: TradeEntry = {
      ...existing[0]!,
      id: 'local-manual-1',
      symbol: 'RELIANCE',
    };
    const afterDelete = diffNotionSyncedTrades(
      [existing[1]!],
      [existing[0]!, existing[1]!, localManual]
    );
    expect(afterDelete.removedIds).toEqual(['notion-1']);
  });
});
