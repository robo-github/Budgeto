import { computeTradeRealizedPnlPaise } from '@/lib/calculations';
import { toISODateString } from '@/lib/formatters';
import {
  TradeEntry,
  TradeInstrument,
  TradeSide,
  TradeTag,
} from '@/types';

const NOTION_API_BASE = 'https://api.notion.com/v1';
const NOTION_VERSION = '2022-06-28';
const NOTION_TIMEOUT_MS = 10_000;

export interface NotionPropertySchema {
  id: string;
  name: string;
  type: string;
}

export interface NotionDatabaseInfo {
  databaseId: string;
  title: string;
  properties: Record<string, NotionPropertySchema>;
}

export type NotionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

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
 * Extracts and hyphenates a 32-char hex Notion Database ID from either
 * a raw ID, UUID, or a full notion.so database URL.
 */
export function extractNotionDatabaseId(rawInput: string): string | null {
  const clean = rawInput.trim();
  if (!clean) return null;

  // Strip query params first so ?v=viewId does not get matched before the database ID
  const withoutQuery = clean.split('?')[0] ?? clean;
  const normalizedHex = withoutQuery.replace(/-/g, '');
  const match = normalizedHex.match(/([0-9a-fA-F]{32})(?!.*[0-9a-fA-F]{32})/);
  const hex = match?.[1]?.toLowerCase();
  if (!hex || hex.length !== 32) {
    return null;
  }

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function notionFetchJson<T>(params: {
  path: string;
  method: 'GET' | 'POST';
  token: string;
  body?: unknown;
}): Promise<NotionResult<T>> {
  const cleanToken = params.token.trim();
  if (!cleanToken) {
    return { ok: false, error: 'Enter your Notion Internal Integration Token.' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), NOTION_TIMEOUT_MS);

  try {
    const resp = await fetch(`${NOTION_API_BASE}${params.path}`, {
      method: params.method,
      headers: {
        Authorization: `Bearer ${cleanToken}`,
        'Notion-Version': NOTION_VERSION,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: params.body !== undefined ? JSON.stringify(params.body) : undefined,
      signal: controller.signal,
    });
    clearTimeout(timer);

    const json = (await resp.json().catch(() => ({}))) as {
      message?: string;
      code?: string;
    };

    if (!resp.ok) {
      if (resp.status === 401) {
        return {
          ok: false,
          error:
            'Invalid Notion Integration Token. Check your secret token in Notion Integrations.',
        };
      }
      if (resp.status === 404 || json.code === 'object_not_found') {
        return {
          ok: false,
          error:
            'Database not found. Open your database in Notion → ⋯ → Connections and share it with your integration.',
        };
      }
      return {
        ok: false,
        error: json.message || `Notion API error (HTTP ${resp.status})`,
      };
    }

    return { ok: true, data: json as T };
  } catch (err) {
    clearTimeout(timer);
    const isAbort =
      err instanceof Error &&
      (err.name === 'AbortError' || err.message.toLowerCase().includes('abort'));
    return {
      ok: false,
      error: isAbort
        ? 'Notion request timed out. Please try again.'
        : 'Could not reach Notion API. Check your internet connection.',
    };
  }
}

export async function verifyNotionDatabase(params: {
  token: string;
  databaseIdOrUrl: string;
}): Promise<NotionResult<NotionDatabaseInfo>> {
  const dbId = extractNotionDatabaseId(params.databaseIdOrUrl);
  if (!dbId) {
    return {
      ok: false,
      error: 'Enter a valid Notion Database ID or database URL (32 characters).',
    };
  }

  const res = await notionFetchJson<{
    id: string;
    title?: { plain_text?: string }[];
    properties?: Record<string, { id?: string; name?: string; type?: string }>;
  }>({
    path: `/databases/${dbId}`,
    method: 'GET',
    token: params.token,
  });

  if (!res.ok) return res;

  const title =
    (res.data.title ?? [])
      .map((t) => t.plain_text ?? '')
      .join('')
      .trim() || 'Trade Journal';

  const properties: Record<string, NotionPropertySchema> = {};
  for (const [key, prop] of Object.entries(res.data.properties ?? {})) {
    properties[key] = {
      id: prop.id ?? key,
      name: prop.name ?? key,
      type: prop.type ?? 'rich_text',
    };
  }

  return {
    ok: true,
    data: {
      databaseId: dbId,
      title,
      properties,
    },
  };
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
  if (lower.includes('f&o') || lower.includes('fno') || lower.includes('option') || lower.includes('future')) {
    return 'fno';
  }
  if (lower.includes('crypto') || lower.includes('btc') || lower.includes('coin')) {
    return 'crypto';
  }
  if (lower.includes('other') || lower.includes('forex') || lower.includes('commodity')) {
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
  if (lower.includes('long') || lower.includes('position') || lower.includes('invest')) {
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
  const symbolText = (
    readTextValue(namedSymbolProp) ||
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

  const instrumentText = readTextValue(
    findPropByNames(props, ['instrument', 'market', 'segment', 'category'])
  );
  const instrument = mapInstrument(instrumentText);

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
    findPropByNames(props, ['net p&l', 'realized p&l', 'p&l', 'pnl', 'p/l', 'profit', 'return'])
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

export async function pullTradesFromNotion(params: {
  token: string;
  databaseIdOrUrl: string;
}): Promise<NotionResult<{ trades: TradeEntry[]; skippedCount: number }>> {
  const dbId = extractNotionDatabaseId(params.databaseIdOrUrl);
  if (!dbId) {
    return {
      ok: false,
      error: 'Enter a valid Notion Database ID or database URL.',
    };
  }

  const res = await notionFetchJson<{ results?: NotionPageRaw[] }>({
    path: `/databases/${dbId}/query`,
    method: 'POST',
    token: params.token,
    body: {
      page_size: 100,
      sorts: [{ timestamp: 'created_time', direction: 'descending' }],
    },
  });

  if (!res.ok) return res;

  const trades: TradeEntry[] = [];
  let skippedCount = 0;

  for (const page of res.data.results ?? []) {
    const mapped = mapNotionPageToTrade(page);
    if (mapped) {
      trades.push(mapped);
    } else {
      skippedCount += 1;
    }
  }

  return { ok: true, data: { trades, skippedCount } };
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

  const instProp = findSchemaKey(schema, ['select', 'rich_text'], [
    'instrument',
    'market',
    'segment',
    'category',
  ]);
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

  const qtyProp = findSchemaKey(schema, ['number'], ['quantity', 'qty', 'shares', 'units', 'size']);
  if (qtyProp) {
    properties[qtyProp.name] = { number: trade.quantity };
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

export async function pushTradeToNotion(params: {
  token: string;
  databaseIdOrUrl: string;
  trade: TradeEntry;
  databaseSchema?: Record<string, NotionPropertySchema>;
}): Promise<NotionResult<{ notionPageId: string }>> {
  let dbInfo: NotionDatabaseInfo | null = null;
  const dbId = extractNotionDatabaseId(params.databaseIdOrUrl);
  if (!dbId) {
    return {
      ok: false,
      error: 'Enter a valid Notion Database ID or database URL.',
    };
  }

  let schema = params.databaseSchema;
  if (!schema) {
    const infoRes = await verifyNotionDatabase({
      token: params.token,
      databaseIdOrUrl: dbId,
    });
    if (!infoRes.ok) return infoRes;
    dbInfo = infoRes.data;
    schema = dbInfo.properties;
  }

  const properties = buildNotionPagePropertiesForTrade(params.trade, schema);
  if (Object.keys(properties).length === 0) {
    return {
      ok: false,
      error: 'Your Notion database needs at least a Title column for the trade symbol.',
    };
  }

  const createRes = await notionFetchJson<{ id: string }>({
    path: '/pages',
    method: 'POST',
    token: params.token,
    body: {
      parent: { database_id: dbId },
      properties,
    },
  });

  if (!createRes.ok) return createRes;
  return { ok: true, data: { notionPageId: createRes.data.id } };
}
