import {
  ACCESS, CATEGORIES, DirectoryError, fields, invalid, LIMITS, option, parseBackup, parseCommand,
  plainText, projectDirectory, createDirectory, makeBackup, validId, validSlug, type DirectoryFilters, type Locale,
} from './model';
import {DIRECTORY_PATH, created, desk, detail, directory, errorPage, href, landing, layout, tr} from './pages';
import {DirectoryRepository, isSecret, workspaceView} from './storage';

type Limiter = { limit(options: {key: string}): Promise<{success: boolean}> };
interface Bindings {
  DB: D1Database;
  LAB_MUTATIONS: Limiter;
  LAB_READS: Limiter;
  DESTINATION_DIRECTORY_STORAGE?: string;
}

export const isDirectoryPath = (path: string) => path === DIRECTORY_PATH || path.startsWith(DIRECTORY_PATH + '/');
const loopback = new Set(['127.0.0.1', 'localhost', '[::1]']);
const NO_INDEX = 'noindex, nofollow';
const DOCUMENT_POLICY = "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";

function reply(body: string | null, status: number, contentType: string, extra?: Record<string, string>) {
  return new Response(body, {
    status,
    headers: {
      'content-type': contentType, 'cache-control': 'no-store', 'x-robots-tag': NO_INDEX,
      'content-security-policy': DOCUMENT_POLICY, 'x-content-type-options': 'nosniff', vary: 'Accept',
      ...extra,
    },
  });
}

const redirect = (location: string, status = 303, extra?: Record<string, string>) =>
  reply(null, status, 'text/plain; charset=utf-8', {location, ...extra});

function sessionCookie(url: URL, value?: string, maxAge = 0) {
  const name = url.protocol === 'https:' ? '__Host-destination_directory' : 'destination_directory_local';
  if (value !== undefined) {
    return `${name}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${url.protocol === 'https:' ? '; Secure' : ''}`;
  }
  return name;
}

function readCookie(request: Request, name: string) {
  const matches = (request.headers.get('cookie') ?? '').split(';').map(part => part.trim())
    .filter(part => part.startsWith(name + '='));
  return matches.length === 1 ? matches[0].slice(name.length + 1) : null;
}

function uniqueParameters(query: URLSearchParams) {
  const result: Record<string, string> = Object.create(null);
  for (const [key, value] of query) {
    if (Object.hasOwn(result, key)) throw new DirectoryError(400, 'malformed');
    result[key] = value;
  }
  return result;
}

function checkQuery(query: Record<string, string>, allowed: readonly string[]) {
  fields(query, [], 'query', ['lang', ...allowed]);
  if (query.lang !== undefined) option(query.lang, ['en', 'pl'], 'lang');
}

function getFilters(query: Record<string, string>): DirectoryFilters {
  return {
    ...(query.q ? {q: plainText(query.q, LIMITS.search, 'q', false, true)} : {}),
    ...(query.category ? {category: option(query.category, CATEGORIES, 'category')} : {}),
    ...(query.access ? {access: option(query.access, ACCESS, 'access')} : {}),
  };
}

async function bodyText(request: Request, limit: number) {
  const length = request.headers.get('content-length');
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > limit)) {
    throw new DirectoryError(413, 'payload_too_large');
  }
  const reader = request.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder('utf-8', {fatal: true});
  let result = '';
  let size = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) return result + decoder.decode();
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new DirectoryError(413, 'payload_too_large');
      }
      result += decoder.decode(value, {stream: true});
    }
  } catch (error) {
    if (error instanceof DirectoryError) throw error;
    throw new DirectoryError(400, 'malformed');
  } finally {
    reader.releaseLock();
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new DirectoryError(400, 'malformed');
  }
}

function parseForm(text: string) {
  try {
    // Reject malformed percent escapes and invalid UTF-8 before URLSearchParams decodes them permissively.
    decodeURIComponent(text);
  } catch {
    throw new DirectoryError(400, 'malformed');
  }
  return uniqueParameters(new URLSearchParams(text));
}

async function input(request: Request, limit = 12_288, restore = false) {
  const type = (request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  if (type === 'application/json') {
    return {value: parseJson(await bodyText(request, limit)), form: false};
  }
  if (type === 'application/x-www-form-urlencoded') {
    // URL-encoded UTF-8 bytes use up to three ASCII bytes each (percent encoding).
    const form = parseForm(await bodyText(request, limit * 3 + 1024));
    if (restore) {
      const {backup} = fields(form, ['backup'], 'backup');
      if (typeof backup !== 'string') return invalid('backup');
      if (new TextEncoder().encode(backup).length > limit) throw new DirectoryError(413, 'payload_too_large');
      return {value: parseJson(backup), form: true};
    }
    return {value: form, form: true};
  }
  throw new DirectoryError(415, 'unsupported_media');
}

function parseNativeCommand(value: unknown) {
  const {action} = value as Record<string, string>;
  const target = action === 'add' ? [] : ['placeId', 'revisionId'];
  const editing = action === 'add' || action === 'save';
  const content = editing
    ? ['slug', 'category', 'access', 'website', 'en.title', 'en.summary', 'en.details', 'pl.title', 'pl.summary', 'pl.details']
    : [];
  const form = fields(value, ['action', 'expectedVersion', 'operationId', ...target, ...content], 'command');
  const {expectedVersion, ...rest} = form;
  const version = typeof expectedVersion === 'string' && /^\d+$/.test(expectedVersion) ? Number(expectedVersion) : expectedVersion;
  for (const key of content) delete rest[key];
  return parseCommand({
    ...rest, expectedVersion: version,
    ...(editing ? {place: {
      slug: form.slug, category: form.category, access: form.access, website: form.website,
      en: {title: form['en.title'], summary: form['en.summary'], details: form['en.details']},
      pl: {title: form['pl.title'], summary: form['pl.summary'], details: form['pl.details']},
    }} : {}),
  });
}

export async function destinationDirectory(request: Request, env: Bindings): Promise<Response> {
  const url = new URL(request.url);
  const wantsJson = (request.headers.get('accept') ?? '').includes('application/json');
  const method = request.method === 'HEAD' ? 'GET' : request.method;
  const path = url.pathname.slice(DIRECTORY_PATH.length).replace(/\/$/, '') || '/';
  const locale: Locale = url.searchParams.get('lang') === 'en' ? 'en' : 'pl';
  const parts = path.split('/');
  const id = parts[1] === 'w' && validId(parts[2]) ? parts[2] : undefined;
  const durable = env.DESTINATION_DIRECTORY_STORAGE === 'durable';
  const cookie = readCookie(request, sessionCookie(url));
  const json = (body: unknown, status = 200, extra?: Record<string, string>) =>
    reply(request.method === 'HEAD' ? null : JSON.stringify(body), status, 'application/json; charset=utf-8', extra);
  const html = (heading: string, body: string, status = 200, extra?: Record<string, string>, languagePath = path, switchParams?: Record<string, string>) =>
    reply(request.method === 'HEAD' ? null : layout(locale, languagePath, heading, body, durable, switchParams),
      status, 'text/html; charset=utf-8', extra);

  try {
    if (durable && !loopback.has(url.hostname)) throw new DirectoryError(404, 'not_found');
    if (url.protocol !== 'https:' && !loopback.has(url.hostname)) throw new DirectoryError(403, 'https_required');
    if (method === 'POST' && request.headers.get('origin') !== url.origin) throw new DirectoryError(403, 'cross_origin');
    if (method !== 'GET' && method !== 'POST') throw new DirectoryError(405, 'method_not_allowed');
    const limiter = method === 'POST' ? env.LAB_MUTATIONS : env.LAB_READS;
    if (!(await limiter.limit({key: 'destination-directory:' + (request.headers.get('cf-connecting-ip') ?? 'local')})).success) {
      throw new DirectoryError(429, 'rate_limited');
    }
    const query = uniqueParameters(url.searchParams);
    const repository = new DirectoryRepository(env.DB, env.DESTINATION_DIRECTORY_STORAGE);

    if (['/create', '/restore', '/login', '/logout'].includes(path)) {
      if (method !== 'POST') throw new DirectoryError(405, 'method_not_allowed');
      checkQuery(query, []);
      if (path === '/logout') {
        fields((await input(request, 1024)).value, [], 'logout');
        await repository.logout(cookie);
        const headers = {'set-cookie': sessionCookie(url, '')};
        return wantsJson ? json({signedOut: true}, 200, headers) : redirect(href('/', locale), 303, headers);
      }
      if (path === '/login') {
        const {value} = await input(request);
        const {workspaceId, key} = fields(value, ['workspaceId', 'key'], 'login');
        if (!validId(workspaceId) || !isSecret(key)) throw new DirectoryError(401, 'invalid_key');
        const session = await repository.login(workspaceId, key, cookie);
        const headers = {'set-cookie': sessionCookie(url, session.token, session.maxAge)};
        return wantsJson ? json({workspaceId, role: session.role}, 200, headers) :
          redirect(href('/w/' + workspaceId + '/desk', locale), 303, headers);
      }
      const {value} = await input(request, path === '/restore' ? LIMITS.backupBytes : 1024, path === '/restore');
      const backup = path === '/restore' ? parseBackup(value) : undefined;
      if (path === '/create') fields(value, [], 'creation');
      const result = await repository.create(backup);
      return wantsJson ? json(result, 201) :
        html(tr(locale, 'Workspace created', 'Utworzono przestrzeń'), created(locale, result.id, result.keys), 201, undefined, '/');
    }

    if (path === '/') {
      if (method !== 'GET') throw new DirectoryError(405, 'method_not_allowed');
      checkQuery(query, ['workspace']);
      if (query.workspace && !validId(query.workspace)) return invalid('workspace');
      return html(tr(locale, 'Destination directory', 'Katalog miejsc'), landing(locale, query.workspace), 200, undefined, '/',
        query.workspace ? {workspace: query.workspace} : {});
    }

    const workspacePath = id ? '/w/' + id : '';
    const action = id ? parts[3] : parts[1];
    const target = id ? parts[4] : parts[2];
    const correctDepth = parts.length === (id ? 4 : 2) || parts.length === (id ? 5 : 3);
    if (!correctDepth || (parts[1] === 'w' && !id) || !action || target === '') throw new DirectoryError(404, 'not_found');

    if (action === 'places') {
      if (method !== 'GET') throw new DirectoryError(405, 'method_not_allowed');
      checkQuery(query, target ? [] : ['q', 'category', 'access']);
      if (target && !validSlug(target)) throw new DirectoryError(404, 'not_found');
      const filters = getFilters(query);
      const state = id ? (await repository.workspace(id)).data.directory : createDirectory();
      const places = projectDirectory(state, locale, filters);
      if (target) {
        const place = places.find(place => place.slug === target);
        if (!place) throw new DirectoryError(404, 'not_found');
        return wantsJson ? json({place}) : html(place.title, detail(locale, workspacePath + '/places', place));
      }
      return wantsJson ? json({places, count: places.length}) :
        html(tr(locale, 'Find a place to visit', 'Znajdź miejsce do odwiedzenia'), directory(locale, id ?? null, filters, places),
          200, undefined, path, {...filters});
    }

    if (!id || !['desk', 'commands', 'backup'].includes(action) || (action !== 'desk' && target)) {
      throw new DirectoryError(404, 'not_found');
    }
    if (method !== (action === 'commands' ? 'POST' : 'GET')) throw new DirectoryError(405, 'method_not_allowed');
    checkQuery(query, action === 'desk' ? ['updated'] : []);
    if (query.updated !== undefined && query.updated !== '1') return invalid('updated');
    const session = await repository.authenticate(cookie, id);
    if (action === 'commands') {
      const {value, form} = await input(request);
      const command = form ? parseNativeCommand(value) : parseCommand(value);
      const result = await repository.mutate(session, command);
      const targetPath = command.action === 'add' ? '/desk' : '/desk/' + command.placeId;
      return wantsJson ? json(result) : redirect(href(workspacePath + targetPath, locale, {updated: '1'}));
    }
    if (action === 'backup' && session.role !== 'publisher') throw new DirectoryError(403, 'role_forbidden');
    const workspace = await repository.workspace(id);
    const state = workspace.data.directory;
    if (action === 'backup') {
      return reply(request.method === 'HEAD' ? null : JSON.stringify(makeBackup(state)), 200, 'application/json; charset=utf-8',
        {'content-disposition': 'attachment; filename="destination-directory.json"'});
    }
    if (target === 'new' && session.role !== 'editor') throw new DirectoryError(403, 'role_forbidden');
    const selection = target === 'new' ? 'new' : target ? state.places.find(place => place.id === target) : null;
    if (target && !selection) throw new DirectoryError(404, 'not_found');
    if (wantsJson) return json({workspace: workspaceView(workspace), role: session.role});
    return html(tr(locale, 'Editorial desk', 'Panel redakcyjny'), desk(locale, id, session.role, state, selection ?? null, query.updated === '1'));
  } catch (error) {
    const problem = error instanceof DirectoryError ? error : new DirectoryError(503, 'unavailable');
    const headers: Record<string, string> = problem.status === 429 ? {'retry-after': '60'} : {};
    if (problem.status === 405) headers.allow = ['/create', '/restore', '/login', '/logout'].includes(path) ||
      path.endsWith('/commands') ? 'POST' : 'GET, HEAD';
    return wantsJson
      ? reply(request.method === 'HEAD' ? null : JSON.stringify({error: problem.code, ...(problem.field ? {field: problem.field} : {})}),
        problem.status, 'application/json; charset=utf-8', headers)
      : html(tr(locale, 'Request error', 'Błąd żądania'), errorPage(locale, problem.code, problem.field, id), problem.status, headers, '/');
  }
}
