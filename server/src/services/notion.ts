export const NOTION_API_BASE = 'https://api.notion.com/v1';
export const NOTION_API_VERSION = '2025-09-03';
const NOTION_TIMEOUT_MS = 10_000;
const MAX_QUERY_PAGES = 5;

export interface NotionDataSourceRef {
  id: string;
  name: string;
}

export interface NotionPropertySchema {
  id: string;
  name: string;
  type: string;
}

export interface NotionDatabaseMetadata {
  databaseId: string;
  title: string;
  dataSources: NotionDataSourceRef[];
  legacyProperties?: Record<string, NotionPropertySchema>;
}

export interface NotionDataSourceSchema {
  dataSourceId: string;
  name: string;
  properties: Record<string, NotionPropertySchema>;
}

export interface NotionSchemaValidationResult {
  valid: boolean;
  missing: string[];
  detectedColumns: string[];
  error?: string;
}

export type NotionServiceResult<T> =
  | { ok: true; data: T }
  | { ok: false; statusCode: number; error: string };

export interface MappedTradeEntry {
  id: string;
  date: string;
  instrument: 'stock' | 'fno' | 'crypto' | 'other';
  symbol: string;
  side: 'buy' | 'sell';
  quantity: number;
  entryPricePaise: number;
  exitPricePaise: number;
  chargesPaise: number;
  realizedPnlPaise: number;
  tag: 'intraday' | 'swing' | 'long_term';
  notes?: string;
  createdAt: string;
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
  archived?: boolean;
  in_trash?: boolean;
  created_time?: string;
  properties?: Record<string, NotionPropertyValue>;
}

/**
 * Extracts and hyphenates a 32-char hex Notion ID / UUID from either a raw ID,
 * UUID, or full notion.so URL.
 */
export function extractNotionId(rawInput: string): string | null {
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

async function notionFetchJson<T>(params: {
  path: string;
  method: 'GET' | 'POST';
  token: string;
  body?: unknown;
  fetcher?: typeof fetch;
}): Promise<NotionServiceResult<T>> {
  const cleanToken = params.token.trim();
  if (!cleanToken) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Enter your Notion Internal Integration Token.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), NOTION_TIMEOUT_MS);
  const fetcher = params.fetcher ?? fetch;

  try {
    const resp = await fetcher(`${NOTION_API_BASE}${params.path}`, {
      method: params.method,
      headers: {
        Authorization: `Bearer ${cleanToken}`,
        'Notion-Version': NOTION_API_VERSION,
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
          statusCode: 401,
          error:
            'Invalid Notion Integration Token. Verify your secret token in Notion Integrations.',
        };
      }
      if (resp.status === 404 || json.code === 'object_not_found') {
        return {
          ok: false,
          statusCode: 404,
          error:
            'Database or data source not found. Open your database in Notion -> Connections and share it with your integration.',
        };
      }
      return {
        ok: false,
        statusCode: resp.status >= 400 && resp.status < 600 ? resp.status : 502,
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
      statusCode: 504,
      error: isAbort
        ? 'Notion API request timed out. Please try again.'
        : 'Could not reach Notion API. Check network connectivity.',
    };
  }
}

export async function getNotionDatabase(params: {
  token: string;
  databaseIdOrUrl: string;
  fetcher?: typeof fetch;
}): Promise<NotionServiceResult<NotionDatabaseMetadata>> {
  const databaseId = extractNotionId(params.databaseIdOrUrl);
  if (!databaseId) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Enter a valid Notion Database ID or database URL (32 characters).',
    };
  }

  const res = await notionFetchJson<{
    id: string;
    title?: { plain_text?: string }[];
    data_sources?: { id?: string; name?: string }[];
    properties?: Record<string, { id?: string; name?: string; type?: string }>;
  }>({
    path: `/databases/${databaseId}`,
    method: 'GET',
    token: params.token,
    fetcher: params.fetcher,
  });

  if (!res.ok) return res;

  const title =
    (res.data.title ?? [])
      .map((t) => t.plain_text ?? '')
      .join('')
      .trim() || 'Trade Journal';

  const parsedDataSources: NotionDataSourceRef[] = [];
  for (const ds of res.data.data_sources ?? []) {
    if (!ds?.id) continue;
    const normalizedId = extractNotionId(ds.id) ?? ds.id;
    parsedDataSources.push({
      id: normalizedId,
      name: ds.name?.trim() || 'Default Data Source',
    });
  }

  let legacyProperties: Record<string, NotionPropertySchema> | undefined;
  if (parsedDataSources.length === 0 && res.data.properties) {
    // Backward compatibility fallback for responses without `data_sources`
    legacyProperties = {};
    for (const [key, prop] of Object.entries(res.data.properties)) {
      legacyProperties[key] = {
        id: prop.id ?? key,
        name: prop.name ?? key,
        type: prop.type ?? 'rich_text',
      };
    }
    parsedDataSources.push({
      id: databaseId,
      name: title,
    });
  }

  if (parsedDataSources.length === 0) {
    return {
      ok: false,
      statusCode: 400,
      error:
        'This Notion database does not expose any accessible data sources for your integration.',
    };
  }

  return {
    ok: true,
    data: {
      databaseId,
      title,
      dataSources: parsedDataSources,
      legacyProperties,
    },
  };
}

export async function getNotionDataSourceSchema(params: {
  token: string;
  dataSourceId: string;
  fetcher?: typeof fetch;
}): Promise<NotionServiceResult<NotionDataSourceSchema>> {
  const dsId = extractNotionId(params.dataSourceId) ?? params.dataSourceId.trim();
  if (!dsId) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Invalid Notion data source ID.',
    };
  }

  const res = await notionFetchJson<{
    id: string;
    name?: string;
    title?: { plain_text?: string }[];
    properties?: Record<string, { id?: string; name?: string; type?: string }>;
  }>({
    path: `/data_sources/${encodeURIComponent(dsId)}`,
    method: 'GET',
    token: params.token,
    fetcher: params.fetcher,
  });

  if (!res.ok) return res;

  const titleText =
    res.data.name?.trim() ||
    (res.data.title ?? [])
      .map((t) => t.plain_text ?? '')
      .join('')
      .trim() ||
    'Trade Journal';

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
      dataSourceId: dsId,
      name: titleText,
      properties,
    },
  };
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

/**
 * Validates that the selected Notion data source contains the minimum required
 * columns to sync trades cleanly into Budgeto.
 */
export function validateBudgetoTradeSchema(
  schema: Record<string, NotionPropertySchema>
): NotionSchemaValidationResult {
  const values = Object.values(schema);
  const detectedColumns = values.map((v) => v.name);
  const missing: string[] = [];

  const titleProp = values.find((p) => p.type === 'title');
  if (!titleProp) {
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

  return {
    valid: true,
    missing: [],
    detectedColumns,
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

function mapInstrument(raw: string): MappedTradeEntry['instrument'] {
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

function mapSide(raw: string): MappedTradeEntry['side'] {
  const lower = raw.toLowerCase();
  if (lower.includes('sell') || lower.includes('short')) return 'sell';
  return 'buy';
}

function mapTag(raw: string): MappedTradeEntry['tag'] {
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

export function mapNotionPageToTrade(
  page: NotionPageRaw
): MappedTradeEntry | null {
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
    new Date().toISOString().slice(0, 10);

  const side = mapSide(
    readTextValue(
      findPropByNames(props, ['side', 'direction', 'action', 'position', 'type'])
    )
  );
  const marketSegmentProp =
    findPropByNames(props, ['market segment', 'segment', 'market', 'asset class', 'category']) ??
    (instrumentProp && instrumentProp.type !== 'rich_text'
      ? instrumentProp
      : undefined);
  const instrument = mapInstrument(readTextValue(marketSegmentProp));
  const tag = mapTag(
    readTextValue(
      findPropByNames(props, ['tag', 'strategy', 'timeframe', 'style', 'horizon'])
    )
  );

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

  let realizedPnlPaise = 0;
  if (rawPnl !== null) {
    realizedPnlPaise = Math.round(rawPnl * 100);
  } else if (entryPricePaise > 0 && exitPricePaise > 0) {
    const priceDiff =
      side === 'buy'
        ? exitPricePaise - entryPricePaise
        : entryPricePaise - exitPricePaise;
    realizedPnlPaise =
      Math.round(priceDiff * quantity) - Math.max(0, Math.round(chargesPaise));
  }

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
  trade: MappedTradeEntry,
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

  const qtyProp = findSchemaKey(schema, ['number', 'rich_text'], [
    'quantity',
    'qty',
    'shares',
    'units',
    'size',
  ]);
  if (qtyProp) {
    properties[qtyProp.name] =
      qtyProp.type === 'rich_text'
        ? { rich_text: [{ text: { content: String(trade.quantity) } }] }
        : { number: trade.quantity };
  }

  const entryProp = findSchemaKey(schema, ['number'], [
    'entry price',
    'entry',
    'buy price',
  ]);
  if (entryProp) {
    properties[entryProp.name] = {
      number: Math.round(trade.entryPricePaise) / 100,
    };
  }

  const exitProp = findSchemaKey(schema, ['number'], [
    'exit price',
    'exit',
    'sell price',
  ]);
  if (exitProp) {
    properties[exitProp.name] = {
      number: Math.round(trade.exitPricePaise) / 100,
    };
  }

  const chargesProp = findSchemaKey(schema, ['number'], [
    'charges',
    'brokerage',
    'fees',
  ]);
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

export async function queryNotionDataSourceTrades(params: {
  token: string;
  dataSourceId: string;
  useLegacyDatabaseEndpoint?: boolean;
  fetcher?: typeof fetch;
}): Promise<
  NotionServiceResult<{ trades: MappedTradeEntry[]; skippedCount: number }>
> {
  const dsId =
    extractNotionId(params.dataSourceId) ?? params.dataSourceId.trim();
  if (!dsId) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Invalid Notion data source ID.',
    };
  }

  const queryPath = params.useLegacyDatabaseEndpoint
    ? `/databases/${encodeURIComponent(dsId)}/query`
    : `/data_sources/${encodeURIComponent(dsId)}/query`;

  const trades: MappedTradeEntry[] = [];
  let skippedCount = 0;
  let nextCursor: string | undefined;

  for (let pageIndex = 0; pageIndex < MAX_QUERY_PAGES; pageIndex++) {
    const res = await notionFetchJson<{
      results?: NotionPageRaw[];
      has_more?: boolean;
      next_cursor?: string | null;
    }>({
      path: queryPath,
      method: 'POST',
      token: params.token,
      body: {
        page_size: 100,
        sorts: [{ timestamp: 'created_time', direction: 'descending' }],
        ...(nextCursor ? { start_cursor: nextCursor } : {}),
      },
      fetcher: params.fetcher,
    });

    if (!res.ok) return res;

    for (const page of res.data.results ?? []) {
      if (page.archived || page.in_trash) continue;
      const mapped = mapNotionPageToTrade(page);
      if (mapped) {
        trades.push(mapped);
      } else {
        skippedCount += 1;
      }
    }

    if (!res.data.has_more || !res.data.next_cursor) {
      break;
    }
    nextCursor = res.data.next_cursor;
  }

  return { ok: true, data: { trades, skippedCount } };
}

export async function createNotionTradePage(params: {
  token: string;
  dataSourceId: string;
  trade: MappedTradeEntry;
  schema: Record<string, NotionPropertySchema>;
  useLegacyDatabaseParent?: boolean;
  fetcher?: typeof fetch;
}): Promise<NotionServiceResult<{ notionPageId: string }>> {
  const dsId =
    extractNotionId(params.dataSourceId) ?? params.dataSourceId.trim();
  if (!dsId) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Invalid Notion data source ID.',
    };
  }

  const properties = buildNotionPagePropertiesForTrade(
    params.trade,
    params.schema
  );
  if (Object.keys(properties).length === 0) {
    return {
      ok: false,
      statusCode: 400,
      error:
        'Selected Notion data source needs a Title column to store the trade symbol.',
    };
  }

  const parent = params.useLegacyDatabaseParent
    ? { database_id: dsId }
    : { type: 'data_source_id', data_source_id: dsId };

  const res = await notionFetchJson<{ id: string }>({
    path: '/pages',
    method: 'POST',
    token: params.token,
    body: {
      parent,
      properties,
    },
    fetcher: params.fetcher,
  });

  if (!res.ok) return res;
  return { ok: true, data: { notionPageId: res.data.id } };
}
