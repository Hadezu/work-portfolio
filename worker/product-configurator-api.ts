import { configuratorPaths, optionIssue, type Configuration, type DemoQuote } from '../src/product-configurator-contract';
import { catalogVersion, products, publicCatalog } from './product-configurator-catalog';

const maxBodyBytes = 2048;

export function isProductConfiguratorPath(path: string) {
  return Object.values(configuratorPaths).some(value => value === path);
}

function json(data: unknown, status = 200, allow?: string) {
  const headers = new Headers({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  if (allow) headers.set('allow', allow);
  return new Response(data === null ? null : JSON.stringify(data), { status, headers });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasFields(record: Record<string, unknown>, fields: string[]) {
  return Object.keys(record).length === fields.length && fields.every(field => Object.hasOwn(record, field));
}

async function parseBody(request: Request) {
  if (Number(request.headers.get('content-length')) > maxBodyBytes) return { error: json({ error: 'payload_too_large' }, 413) };
  const reader = request.body?.getReader();
  if (!reader) return { error: json({ error: 'invalid_json' }, 400) };
  const buffer = new Uint8Array(maxBodyBytes);
  let length = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      if (length + chunk.value.byteLength > maxBodyBytes) {
        void reader.cancel().catch(() => {});
        return { error: json({ error: 'payload_too_large' }, 413) };
      }
      buffer.set(chunk.value, length);
      length += chunk.value.byteLength;
    }
    const value: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, length)));
    return { value };
  } catch {
    return { error: json({ error: 'invalid_json' }, 400) };
  } finally {
    reader.releaseLock();
  }
}

export async function productConfiguratorApi(request: Request): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (!isProductConfiguratorPath(pathname)) return json({ error: 'not_found' }, 404);
  if (pathname === configuratorPaths.catalog) {
    if (request.method === 'HEAD') return json(null);
    if (request.method !== 'GET') return json({ error: 'method_not_allowed' }, 405, 'GET, HEAD');
    return json(publicCatalog);
  }
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, 'POST');
  const mediaType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (mediaType !== 'application/json') return json({ error: 'unsupported_media_type' }, 415);

  const { error, value } = await parseBody(request);
  if (error) return error;
  if (!isRecord(value) || !hasFields(value, ['catalogVersion', 'productId', 'options']) ||
      typeof value.catalogVersion !== 'string' || !/^[a-z0-9-]{1,24}\/\d{1,8}$/.test(value.catalogVersion) || value.catalogVersion.trim() !== value.catalogVersion ||
      typeof value.productId !== 'string' || !isRecord(value.options)) {
    return json({ error: 'invalid_configuration' }, 422);
  }
  if (value.catalogVersion !== catalogVersion) return json({ error: 'stale_catalog', catalogVersion }, 409);
  const submittedOptions = value.options;
  const product = products.find(candidate => candidate.id === value.productId);
  if (!product) return json({ error: 'unknown_product' }, 422);
  if (!hasFields(submittedOptions, product.groups.map(group => group.id))) return json({ error: 'invalid_option_groups' }, 422);
  const selectedIds: Configuration['options'] = {};
  const selectedOptions = [];
  for (const group of product.groups) {
    const option = group.options.find(candidate => candidate.id === submittedOptions[group.id]);
    if (!option) return json({ error: 'unknown_option', field: group.id }, 422);
    selectedIds[group.id] = option.id;
    selectedOptions.push({ group, option });
  }
  for (const { group, option } of selectedOptions) {
    const issue = optionIssue(option, selectedIds);
    if (issue) return json({ error: issue, field: group.id }, 422);
  }
  const configuration: Configuration = { catalogVersion, productId: product.id, options: selectedIds };
  if (pathname === configuratorPaths.validate) return json({ demo: true, valid: true, ...configuration });

  const quote: DemoQuote = {
    demo: true,
    ...configuration,
    currency: 'PLN',
    totalCents: selectedOptions.reduce((sum, { option }) => sum + option.priceCents, product.basePriceCents),
    leadTimeDays: selectedOptions.reduce((sum, { option }) => sum + option.extraDays, product.baseDays),
  };
  return json(quote);
}
