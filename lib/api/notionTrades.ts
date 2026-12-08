import { computeTradeRealizedPnlPaise } from '@/lib/calculations';
import { toISODateString } from '@/lib/formatters';
import {
  TradeEntry,
  TradeInstrument,
  TradeSide,
  TradeTag,
} from '@/types';

export const NOTION_VERSION = '2025-09-03';

export interface NotionDataSourceRef {
  id: string;
  name: string;
}

export interface NotionPropertySchema {
  id: string;
  name: string;
  type: string;
}

export interface NotionSchemaValidationResult {
  valid: boolean;
  missing: string[];
  detectedColumns: string[];
  error?: string;
}

interface NotionPropertyValue {
  type?: string;
  title?: { plain_text?: string }[];
  rich_text?: { plain_text?: string }[];
  number?: number | null;
  select?: { name?: string } | null;
  status?: { name?: string } | null;
  date?: { start?: string } | null;
  formula?: { number?: number | null; string?: string | null } | null;
  rollup?: { number?: number | null } | null;
}

export interface NotionPageRaw {
  id: string;
  created_time?: string;
  properties?: Record<string, NotionPropertyValue>;
}

/**
 * Extracts and hyphenates a 32-char hex Notion Database or Data Source ID
 * from a raw ID, UUID, or full notion.so URL.
 */
export function extractNotionDatabaseId(rawInput: string): string | null {
  const clean = rawInput.trim();
  if (!clean) return null;

  const withoutQuery = clean.split('?')[0] ?? clean;
  const normalizedHex = withoutQuery.replace(/-/g, '');
  const match = normalizedHex.match(/([0-9a-fA-F]{32})(?!.*[0-9a-fA-F]{32})/);
  const hex = match?.[1]?.toLowerCase();
  if (!hex || hex.length !== 32) {
    return null;
  }

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function findSchemaKey(
  schema: Record<string, NotionPropertySchema>,
  allowedTypes: string[],
  candidates: string[]
): NotionPropertySchema | undefined {
  const values = Object.values(schema).filter((p) =>
    allowedTypes.includes(p.type)
  );
  for (const c of candidates) {
    const lower = c.toLowerCase();
    const exact = values.find((p) => p.name.trim().toLowerCase() === lower);
    if (exact) return exact;
  }
  for (const c of candidates) {
    const lower = c.toLowerCase();
    const partial = values.find((p) =>
      p.name.trim().toLowerCase().includes(lower)
    );
    if (partial) return partial;
  }
  return undefined;
}

export function validateBudgetoTradeSchema(
  schema: Record<string, NotionPropertySchema>
): NotionSchemaValidationResult {
  const values = Object.values(schema);
  const detectedColumns = values.map((v) => v.name);
  const missing: string[] = [];

  if (!values.some((p) => p.type === 'title')) {
    missing.push('Title / Symbol column (e.g. Symbol, Ticker, Trade)');
  }

  const pnlProp = findSchemaKey(schema, ['number', 'formula', 'rollup'], [
    'net p&l',
    'realized p&l',
    'p&l',
    'pnl',
    'p/l',
    'profit',
    'return',
  ]);
  const entryProp = findSchemaKey(schema, ['number'], [
    'entry price',
    'entry',
    'buy price',
    'open price',
  ]);
  const exitProp = findSchemaKey(schema, ['number'], [
    'exit price',
    'exit',
    'sell price',
    'close price',
  ]);

  if (!pnlProp && !(entryProp && exitProp)) {
    missing.push('P&L column (number/formula) OR Entry Price & Exit Price columns');
  }

  if (missing.length > 0) {
    return {
      valid: false,
      missing,
      detectedColumns,
      error: `Selected data source is missing required trade columns: ${missing.join(
        '; '
      )}.`,
    };
  }

  return { valid: true, missing: [], detectedColumns };
}

function readTextValue(prop: NotionPropertyValue | undefined): string {
  if (!prop) return '';
  if (prop.type === 'title' && Array.isArray(prop.title)) {
    return prop.title.map((t) => t.plain_text ?? '').join('').trim();
  }
  if (prop.type === 'rich_text' && Array.isArray(prop.rich_text)) {
    return prop.rich_text.map((t) => t.plain_text ?? '').join('').trim();
  }
  if (prop.type === 'select') {
    return prop.select?.name?.trim() ?? '';
  }
  if (prop.type === 'status') {
    return prop.status?.name?.trim() ?? '';
  }
  if (prop.type === 'formula' && prop.formula?.string) {
    return prop.formula.string.trim();
  }
  return '';
}

function readNumberValue(prop: NotionPropertyValue | undefined): number | null {
  if (!prop) return null;
  if (prop.type === 'number' && typeof prop.number === 'number') {
    return Number.isFinite(prop.number) ? prop.number : null;
  }
  if (prop.type === 'formula' && typeof prop.formula?.number === 'number') {
    return Number.isFinite(prop.formula.number) ? prop.formula.number : null;
  }
  if (prop.type === 'rollup' && typeof prop.rollup?.number === 'number') {
    return Number.isFinite(prop.rollup.number) ? prop.rollup.number : null;
  }
  if (prop.type === 'rich_text' && Array.isArray(prop.rich_text)) {
    const raw = prop.rich_text
      .map((t) => t.plain_text ?? '')
      .join('')
      .replace(/,/g, '')
      .trim();
    if (/^-?\d+(\.\d+)?$/.test(raw)) {
      const parsed = Number(raw);
      return Number.isFinite(parsed) ? parsed : null;
    }
  }
  return null;
}

function findPropByNames(
  props: Record<string, NotionPropertyValue>,
  candidates: string[]
): NotionPropertyValue | undefined {
  const entries = Object.entries(props);
  for (const candidate of candidates) {
    const lower = candidate.toLowerCase();
    const exact = entries.find(([k]) => k.trim().toLowerCase() === lower);
    if (exact) return exact[1];
  }
  for (const candidate of candidates) {
    const lower = candidate.toLowerCase();
    const partial = entries.find(([k]) =>
      k.trim().toLowerCase().includes(lower)
    );
    if (partial) return partial[1];
  }
  return undefined;
}

function mapInstrument(raw: string): TradeInstrument {
  const lower = raw.toLowerCase();
  if (
    lower.includes('f&o') ||
    lower.includes('fno') ||
    lower.includes('option') ||
    lower.includes('future')
  ) {
    return 'fno';
  }
  if (lower.includes('crypto') || lower.includes('btc') || lower.includes('coin')) {
    return 'crypto';
  }
  if (
    lower.includes('other') ||
    lower.includes('forex') ||
    lower.includes('commodity')
  ) {
    return 'other';
  }
  return 'stock';
}

function mapSide(raw: string): TradeSide {
  const lower = raw.toLowerCase();
  if (lower.includes('sell') || lower.includes('short')) return 'sell';
  return 'buy';
}

function mapTag(raw: string): TradeTag {
  const lower = raw.toLowerCase();
  if (lower.includes('swing')) return 'swing';
  if (
    lower.includes('long') ||
    lower.includes('position') ||
    lower.includes('invest')
  ) {
    return 'long_term';
  }
  return 'intraday';
}

export function mapNotionPageToTrade(page: NotionPageRaw): TradeEntry | null {
  const props = page.properties ?? {};
  const titleProp = Object.values(props).find((p) => p.type === 'title');
  const namedSymbolProp = findPropByNames(props, [
    'symbol',
    'ticker',
    'stock',
    'asset',
    'pair',
    'instrument name',
    'trade',
    'name',
  ]);
  const instrumentProp = findPropByNames(props, ['instrument']);
  const instrumentAsSymbolProp =
    instrumentProp?.type === 'rich_text' || instrumentProp?.type === 'title'
      ? instrumentProp
      : undefined;
  const symbolText = (
    readTextValue(namedSymbolProp) ||
    readTextValue(instrumentAsSymbolProp) ||
    readTextValue(titleProp)
  ).trim();
  if (!symbolText) return null;

  const dateProp =
    findPropByNames(props, ['date', 'trade date', 'entry date', 'day']) ??
    Object.values(props).find((p) => p.type === 'date');
  const rawDate =
    dateProp?.date?.start?.slice(0, 10) ??
    page.created_time?.slice(0, 10) ??
    toISODateString(new Date());

  const sideText = readTextValue(
    findPropByNames(props, ['side', 'direction', 'action', 'position', 'type'])
  );
  const side = mapSide(sideText);

  const marketSegmentProp =
    findPropByNames(props, ['market segment', 'segment', 'market', 'asset class', 'category']) ??
    (instrumentProp && instrumentProp.type !== 'rich_text'
      ? instrumentProp
      : undefined);
  const instrument = mapInstrument(readTextValue(marketSegmentProp));

  const tagText = readTextValue(
    findPropByNames(props, ['tag', 'strategy', 'timeframe', 'style', 'horizon'])
  );
  const tag = mapTag(tagText);

  const rawQty = readNumberValue(
    findPropByNames(props, ['quantity', 'qty', 'shares', 'units', 'size', 'lots'])
  );
  const quantity = rawQty !== null && rawQty > 0 ? rawQty : 1;

  const rawEntry = readNumberValue(
    findPropByNames(props, ['entry price', 'entry', 'buy price', 'open price'])
  );
  const rawExit = readNumberValue(
    findPropByNames(props, ['exit price', 'exit', 'sell price', 'close price'])
  );
  const rawCharges = readNumberValue(
    findPropByNames(props, ['charges', 'brokerage', 'fees', 'commission', 'fee'])
  );
  const rawPnl = readNumberValue(
    findPropByNames(props, [
      'net p&l',
      'realized p&l',
      'p&l',
      'pnl',
      'p/l',
      'profit',
      'return',
    ])
  );

  const entryPricePaise =
    rawEntry !== null && rawEntry >= 0 ? Math.round(rawEntry * 100) : 0;
  const exitPricePaise =
    rawExit !== null && rawExit >= 0 ? Math.round(rawExit * 100) : 0;
  const chargesPaise =
    rawCharges !== null && rawCharges >= 0 ? Math.round(rawCharges * 100) : 0;

  const realizedPnlPaise =
    rawPnl !== null
      ? Math.round(rawPnl * 100)
      : entryPricePaise > 0 && exitPricePaise > 0
        ? computeTradeRealizedPnlPaise({
            side,
            quantity,
            entryPricePaise,
            exitPricePaise,
            chargesPaise,
          })
        : 0;

  const notes = readTextValue(
    findPropByNames(props, ['notes', 'note', 'setup', 'comment', 'reason', 'mistakes'])
  );

  return {
    id: `notion-${page.id.replace(/-/g, '')}`,
    date: rawDate,
    instrument,
    symbol: symbolText.toUpperCase(),
    side,
    quantity,
    entryPricePaise,
    exitPricePaise,
    chargesPaise,
    realizedPnlPaise,
    tag,
    notes: notes || undefined,
    createdAt: page.created_time ?? new Date().toISOString(),
  };
}

export function buildNotionPagePropertiesForTrade(
  trade: TradeEntry,
  schema: Record<string, NotionPropertySchema>
): Record<string, unknown> {
  const properties: Record<string, unknown> = {};

  const titleProp = Object.values(schema).find((p) => p.type === 'title');
  if (titleProp) {
    properties[titleProp.name] = {
      title: [{ text: { content: trade.symbol } }],
    };
  }

  const dateProp =
    findSchemaKey(schema, ['date'], ['date', 'trade date', 'entry date']) ??
    Object.values(schema).find((p) => p.type === 'date');
  if (dateProp) {
    properties[dateProp.name] = { date: { start: trade.date } };
  }

  const sideProp = findSchemaKey(schema, ['select', 'rich_text'], [
    'side',
    'direction',
    'action',
    'type',
  ]);
  if (sideProp) {
    const val = trade.side.toUpperCase();
    properties[sideProp.name] =
      sideProp.type === 'select'
        ? { select: { name: val } }
        : { rich_text: [{ text: { content: val } }] };
  }

  const instProp =
    findSchemaKey(schema, ['select', 'rich_text'], [
      'market segment',
      'segment',
      'market',
      'asset class',
      'category',
    ]) ?? findSchemaKey(schema, ['select'], ['instrument']);
  if (instProp) {
    const label =
      trade.instrument === 'fno'
        ? 'F&O'
        : trade.instrument.charAt(0).toUpperCase() + trade.instrument.slice(1);
    properties[instProp.name] =
      instProp.type === 'select'
        ? { select: { name: label } }
        : { rich_text: [{ text: { content: label } }] };
  }

  const symbolTextProp = findSchemaKey(schema, ['rich_text'], [
    'symbol',
    'ticker',
    'instrument',
    'stock',
  ]);
  if (symbolTextProp && symbolTextProp.name !== instProp?.name) {
    properties[symbolTextProp.name] = {
      rich_text: [{ text: { content: trade.symbol } }],
    };
  }

  const tagProp = findSchemaKey(schema, ['select', 'rich_text'], [
    'tag',
    'strategy',
    'timeframe',
    'style',
  ]);
  if (tagProp) {
    const tagLabel =
      trade.tag === 'long_term'
        ? 'Long-term'
        : trade.tag === 'swing'
          ? 'Swing'
          : 'Intraday';
    properties[tagProp.name] =
      tagProp.type === 'select'
        ? { select: { name: tagLabel } }
        : { rich_text: [{ text: { content: tagLabel } }] };
  }

  const qtyProp = findSchemaKey(schema, ['number', 'rich_text'], ['quantity', 'qty', 'shares', 'units', 'size']);
  if (qtyProp) {
    properties[qtyProp.name] =
      qtyProp.type === 'rich_text'
        ? { rich_text: [{ text: { content: String(trade.quantity) } }] }
        : { number: trade.quantity };
  }

  const entryProp = findSchemaKey(schema, ['number'], ['entry price', 'entry', 'buy price']);
  if (entryProp) {
    properties[entryProp.name] = {
      number: Math.round(trade.entryPricePaise) / 100,
    };
  }

  const exitProp = findSchemaKey(schema, ['number'], ['exit price', 'exit', 'sell price']);
  if (exitProp) {
    properties[exitProp.name] = {
      number: Math.round(trade.exitPricePaise) / 100,
    };
  }

  const chargesProp = findSchemaKey(schema, ['number'], ['charges', 'brokerage', 'fees']);
  if (chargesProp) {
    properties[chargesProp.name] = {
      number: Math.round(trade.chargesPaise) / 100,
    };
  }

  const pnlProp = findSchemaKey(schema, ['number'], [
    'net p&l',
    'realized p&l',
    'p&l',
    'pnl',
    'profit',
  ]);
  if (pnlProp) {
    properties[pnlProp.name] = {
      number: Math.round(trade.realizedPnlPaise) / 100,
    };
  }

  const notesProp = findSchemaKey(schema, ['rich_text'], [
    'notes',
    'note',
    'setup',
    'reason',
  ]);
  if (notesProp && trade.notes) {
    properties[notesProp.name] = {
      rich_text: [{ text: { content: trade.notes.slice(0, 1800) } }],
    };
  }

  return properties;
}

function hasTradeChanged(incoming: TradeEntry, current: TradeEntry): boolean {
  return (
    incoming.date !== current.date ||
    incoming.instrument !== current.instrument ||
    incoming.symbol !== current.symbol ||
    incoming.side !== current.side ||
    incoming.quantity !== current.quantity ||
    incoming.entryPricePaise !== current.entryPricePaise ||
    incoming.exitPricePaise !== current.exitPricePaise ||
    incoming.chargesPaise !== current.chargesPaise ||
    incoming.realizedPnlPaise !== current.realizedPnlPaise ||
    incoming.tag !== current.tag ||
    (incoming.notes ?? '') !== (current.notes ?? '')
  );
}

/**
 * Returns newly added/modified Notion trades plus IDs of Notion-synced trades
 * deleted in Notion (`id.startsWith('notion-')` absent from a non-truncated pull).
 * Local manual trades (without `notion-` prefix) are never removed automatically.
 */
export function diffNotionSyncedTrades(
  incoming: TradeEntry[],
  existing: TradeEntry[]
): {
  added: TradeEntry[];
  updated: TradeEntry[];
  changed: TradeEntry[];
  removedIds: string[];
} {
  const existingById = new Map(existing.map((t) => [t.id, t]));
  const incomingIds = new Set(incoming.map((t) => t.id));
  const added: TradeEntry[] = [];
  const updated: TradeEntry[] = [];

  for (const item of incoming) {
    const current = existingById.get(item.id);
    if (!current) {
      added.push(item);
    } else if (hasTradeChanged(item, current)) {
      updated.push(item);
    }
  }

  // Only prune missing Notion rows when query wasn't truncated at 500-row page cap
  const removedIds: string[] =
    incoming.length < 490
      ? existing
          .filter((t) => t.id.startsWith('notion-') && !incomingIds.has(t.id))
          .map((t) => t.id)
      : [];

  return {
    added,
    updated,
    changed: [...added, ...updated],
    removedIds,
  };
}
