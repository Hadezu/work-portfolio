import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { configuratorPaths } from '../../src/product-configurator-contract';
import { isolateLocalNetwork } from './support/local-network';

const configurations = {
  desk: { catalogVersion: 'pim-demo/1', productId: 'desk', options: { size: 'wide', finish: 'veneer', cable: 'tray' } },
  cabinet: { catalogVersion: 'pim-demo/1', productId: 'cabinet', options: { height: 'tall', doors: 'glass', lock: 'key' } },
};
const evidenceDir = process.env.PIM_EVIDENCE_DIR;

test('Product configurator routes use the live Worker catalog and reject invalid quotes', async ({ request }) => {
  const catalog = await request.get(configuratorPaths.catalog);
  expect(catalog.status()).toBe(200);
  expect(catalog.headers()['cache-control']).toBe('no-store');
  const data = await catalog.json();
  expect(data.catalogVersion).toBe('pim-demo/1');
  expect(data.products.map((item: { id: string }) => item.id)).toEqual(['desk', 'cabinet']);
  const desk = await request.post(configuratorPaths.quote, { data: configurations.desk });
  const cabinet = await request.post(configuratorPaths.quote, { data: configurations.cabinet });
  expect(desk.status()).toBe(200);
  expect(cabinet.status()).toBe(200);
  const deskQuote = await desk.json();
  const cabinetQuote = await cabinet.json();
  expect(deskQuote).toEqual({ ...configurations.desk, demo: true, currency: 'PLN', totalCents: 142500, leadTimeDays: 7 });
  expect(cabinetQuote).toEqual({ ...configurations.cabinet, demo: true, currency: 'PLN', totalCents: 169800, leadTimeDays: 9 });
  const retry = await request.post(configuratorPaths.quote, { data: configurations.desk });
  expect(retry.status()).toBe(200);
  expect(await retry.text()).toEqual(await desk.text());
  const validation = await request.post(configuratorPaths.validate, { data: configurations.cabinet });
  expect(validation.status()).toBe(200);
  expect(await validation.json()).toEqual({ demo: true, valid: true, ...configurations.cabinet });
  const scenarios = [
    { name: 'nested', body: { ...configurations.desk, options: { size: 'wide', finish: 'laminate', cable: 'tray' } }, status: 422, error: 'option_requires_selection' },
    { name: 'cross-group', body: { ...configurations.desk, options: { size: 'compact', finish: 'laminate', cable: 'port' } }, status: 422, error: 'option_conflict' },
    { name: 'unknown option group', body: { ...configurations.desk, options: { ...configurations.desk.options, finishCode: 'veneer' } }, status: 422, error: 'invalid_option_groups' },
    { name: 'client price', body: { ...configurations.cabinet, totalCents: 1 }, status: 422, error: 'invalid_configuration' },
    { name: 'stale version', body: { ...configurations.cabinet, catalogVersion: 'pim-demo/0' }, status: 409, error: 'stale_catalog' },
  ];
  const rejected = [];
  for (const { name, body, status, error } of scenarios) {
    const response = await request.post(configuratorPaths.quote, { data: body });
    expect(response.status(), name).toBe(status);
    const payload = await response.json();
    expect(payload).toHaveProperty('error', error);
    expect(payload).not.toHaveProperty('totalCents');
    rejected.push({ name, status: response.status(), payload });
  }
  const transport = [];
  const postScenarios = [
    { name: 'malformed JSON', status: 400, error: 'invalid_json', body: '{', mediaType: 'application/json' },
    { name: 'oversize 2049 bytes', status: 413, error: 'payload_too_large', body: JSON.stringify(configurations.desk).padEnd(2049), mediaType: 'application/json' },
    { name: 'text content type', status: 415, error: 'unsupported_media_type', body: JSON.stringify(configurations.desk), mediaType: 'text/plain' },
    { name: 'form content type', status: 415, error: 'unsupported_media_type', body: 'productId=desk', mediaType: 'application/x-www-form-urlencoded' },
  ];
  for (const { name, body, status, error, mediaType } of postScenarios) {
    const response = await request.post(configuratorPaths.quote, { data: Buffer.from(body), headers: { 'content-type': mediaType } });
    expect(response.status(), name).toBe(status);
    const payload = await response.json();
    expect(payload).toEqual({ error });
    transport.push({ name, status: response.status(), payload });
  }
  const exactLimit = await request.post(configuratorPaths.quote, {
    data: Buffer.from(JSON.stringify(configurations.desk).padEnd(2048)), headers: { 'content-type': 'application/json; charset=utf-8' },
  });
  expect(exactLimit.status()).toBe(200);
  expect(await exactLimit.json()).toStrictEqual(deskQuote);
  const wrongMethods = [];
  for (const { path, method, allow } of [
    { path: configuratorPaths.catalog, method: 'POST', allow: 'GET, HEAD' },
    { path: configuratorPaths.quote, method: 'GET', allow: 'POST' },
    { path: configuratorPaths.validate, method: 'PUT', allow: 'POST' },
  ]) {
    const response = await request.fetch(path, { method });
    expect(response.status()).toBe(405);
    expect(response.headers().allow).toBe(allow);
    expect(await response.json()).toEqual({ error: 'method_not_allowed' });
    wrongMethods.push({ path, method, status: response.status(), allow });
  }
  const head = await request.head(configuratorPaths.catalog);
  expect(head.status()).toBe(200);
  expect(await head.text()).toBe('');
  if (evidenceDir) await writeFile(join(evidenceDir, 'worker-http.json'), JSON.stringify({
    catalogStatus: catalog.status(), catalogVersion: data.catalogVersion, products: data.products.map((item: { id: string }) => item.id),
    desk: { status: desk.status(), quote: deskQuote }, cabinet: { status: cabinet.status(), quote: cabinetQuote },
    retry: { status: retry.status(), deterministic: true }, validated: { status: validation.status() }, rejected,
    transport, exactLimitBytes: 2048, exactLimitStatus: exactLimit.status(), wrongMethods, headStatus: head.status(),
  }, null, 2));
});

for (const locale of ['pl', 'en'] as const) {
  for (const width of [1440, 390] as const) {
    test('Product configurator works in ' + locale + ' at ' + width + 'px', async ({ page, baseURL }, testInfo) => {
      const pl = locale === 'pl';
      const desktop = width === 1440;
      const path = pl ? '/api-tests' : '/en/api-tests';
      const title = pl ? 'Konfigurator produktu' : 'Product configurator';
      if (baseURL && ['127.0.0.1', 'localhost'].includes(new URL(baseURL).hostname)) await isolateLocalNetwork(page);
      await page.setViewportSize({ width, height: desktop ? 1000 : 844 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const errors: string[] = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => {
        if (message.type() === 'error' && !/status of (409|422)/.test(message.text())) errors.push(message.text());
      });
      await page.route('**/api/metrics', route => route.fulfill({ status: 204 }));
      await page.goto(path + '?source=s03');
      const panel = page.getByRole('region', { name: title });
      const product = panel.getByRole('combobox', { name: pl ? 'Produkt' : 'Product', exact: true });
      await expect(product).toHaveValue('desk');
      const jump = page.getByRole('link', { name: pl ? 'Wypróbuj konfigurator produktu' : 'Try the product configurator' });
      await jump.press('Enter');
      await expect(page).toHaveURL(/\?source=s03#product-configurator$/);
      await expect(panel.getByRole('heading', { name: title })).toBeInViewport();
      await panel.focus();
      await page.keyboard.press('Tab');
      await expect(product).toBeFocused();
      expect(await product.evaluate(el => getComputedStyle(el).outlineWidth)).toBe('3px');

      const size = panel.getByRole('combobox', { name: pl ? 'Rozmiar' : 'Size', exact: true });
      const finish = panel.getByRole('combobox', { name: pl ? 'Wykończenie' : 'Finish', exact: true });
      const cable = panel.getByRole('combobox', { name: pl ? 'Prowadzenie kabli' : 'Cable management', exact: true });
      await expect(finish.locator('option[value="veneer"]')).toHaveAttribute('disabled', '');
      await expect(cable.locator('option[value="port"]')).toHaveAttribute('disabled', '');
      await expect(cable.locator('option[value="tray"]')).toHaveAttribute('disabled', '');
      await size.selectOption('wide');
      await expect(cable.locator('option[value="port"]')).not.toHaveAttribute('disabled', '');
      await finish.selectOption('veneer');
      await cable.selectOption('tray');
      await size.selectOption('compact');
      await expect(finish).toHaveValue('laminate');
      await expect(cable).toHaveValue('none');

      const configuration = desktop ? configurations.desk : configurations.cabinet;
      if (desktop) {
        await size.selectOption('wide');
        await finish.selectOption('veneer');
        await cable.selectOption('tray');
      } else {
        await product.selectOption('cabinet');
        await panel.getByRole('combobox', { name: pl ? 'Wysokość' : 'Height', exact: true }).selectOption('tall');
        await panel.getByRole('combobox', { name: pl ? 'Drzwi' : 'Doors', exact: true }).selectOption('glass');
        await panel.getByRole('combobox', { name: pl ? 'Zamek' : 'Lock', exact: true }).selectOption('key');
      }
      const calculate = panel.getByRole('button', { name: pl ? 'Oblicz wycenę' : 'Calculate quote' });
      const quoteRequest = page.waitForResponse(response => response.url().endsWith(configuratorPaths.quote));
      await calculate.press('Enter');
      const quoteResponse = await quoteRequest;
      expect(quoteResponse.status()).toBe(200);
      const quote = await quoteResponse.json();
      expect(quote).toEqual({
        ...configuration, demo: true, currency: 'PLN', totalCents: desktop ? 142500 : 169800, leadTimeDays: desktop ? 7 : 9,
      });
      const result = panel.getByTestId('product-configurator-result');
      await expect(result).toContainText('HTTP 200');
      await expect(result).toContainText('PLN');
      await expect(result).toContainText(pl ? (desktop ? '7 dni' : '9 dni') : (desktop ? '7 days' : '9 days'));
      const download = page.waitForEvent('download');
      await panel.getByRole('button', { name: pl ? 'Pobierz wycenę JSON' : 'Download JSON quote' }).click();
      const file = await download;
      expect(file.suggestedFilename()).toBe('product-configurator-demo-quote.json');
      const exported = testInfo.outputPath(file.suggestedFilename());
      await file.saveAs(exported);
      const exportedText = await readFile(exported, 'utf8');
      expect(JSON.parse(exportedText)).toEqual(quote);
      if (evidenceDir) await writeFile(join(evidenceDir, locale + '-' + width + '-quote.json'), exportedText);

      const invalid = page.waitForResponse(response => response.url().endsWith(configuratorPaths.validate));
      await panel.getByRole('button', { name: pl ? 'Wyślij niezgodne opcje' : 'Send incompatible options' }).click();
      expect((await invalid).status()).toBe(422);
      const example = panel.getByTestId('product-configurator-example-result');
      await expect(example).toContainText('HTTP 422');
      await expect(example).toContainText(pl ? 'wyklucza przelotkę' : 'cannot have a cable grommet');
      const stale = page.waitForResponse(response => response.url().endsWith(configuratorPaths.quote));
      await panel.getByRole('button', { name: pl ? 'Wyślij starszą wersję katalogu' : 'Send an older catalog version' }).click();
      expect((await stale).status()).toBe(409);
      await expect(example).toContainText('HTTP 409');
      await expect(example).toContainText('pim-demo/1');
      expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      expect(errors).toEqual([]);
      if (evidenceDir) await panel.screenshot({ path: join(evidenceDir, locale + '-' + width + '-configurator.png') });

      await page.goto(path + '#product-configurator');
      await expect(panel.getByRole('heading', { name: title })).toBeInViewport();
    });
  }
}

test('Product configurator can recover from a failed catalog and a stale active quote', async ({ page }) => {
  await page.route('**/api/metrics', route => route.fulfill({ status: 204 }));
  const catalogUrl = '**' + configuratorPaths.catalog;
  await page.route(catalogUrl, route => route.fulfill({ status: 503 }));
  await page.goto('/en/api-tests#product-configurator');
  const panel = page.getByRole('region', { name: 'Product configurator' });
  await expect(panel.getByRole('status')).toHaveText('The catalog could not be loaded.');
  const reload = panel.getByRole('button', { name: 'Reload catalog' });
  await page.unroute(catalogUrl);
  await reload.click();
  await expect(panel.getByRole('combobox', { name: 'Product', exact: true })).toHaveValue('desk');

  const calculate = panel.getByRole('button', { name: 'Calculate quote' });
  const result = panel.getByTestId('product-configurator-result');
  const download = panel.getByRole('button', { name: 'Download JSON quote' });
  // Simulate a version rollover between GET and POST without changing the built catalog.
  await page.route('**' + configuratorPaths.quote, route => route.fulfill({
    status: 409,
    json: { error: 'stale_catalog', catalogVersion: 'pim-demo/2' },
  }), { times: 1 });
  await calculate.click();
  await expect(result).toContainText('HTTP 409');
  await expect(result).toContainText('pim-demo/2');
  await expect(download).toHaveCount(0);
  await reload.click();
  await expect(calculate).toBeEnabled();
  await calculate.click();
  await expect(result).toContainText('HTTP 200');
  await expect(download).toBeVisible();
});

test('Product configurator rejects malformed HTTP 200 quotes before export', async ({ page }) => {
  await page.route('**/api/metrics', route => route.fulfill({ status: 204 }));
  await page.goto('/en/api-tests#product-configurator');
  const panel = page.getByRole('region', { name: 'Product configurator' });
  await panel.getByRole('combobox', { name: 'Size', exact: true }).selectOption('wide');
  await panel.getByRole('combobox', { name: 'Finish', exact: true }).selectOption('veneer');
  await panel.getByRole('combobox', { name: 'Cable management', exact: true }).selectOption('tray');
  const calculate = panel.getByRole('button', { name: 'Calculate quote' });
  const result = panel.getByTestId('product-configurator-result');
  const download = panel.getByRole('button', { name: 'Download JSON quote' });
  const valid = { ...configurations.desk, demo: true, currency: 'PLN', totalCents: 142500, leadTimeDays: 7 };
  for (const [label, malformed] of Object.entries({
    'negative amount': { ...valid, totalCents: -1 },
    'negative lead time': { ...valid, leadTimeDays: -2 },
    'unknown response field': { ...valid, extra: 'unexpected' },
    'array of options': { ...valid, options: ['wide', 'veneer', 'tray'] },
    'unknown option group': { ...valid, options: { size: 'wide', finish: 'veneer', unexpected: 'tray' } },
  })) {
    await page.route('**' + configuratorPaths.quote, route => route.fulfill({ status: 200, json: malformed }), { times: 1 });
    await calculate.click();
    await expect(result, label).toContainText('HTTP 200');
    await expect(result, label).toContainText('The API response could not be read.');
    await expect(download, label).toHaveCount(0);
  }
  await calculate.click();
  await expect(result).toContainText('Configuration accepted for quoting');
  await expect(download).toBeVisible();
});

test('Product configurator isolates a malformed catalog from the 12-scenario workspace', async ({ request, page }) => {
  const valid = await (await request.get(configuratorPaths.catalog)).json();
  const [desk, cabinet] = valid.products;
  const [firstGroup, ...otherGroups] = cabinet.groups;
  const [firstOption, ...otherOptions] = firstGroup.options;
  const malformed = [
    null,
    { ...cabinet, label: { pl: 'Szafka' } },
    { ...cabinet, groups: [{ ...firstGroup, options: [] }, ...otherGroups] },
    { ...cabinet, groups: [{
      ...firstGroup, options: [{ ...firstOption, requires: { group: 'future', option: 'unknown' } }, ...otherOptions],
    }, ...otherGroups] },
  ];
  await page.route('**/api/metrics', route => route.fulfill({ status: 204 }));
  await page.goto('/en/api-tests#product-configurator');
  const panel = page.getByRole('region', { name: 'Product configurator' });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const catalogUrl = '**' + configuratorPaths.catalog;
  for (const product of malformed) {
    await page.route(catalogUrl, route => route.fulfill({
      status: 200, json: { ...valid, products: [desk, product] },
    }));
    await page.reload();
    await expect(panel.getByRole('status')).toHaveText('The catalog could not be loaded.');
    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.getByTestId('contract-version')).toHaveText('target-order-response/1.2');
    await page.unroute(catalogUrl);
  }
  await panel.getByRole('button', { name: 'Reload catalog' }).click();
  await expect(panel.getByRole('combobox', { name: 'Product', exact: true })).toHaveValue('desk');
  expect(errors).toEqual([]);
});

test('Product configurator releases stalled catalog and quote requests for retry', async ({ page }) => {
  test.setTimeout(35_000);
  await page.route('**/api/metrics', route => route.fulfill({ status: 204 }));
  const catalogUrl = '**' + configuratorPaths.catalog;
  let releaseCatalog = () => {};
  const stalledCatalog = new Promise<void>(resolve => { releaseCatalog = resolve; });
  await page.route(catalogUrl, async route => {
    await stalledCatalog;
    await route.abort().catch(() => {});
  });
  await page.goto('/en/api-tests#product-configurator');
  const panel = page.getByRole('region', { name: 'Product configurator' });
  try {
    await expect(panel.getByRole('status')).toHaveText('Loading the catalog…');
    await expect(panel.getByRole('status')).toHaveText('The catalog could not be loaded.', { timeout: 11_000 });
    await expect(page.getByTestId('contract-version')).toHaveText('target-order-response/1.2');
  } finally {
    releaseCatalog();
    await page.unroute(catalogUrl);
  }
  await panel.getByRole('button', { name: 'Reload catalog' }).click();

  let releaseQuote = () => {};
  await page.route('**' + configuratorPaths.quote, async route => {
    await new Promise<void>(resolve => { releaseQuote = resolve; });
    await route.abort().catch(() => {});
  }, { times: 1 });
  const calculate = panel.getByRole('button', { name: 'Calculate quote' });
  const result = panel.getByTestId('product-configurator-result');
  await calculate.click();
  try {
    await expect(calculate).toBeDisabled();
    await expect(result).toHaveText('Checking with the API…');
    await expect(result).toHaveText('The API response could not be read. Try again.', { timeout: 11_000 });
  } finally {
    releaseQuote();
  }
  await expect(calculate).toBeEnabled();
  await calculate.click();
  await expect(result).toContainText('Configuration accepted for quoting');
});

test('Product configurator withdraws a quote when a rejection exposes a new catalog version', async ({ page }) => {
  await page.route('**/api/metrics', route => route.fulfill({ status: 204 }));
  await page.goto('/en/api-tests#product-configurator');
  const panel = page.getByRole('region', { name: 'Product configurator' });
  const calculate = panel.getByRole('button', { name: 'Calculate quote' });
  const download = panel.getByRole('button', { name: 'Download JSON quote' });
  const sendStale = panel.getByRole('button', { name: 'Send an older catalog version' });
  const example = panel.getByTestId('product-configurator-example-result');
  await calculate.click();
  await expect(download).toBeVisible();

  await sendStale.click();
  await expect(example).toContainText('pim-demo/1');
  await expect(download).toBeVisible();
  await expect(calculate).toBeEnabled();

  await page.route('**' + configuratorPaths.quote, route => route.fulfill({
    status: 409, json: { error: 'stale_catalog', catalogVersion: 'pim-demo/2' },
  }), { times: 1 });
  await sendStale.click();
  await expect(example).toContainText('pim-demo/2');
  await expect(download).toHaveCount(0);
  await expect(calculate).toBeDisabled();
  await panel.getByRole('button', { name: 'Reload catalog' }).click();
  await expect(calculate).toBeEnabled();
  await expect(example).toBeEmpty();
  await calculate.click();
  await expect(download).toBeVisible();
});

test('Product configurator opens from both documented location fragments', async ({ page }) => {
  await isolateLocalNetwork(page);
  for (const [path, title] of [
    ['/api-tests#product-configurator', 'Konfigurator produktu'],
    ['/en/api-tests#product-configurator', 'Product configurator'],
  ]) {
    const catalog = page.waitForResponse(response => response.url().endsWith(configuratorPaths.catalog));
    await page.goto(path);
    expect((await catalog).status()).toBe(200);
    await expect(page.getByRole('heading', { name: title })).toBeInViewport();
  }
});
