import { describe, expect, it } from 'vitest';
import { productConfiguratorApi } from '../worker/product-configurator-api';
import { configuratorPaths } from './product-configurator-contract';

const desk = {
  catalogVersion: 'pim-demo/1',
  productId: 'desk',
  options: { size: 'wide', finish: 'veneer', cable: 'tray' },
};
const cabinet = {
  catalogVersion: 'pim-demo/1',
  productId: 'cabinet',
  options: { height: 'tall', doors: 'glass', lock: 'key' },
};

const request = (path: string, method = 'GET', body?: BodyInit, contentType = 'application/json') =>
  productConfiguratorApi(new Request('https://demo.test' + path, {
    method,
    body,
    headers: body === undefined ? undefined : { 'content-type': contentType },
  }));
const post = (body: unknown, path: string = configuratorPaths.quote) =>
  request(path, 'POST', JSON.stringify(body));

describe('synthetic product configurator HTTP contract', () => {
  it('lists two bilingual product definitions with server-owned prices and lead times omitted', async () => {
    const response = await request(configuratorPaths.catalog);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const catalog = await response.json();
    expect(catalog).toMatchObject({
      demo: true,
      catalogVersion: 'pim-demo/1',
      products: [{ id: 'desk', label: { pl: 'Biurko', en: 'Desk' } }, { id: 'cabinet' }],
    });
    expect(JSON.stringify(catalog)).not.toMatch(/Cents|Days/);
  });

  it.each([
    [desk, 142500, 7],
    [cabinet, 169800, 9],
  ])('quotes %j with integer server amounts and deterministic results', async (input, totalCents, leadTimeDays) => {
    const response = await post(input);
    expect(response.status).toBe(200);
    const quote = await response.json();
    expect(quote).toEqual({ demo: true, ...input, currency: 'PLN', totalCents, leadTimeDays });
    const retry = await post({ ...input, options: Object.fromEntries(Object.entries(input.options).reverse()) });
    expect(await retry.json()).toStrictEqual(quote);
  });

  it('validates the configuration independently of the quote', async () => {
    const response = await post(desk, configuratorPaths.validate);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ demo: true, valid: true, ...desk });
  });

  it.each([configuratorPaths.quote, configuratorPaths.validate])('enforces nested and cross-group rules on %s', async path => {
    const missingParent = await post({ ...desk, options: { ...desk.options, finish: 'laminate' } }, path);
    expect(missingParent.status).toBe(422);
    expect(await missingParent.json()).toEqual({ error: 'option_requires_selection', field: 'cable' });
    const missingGrandparent = await post({ ...desk, options: { ...desk.options, size: 'compact' } }, path);
    expect(missingGrandparent.status).toBe(422);
    expect(await missingGrandparent.json()).toEqual({ error: 'option_requires_selection', field: 'finish' });
    const incompatible = await post({ ...desk, options: { size: 'compact', finish: 'laminate', cable: 'port' } }, path);
    expect(incompatible.status).toBe(422);
    expect(await incompatible.json()).toEqual({ error: 'option_conflict', field: 'cable' });
  });

  it.each([
    { ...desk, totalCents: 1 },
    { ...desk, productId: 'unknown' },
    { ...desk, options: { ...desk.options, currency: 'PLN' } },
    { ...desk, options: { ...desk.options, finish: 'glass' } },
    { ...desk, options: { size: 'wide', finish: 'veneer' } },
    { ...desk, options: ['wide', 'veneer', 'tray'] },
    { ...desk, catalogVersion: 1 },
    { ...desk, catalogVersion: 'pim-demo/1\n' },
    null,
  ])('rejects invalid schema or unlisted IDs (%j)', async input => {
    const response = await post(input);
    expect(response.status).toBe(422);
    expect(await response.json()).not.toHaveProperty('totalCents');
  });

  it.each([configuratorPaths.quote, configuratorPaths.validate])('returns the current catalog version on stale input at %s', async path => {
    const response = await post({ ...desk, catalogVersion: 'pim-demo/0' }, path);
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: 'stale_catalog', catalogVersion: 'pim-demo/1' });
  });

  it('handles malformed, wrong media type, oversize and unsupported methods', async () => {
    expect((await request(configuratorPaths.quote, 'POST', '{')).status).toBe(400);
    expect((await request(configuratorPaths.quote, 'POST', '{}', 'text/plain')).status).toBe(415);
    const large = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(1500));
        controller.enqueue(new Uint8Array(549));
        controller.close();
      },
    });
    const streamed = new Request('https://demo.test' + configuratorPaths.quote, {
      method: 'POST', body: large, headers: { 'content-type': 'application/json' }, duplex: 'half',
    } as RequestInit);
    expect((await productConfiguratorApi(streamed)).status).toBe(413);
    const response = await request(configuratorPaths.quote);
    expect(response.status).toBe(405);
    expect(response.headers.get('allow')).toBe('POST');
  });
});
