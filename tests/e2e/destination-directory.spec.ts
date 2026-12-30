import {expect, test, type APIRequestContext} from '@playwright/test';
import type {DirectoryState, Place, Role} from '../../worker/destination-directory/model';

const base = '/demos/destination-directory';
const useJson = {accept: 'application/json'};
const workspacePath = (id: string) => base + '/w/' + id;
const get = (http: APIRequestContext, path: string) => http.get(path, {headers: useJson});
const post = (http: APIRequestContext, path: string, origin: string, data: unknown) =>
  http.post(path, {headers: {...useJson, origin, 'content-type': 'application/json'}, data});
const operation = (state: DirectoryState, action: string, place?: Place) => ({
  action, expectedVersion: state.version, operationId: crypto.randomUUID(),
  placeId: state.places[0].id, revisionId: state.places[0].current.id, ...(place ? {place} : {}),
});
const payload = (place: Place, slug = 'harbor-study-room'): Place => ({
  ...place, slug, category: 'museum', access: 'step-free', website: 'https://example.org/places/harbor',
  en: {title: 'Harbor Study Room', summary: 'A new fictional place for testing.', details: 'Approach from the level path.'},
  pl: {title: 'Sala Badawcza Portu', summary: 'Nowe fikcyjne miejsce do testu.', details: 'Dojście po płaskiej ścieżce.'},
});

interface Created {id: string; keys: Record<Role, string>; expiresAt: number | null}

async function newWorkspace(http: APIRequestContext, origin: string): Promise<Created> {
  const response = await post(http, base + '/create', origin, {});
  expect(response.status()).toBe(201);
  return response.json();
}

async function lastState(http: APIRequestContext, id: string): Promise<DirectoryState> {
  const response = await get(http, workspacePath(id) + '/desk');
  expect(response.status()).toBe(200);
  return (await response.json()).workspace;
}

async function signIn(http: APIRequestContext, origin: string, workspace: Created, role: Role) {
  const response = await post(http, base + '/login', origin, {workspaceId: workspace.id, key: workspace.keys[role]});
  expect(response.status()).toBe(200);
  expect((await response.json()).role).toBe(role);
  const cookie = response.headers()['set-cookie'] ?? '';
  // Check attributes without printing a token in failure diffs.
  expect(/HttpOnly/i.test(cookie) && /SameSite=Strict/i.test(cookie)).toBe(true);
  expect(/destination_directory_local=/.test(cookie)).toBe(true);
}

test.use({javaScriptEnabled: false, trace: 'off', screenshot: 'off', video: 'off'});
test.beforeEach(({baseURL}) => {
  const url = new URL(baseURL!);
  test.skip(!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname), 'Use this fixture against a local, isolated D1 runtime.');
});

test('native forms edit, review, publish and roll back without JavaScript', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  const response = await page.goto(base + '/?lang=en');
  expect(response?.headers()['x-robots-tag']).toContain('noindex');
  await page.getByRole('button', {name: 'Create workspace'}).click();
  await expect(page.getByRole('heading', {name: 'Workspace created'})).toBeVisible();
  const id = await page.getByTestId('workspace-id').inputValue();
  const keys = {
    editor: await page.getByTestId('editor-key').inputValue(),
    reviewer: await page.getByTestId('reviewer-key').inputValue(),
    publisher: await page.getByTestId('publisher-key').inputValue(),
  };
  expect(new Set(Object.values(keys)).size).toBe(3);
  const visitor = workspacePath(id) + '/places';

  async function role(roleName: Role) {
    await page.goto(base + '/?lang=en&workspace=' + id + '#sign-in');
    await page.getByLabel('Role key').evaluate((element, value) => (element as HTMLInputElement).value = value, keys[roleName]);
    await page.getByRole('button', {name: 'Sign in', exact: true}).click();
    await expect(page.getByRole('heading', {name: 'Editorial desk'})).toBeVisible();
    expect((await page.context().cookies()).some(cookie => cookie.name === 'destination_directory_local' &&
      cookie.httpOnly && cookie.sameSite === 'Strict')).toBe(true);
    await expect(page.getByTestId('editor-key')).toHaveCount(0);
  }

  await role('editor');
  await page.getByRole('link', {name: 'Alder Boardwalk', exact: true}).click();
  const entryUrl = page.url();
  const english = page.getByRole('group', {name: 'English'});
  await english.getByLabel('Title').fill('Reeds Learning Walk');
  await page.getByRole('group', {name: 'Polski'}).getByLabel('Tytuł').fill('Trzcinowa Ścieżka Edukacyjna');
  await english.getByLabel('Visitor details').fill('Synthetic path.\n' + '訪'.repeat(664));
  await page.getByRole('group', {name: 'Polski'}).getByLabel('Informacje dla odwiedzających').fill('Szkic trasy.\n' + '園'.repeat(667));
  await page.getByLabel('Example website (optional)').fill('https://example.org/reeds');
  await page.getByLabel('Place URL slug').fill('reeds-learning-walk');
  await page.getByRole('combobox', {name: 'Category', exact: true}).selectOption('family');
  await page.getByRole('combobox', {name: 'Accessibility', exact: true}).selectOption('step-free');
  await page.getByRole('button', {name: 'Save draft'}).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toHaveText('Change saved.');
  await expect(page.getByRole('heading', {name: 'Reeds Learning Walk'})).toBeVisible();
  expect((await page.request.get(visitor + '/reeds-learning-walk?lang=en')).status()).toBe(404);
  expect((await page.request.get(visitor + '/alder-boardwalk?lang=en')).status()).toBe(200);

  await page.getByRole('button', {name: 'Submit for review'}).click();
  await expect(page.getByText('Awaiting review', {exact: true})).toBeVisible();
  await page.getByRole('button', {name: 'Sign out'}).click();
  await role('reviewer');
  await page.goto(entryUrl);
  await expect(page.getByText('https://example.org/reeds', {exact: true})).toBeVisible();
  await expect(page.getByRole('button', {name: 'Publish approved revision'})).toHaveCount(0);
  await page.getByRole('button', {name: 'Approve revision'}).click();
  await expect(page.getByText('Approved', {exact: true})).toBeVisible();
  await page.getByRole('button', {name: 'Sign out'}).click();

  await role('publisher');
  await expect(page.getByRole('link', {name: 'Download JSON backup'})).toBeVisible();
  await page.goto(entryUrl);
  await page.getByRole('button', {name: 'Publish approved revision'}).click();
  await page.getByRole('link', {name: 'Open visitor directory'}).click();
  await page.getByLabel('Search places').fill('Reeds Learning');
  await page.getByLabel('Category').selectOption('family');
  await page.getByLabel('Accessibility').selectOption('step-free');
  await page.getByRole('button', {name: 'Show places'}).click();
  await expect(page.getByRole('heading', {name: 'Places found · 1'})).toBeVisible();
  await page.getByRole('link', {name: 'Reeds Learning Walk'}).click();
  await page.getByRole('link', {name: 'Polski'}).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'pl');
  await expect(page.getByRole('heading', {name: 'Trzcinowa Ścieżka Edukacyjna'})).toBeVisible();
  await page.goto(entryUrl);
  await page.getByRole('button', {name: 'Restore previous public revision'}).click();
  await expect(page.getByRole('link', {name: 'Alder Boardwalk'})).toBeVisible();
  expect((await page.request.get(visitor + '/reeds-learning-walk?lang=en')).status()).toBe(404);
});

for (const locale of ['en', 'pl'] as const) {
  for (const width of [390, 1440]) {
    test(`visible labels, keyboard, empty and error states in ${locale} at ${width}px`, async ({page}) => {
      await page.setViewportSize({width, height: 844});
      await page.goto(base + '/places?lang=' + locale);
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      await page.keyboard.press('Tab');
      await expect(page.getByRole('link', {name: locale === 'en' ? 'Skip to content' : 'Przejdź do treści'})).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('main')).toBeFocused();
      const search = page.getByLabel(locale === 'en' ? 'Search places' : 'Szukaj miejsc');
      await search.fill('Fictional nowhere');
      await page.getByRole('button', {name: locale === 'en' ? 'Show places' : 'Pokaż miejsca'}).click();
      await expect(page.getByText(locale === 'en' ? 'No places match these filters.' : 'Brak miejsc pasujących do filtrów.', {exact: false})).toBeVisible();
      await page.getByRole('link', {name: locale === 'en' ? 'Clear filters' : 'Wyczyść filtry'}).click();
      await expect(page.getByRole('listitem')).toHaveCount(5);
      const sizes = await page.locator('html').evaluate(node => [node.scrollWidth, node.clientWidth]);
      expect(sizes[0]).toBeLessThanOrEqual(sizes[1]);
      const notFound = await page.goto(base + '/places/nonexistent?lang=' + locale);
      expect(notFound?.status()).toBe(404);
      await expect(page.getByRole('alert')).toBeVisible();
    });
  }
}

test('links both directory locales to the hosted Work case', async ({page}) => {
  for (const [locale, casePath] of [['pl', '/projects/content-desk'], ['en', '/en/projects/content-desk']]) {
    await page.goto(base + '/places?lang=' + locale);
    await expect(page.locator('footer').getByRole('link')).toHaveAttribute('href', casePath);
    for (const method of ['GET', 'HEAD']) {
      const response = await page.request.fetch(casePath + '?next=https://example.com', {method, maxRedirects: 0});
      expect(response.status()).toBe(302);
      expect(response.headers().location).toBe('https://work.matiushkin.com' + casePath);
    }
  }
  expect((await page.request.get('/en/projects/content-desk-preview', {maxRedirects: 0})).status()).toBe(404);
});

test('D1 enforces capabilities, exact approval, CAS and backup isolation over HTTP', async ({request, playwright, baseURL}) => {
  const origin = new URL(baseURL!).origin;
  const [editor, reviewer, publisher, newcomer] = await Promise.all(
    Array.from({length: 4}, () => playwright.request.newContext({baseURL})),
  );
  try {
    const source = await newWorkspace(request, origin);
    const other = await newWorkspace(request, origin);
    if (process.env.DIRECTORY_DURABLE_E2E === '1') expect(source.expiresAt).toBeNull();
    else expect(typeof source.expiresAt).toBe('number');
    const path = workspacePath(source.id);
    const visitor = path + '/places?lang=en';
    const commandPath = path + '/commands';
    await Promise.all([
      signIn(editor, origin, source, 'editor'), signIn(reviewer, origin, source, 'reviewer'),
      signIn(publisher, origin, source, 'publisher'),
    ]);

    const state = await lastState(editor, source.id);
    const place = payload(state.places[0].current.place);
    const edit = operation(state, 'save', place);
    const parallel = operation(state, 'save', {...place, en: {...place.en, details: 'Another completely synthetic approach.'}});
    expect((await post(request, commandPath, origin, edit)).status()).toBe(401);
    expect((await post(editor, commandPath, 'https://example.org', edit)).status()).toBe(403);
    expect((await post(editor, workspacePath(other.id) + '/commands', origin, edit)).status()).toBe(403);
    expect((await post(editor, commandPath, origin, {...edit, role: 'publisher'})).status()).toBe(422);
    expect((await post(editor, commandPath, origin, operation(state, 'publish'))).status()).toBe(403);
    expect((await get(reviewer, path + '/backup')).status()).toBe(403);
    const wire = await editor.post(commandPath, {
      headers: {...useJson, origin, 'content-type': 'application/json'},
      data: Buffer.from('{"action":'),
    });
    expect(wire.status()).toBe(400);
    const large = await post(editor, commandPath, origin, {payload: 'x'.repeat(13_000)});
    expect(large.status()).toBe(413);

    const attempts = await Promise.all([edit, parallel].map(command => post(editor, commandPath, origin, command)));
    expect(attempts.map(response => response.status()).sort()).toEqual([200, 409]);
    const winner = attempts[0].ok() ? edit : parallel;
    const repeated = await post(editor, commandPath, origin, winner);
    expect(repeated.status()).toBe(200);
    expect(await repeated.json()).toEqual({replayed: true, version: state.version + 1});
    expect((await post(editor, commandPath, origin, {...winner, place: {...place, slug: 'alternate-place'}})).status()).toBe(409);

    const draft = await lastState(editor, source.id);
    expect(draft.version).toBe(state.version + 1);
    expect((await get(request, path + '/places/harbor-study-room')).status()).toBe(404);
    for (const filters of ['&q=Harbor', '&category=museum&access=step-free']) {
      const projection = await (await get(request, visitor + filters)).json();
      expect(projection.places.some((item: Place) => item.slug === 'harbor-study-room')).toBe(false);
    }
    expect((await post(editor, commandPath, origin, operation(draft, 'submit'))).status()).toBe(200);
    const submitted = await lastState(reviewer, source.id);
    const approve = operation(submitted, 'approve');
    expect((await post(reviewer, commandPath, origin, {...approve, revisionId: state.places[0].current.id})).status()).toBe(409);
    expect((await post(reviewer, commandPath, origin, approve)).status()).toBe(200);
    const approved = await lastState(publisher, source.id);
    expect((await post(publisher, commandPath, origin, operation(approved, 'publish'))).status()).toBe(200);
    const published = await (await get(request, visitor)).json();
    expect(published.places.some((item: Place) => item.slug === 'harbor-study-room')).toBe(true);
    expect((await get(request, path + '/places/alder-boardwalk')).status()).toBe(404);
    const publicEnglish = (await get(request, path + '/places/harbor-study-room?lang=en'));
    const publicPolish = (await get(request, path + '/places/harbor-study-room?lang=pl'));
    expect((await publicEnglish.json()).place.title).toBe('Harbor Study Room');
    expect((await publicPolish.json()).place.title).toBe('Sala Badawcza Portu');

    const live = await lastState(editor, source.id);
    expect((await post(editor, commandPath, origin, operation(live, 'save', {...place, slug: 'reviewed-after-backup'}))).status()).toBe(200);
    expect((await post(editor, commandPath, origin, operation(await lastState(editor, source.id), 'submit'))).status()).toBe(200);
    expect((await post(reviewer, commandPath, origin, operation(await lastState(reviewer, source.id), 'approve'))).status()).toBe(200);

    const backupResponse = await get(publisher, path + '/backup');
    expect(backupResponse.status()).toBe(200);
    expect(backupResponse.headers()['content-disposition']).toContain('attachment');
    const backupText = await backupResponse.text();
    expect(Object.values(source.keys).some(key => backupText.includes(key))).toBe(false);
    expect(/"keyHashes"|"roles"|"approved"|"operationId"/.test(backupText)).toBe(false);
    const backup = JSON.parse(backupText);
    expect((await post(request, base + '/restore', origin, {...backup, places: [...backup.places, backup.places[0]]})).status()).toBe(422);
    expect(await (await get(request, visitor)).json()).toEqual(published);
    expect(await (await get(publisher, path + '/backup')).text()).toBe(backupText);

    const restoredResponse = await post(request, base + '/restore', origin, backup);
    expect(restoredResponse.status()).toBe(201);
    const restored: Created = await restoredResponse.json();
    expect(restored.id).not.toBe(source.id);
    expect(Object.values(restored.keys).some(key => Object.values(source.keys).includes(key))).toBe(false);
    expect((await get(publisher, workspacePath(restored.id) + '/desk')).status()).toBe(403);
    expect((await post(newcomer, base + '/login', origin, {workspaceId: restored.id, key: source.keys.publisher})).status()).toBe(401);
    await signIn(newcomer, origin, restored, 'publisher');
    const recovered = await lastState(newcomer, restored.id);
    expect(recovered.places[0].status).toBe('draft');
    expect(recovered.places[0].current.place.slug).toBe('reviewed-after-backup');
    expect(await (await get(request, workspacePath(restored.id) + '/places?lang=en')).json()).toEqual(published);
    expect((await post(newcomer, workspacePath(restored.id) + '/commands', origin, operation(recovered, 'publish'))).status()).toBe(409);
  } finally {
    await Promise.all([editor, reviewer, publisher, newcomer].map(client => client.dispose()));
  }
});
