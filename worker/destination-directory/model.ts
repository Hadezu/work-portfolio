export const ROLES = ['editor', 'reviewer', 'publisher'] as const;
export const CATEGORIES = ['nature', 'museum', 'heritage', 'family'] as const;
export const ACCESS = ['step-free', 'partly-step-free', 'unverified'] as const;
export const LIMITS = {
  places: 16, sessions: 16, replays: 64, lifetime: 86_400,
  title: 100, summary: 220, details: 680, slug: 56, search: 80,
  backupBytes: 96_000, workspaceBytes: 116_000,
} as const;

export type Role = typeof ROLES[number];
export type Locale = 'en' | 'pl';
export type Category = typeof CATEGORIES[number];
export type Access = typeof ACCESS[number];

interface PlaceTranslation {
  title: string;
  summary: string;
  details: string;
}

export interface Place {
  slug: string;
  category: Category;
  access: Access;
  website?: string;
  en: PlaceTranslation;
  pl: PlaceTranslation;
}

interface Revision { id: string; place: Place }

export interface DirectoryEntry {
  id: string;
  status: 'draft' | 'submitted' | 'approved' | 'published';
  current: Revision;
  published: Revision | null;
  previous: Revision | null;
}

export interface DirectoryState {
  version: number;
  places: DirectoryEntry[];
}

interface BackupEntry {
  current: Place;
  published: Place | null;
  previous: Place | null;
}

interface Backup {
  schema: 'destination-directory-v1';
  places: BackupEntry[];
}

export interface DirectoryFilters {
  q?: string;
  category?: Category;
  access?: Access;
}

const ACTION_ROLES = {
  add: 'editor', save: 'editor', submit: 'editor',
  approve: 'reviewer', publish: 'publisher', rollback: 'publisher',
} as const;
type Action = keyof typeof ACTION_ROLES;
type TargetAction = Exclude<Action, 'add' | 'save'>;
interface CommandIdentity { expectedVersion: number; operationId: string }
interface CommandTarget { placeId: string; revisionId: string }
export type DirectoryCommand = CommandIdentity & (
  { action: 'add'; place: Place } |
  ({ action: 'save'; place: Place } & CommandTarget) |
  ({ action: TargetAction } & CommandTarget)
);

export class DirectoryError extends Error {
  constructor(public readonly status: number, public readonly code: string, public readonly field?: string) {
    super(code);
  }
}

export const invalid = (field: string): never => { throw new DirectoryError(422, 'validation_failed', field); };
export const validId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);

export const validSlug = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= LIMITS.slug && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);

export function fields(value: unknown, required: readonly string[], label: string, optional: readonly string[] = []) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid(label);
  const object = value as Record<string, unknown>;
  if (required.some(key => !Object.hasOwn(object, key)) ||
      Object.keys(object).some(key => !required.includes(key) && !optional.includes(key))) return invalid(label);
  return object;
}

const privateLookingText = /@|(?:https?:\/\/|www\.)|(?:\+?\d[(). -]*){7,}/iu;

export function plainText(value: unknown, maximum: number, field: string, multiline = false, empty = false) {
  if (typeof value !== 'string') return invalid(field);
  const normalized = value.normalize('NFC').replaceAll('\r\n', '\n');
  const text = normalized.trim();
  const printable = multiline ? normalized.replaceAll('\n', '') : normalized;
  if ((!empty && !text) || normalized.length > maximum ||
      /[\p{Cc}\p{Cf}\p{Cs}]/u.test(printable) || privateLookingText.test(text)) return invalid(field);
  return text;
}

export function option<T extends string>(value: unknown, choices: readonly T[], field: string): T {
  if (typeof value !== 'string' || !choices.includes(value as T)) return invalid(field);
  return value as T;
}

function readWebsite(value: unknown) {
  if (value === undefined || value === '') return undefined;
  // Reserved example domains keep the fixture free of real provider links or network dependencies.
  if (typeof value !== 'string' || value.length > 150 ||
      !/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*example\.(?:com|org|net)(?:\/[a-z0-9_/-]*)?$/.test(value)) return invalid('website');
  return value;
}

function translation(value: unknown, locale: Locale): PlaceTranslation {
  const part = fields(value, ['title', 'summary', 'details'], locale);
  return {
    title: plainText(part.title, LIMITS.title, locale + '.title'),
    summary: plainText(part.summary, LIMITS.summary, locale + '.summary'),
    details: plainText(part.details, LIMITS.details, locale + '.details', true),
  };
}

function readPlace(input: unknown): Place {
  const object = fields(input, ['slug', 'category', 'access', 'en', 'pl'], 'place', ['website']);
  const {slug} = object;
  if (!validSlug(slug)) return invalid('slug');
  const website = readWebsite(object.website);
  return {
    slug, category: option(object.category, CATEGORIES, 'category'), access: option(object.access, ACCESS, 'access'),
    ...(website ? {website} : {}), en: translation(object.en, 'en'), pl: translation(object.pl, 'pl'),
  };
}

export function parseCommand(value: unknown): DirectoryCommand {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid('command');
  const {action} = value as {action?: unknown};
  if (typeof action !== 'string' || !Object.hasOwn(ACTION_ROLES, action)) return invalid('action');
  const base = ['action', 'expectedVersion', 'operationId'];
  const keys = action === 'add' ? [...base, 'place'] :
    [...base, 'placeId', 'revisionId', ...(action === 'save' ? ['place'] : [])];
  const {expectedVersion, operationId, placeId, revisionId, place} = fields(value, keys, 'command');
  if (typeof expectedVersion !== 'number' || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1 ||
      expectedVersion >= Number.MAX_SAFE_INTEGER) return invalid('expectedVersion');
  if (!validId(operationId)) return invalid('operationId');
  if (action === 'add') return {action, expectedVersion, operationId, place: readPlace(place)};
  if (!validId(placeId)) return invalid('placeId');
  if (!validId(revisionId)) return invalid('revisionId');
  const target = {expectedVersion, operationId, placeId, revisionId};
  return action === 'save' ? {...target, action, place: readPlace(place)} : {...target, action: action as TargetAction};
}

function assertSlugAvailable(state: DirectoryState, slug: string, targetId?: string) {
  if (state.places.some(entry => entry.id !== targetId &&
      (entry.current.place.slug === slug || entry.published?.place.slug === slug || entry.previous?.place.slug === slug))) {
    throw new DirectoryError(409, 'slug_conflict');
  }
}

export function requireRole(role: Role, action: Action) {
  if (ACTION_ROLES[action] !== role) throw new DirectoryError(403, 'role_forbidden');
}

function requireStatus(entry: DirectoryEntry, status: DirectoryEntry['status']) {
  if (entry.status !== status) throw new DirectoryError(409, 'invalid_transition');
}

const revision = (place: Place): Revision => ({id: crypto.randomUUID(), place});

export function transition(state: DirectoryState, role: Role, command: DirectoryCommand): DirectoryState {
  requireRole(role, command.action);
  if (state.version !== command.expectedVersion) throw new DirectoryError(409, 'stale_version');
  const next = {version: state.version + 1, places: [...state.places]};
  if (command.action === 'add') {
    if (state.places.length >= LIMITS.places) throw new DirectoryError(422, 'limit_reached');
    assertSlugAvailable(state, command.place.slug);
    next.places.push({
      id: crypto.randomUUID(), status: 'draft', current: revision(command.place), published: null, previous: null,
    });
    return next;
  }

  const index = state.places.findIndex(entry => entry.id === command.placeId);
  if (index < 0) throw new DirectoryError(404, 'not_found');
  const entry = {...state.places[index]};
  if (entry.current.id !== command.revisionId) throw new DirectoryError(409, 'stale_version');

  switch (command.action) {
    case 'save':
      assertSlugAvailable(state, command.place.slug, entry.id);
      entry.current = revision(command.place);
      entry.status = 'draft';
      break;
    case 'submit':
      requireStatus(entry, 'draft');
      entry.status = 'submitted';
      break;
    case 'approve':
      requireStatus(entry, 'submitted');
      entry.status = 'approved';
      break;
    case 'publish':
      requireStatus(entry, 'approved');
      assertSlugAvailable(state, entry.current.place.slug, entry.id);
      entry.previous = entry.published;
      entry.published = entry.current;
      entry.status = 'published';
      break;
    case 'rollback':
      if (!entry.previous) throw new DirectoryError(409, 'invalid_transition');
      assertSlugAvailable(state, entry.previous.place.slug, entry.id);
      entry.published = entry.previous;
      entry.previous = null;
      if (entry.status === 'published') {
        entry.status = 'draft';
        entry.current = revision(entry.current.place);
      }
      break;
  }
  next.places[index] = entry;
  return next;
}

const example = (
  slug: string, category: Category, access: Access,
  en: [string, string, string], pl: [string, string, string],
): Place => ({
  slug, category, access, en: {title: en[0], summary: en[1], details: en[2]},
  pl: {title: pl[0], summary: pl[1], details: pl[2]},
});

const SEED: readonly Place[] = [
  example('alder-boardwalk', 'nature', 'partly-step-free',
    ['Alder Boardwalk', 'An elevated loop beside an alder marsh.', 'The first lookout has a level timber approach. The loop beyond it includes a stepped section.'],
    ['Kładka Olchowa', 'Drewniana pętla przy olchowym mokradle.', 'Pierwszy punkt widokowy ma dojście bez stopni. Dalsza część pętli obejmuje schody.']),
  example('tidework-museum', 'museum', 'step-free',
    ['Tidework Museum', 'Tools and models from a fictional tidal workshop.', 'The entrance and two galleries are on one level. A bench is available near the models.'],
    ['Muzeum Pracowni Pływów', 'Narzędzia i modele z fikcyjnego warsztatu pływowego.', 'Wejście i dwie sale są na jednym poziomie. Przy modelach stoi ławka.']),
  example('granite-arch', 'heritage', 'unverified',
    ['Granite Arch', 'A surviving trading gate on the old ridge route.', 'The old stone approach has uneven sections. Step-free access has yet to be verified.'],
    ['Granitowa Brama', 'Zachowana brama handlowa przy dawnej drodze grzbietowej.', 'Stare kamienne dojście jest nierówne. Dostęp bez stopni wymaga potwierdzenia.']),
  example('reed-court', 'family', 'step-free',
    ['Reed Court', 'An open courtyard with outdoor water-play exhibits.', 'There is a level entrance from the paved approach and a sheltered quiet area.'],
    ['Dziedziniec Trzcinowy', 'Otwarty dziedziniec z wodnymi stanowiskami do zabawy.', 'Od utwardzonej ścieżki prowadzi wejście bez stopni. Obok jest osłonięte ciche miejsce.']),
  example('cedar-view', 'nature', 'step-free',
    ['Cedar View', 'A small viewpoint above a planted cedar grove.', 'The level gravel route ends at a wide viewing platform with seating.'],
    ['Polana Cedrowa', 'Mały punkt widokowy nad zagajnikiem cedrowym.', 'Płaska żwirowa ścieżka prowadzi do szerokiego podestu z miejscem do siedzenia.']),
];

export function createDirectory(backup?: Backup): DirectoryState {
  if (!backup) {
    return {version: 1, places: SEED.map(place => {
      const current = revision(structuredClone(place));
      return {id: crypto.randomUUID(), status: 'published', current, published: current, previous: null};
    })};
  }
  return {version: 1, places: backup.places.map(place => ({
    id: crypto.randomUUID(), status: 'draft', current: revision(place.current),
    published: place.published ? revision(place.published) : null,
    previous: place.previous ? revision(place.previous) : null,
  }))};
}

export function makeBackup(state: DirectoryState): Backup {
  return {schema: 'destination-directory-v1', places: state.places.map(entry => ({
    current: entry.current.place, published: entry.published?.place ?? null, previous: entry.previous?.place ?? null,
  }))};
}

export function parseBackup(value: unknown): Backup {
  const input = fields(value, ['schema', 'places'], 'backup');
  if (input.schema !== 'destination-directory-v1') return invalid('schema');
  if (!Array.isArray(input.places) || input.places.length < 1 || input.places.length > LIMITS.places) return invalid('places');
  const used = new Set<string>();
  const places = input.places.map(inputEntry => {
    const entry = fields(inputEntry, ['current', 'published', 'previous'], 'places');
    const current = readPlace(entry.current);
    const published = entry.published === null ? null : readPlace(entry.published);
    const previous = entry.previous === null ? null : readPlace(entry.previous);
    if (previous && !published) return invalid('previous');
    const slugs = new Set([current.slug, ...(published ? [published.slug] : []), ...(previous ? [previous.slug] : [])]);
    for (const slug of slugs) {
      if (used.has(slug)) return invalid('slug');
      used.add(slug);
    }
    return {current, published, previous};
  });
  return {schema: 'destination-directory-v1', places};
}

function searchable(value: string) {
  return value.toLowerCase().replaceAll('ł', 'l').normalize('NFD').replace(/\p{M}/gu, '');
}

export function projectDirectory(state: DirectoryState, locale: Locale, filters: DirectoryFilters) {
  const query = searchable(filters.q ?? '');
  return state.places.flatMap(entry => {
    if (!entry.published) return [];
    const {slug, category, access, website, [locale]: translation} = entry.published.place;
    const search = searchable([translation.title, translation.summary, translation.details].join(' '));
    if ((filters.category && category !== filters.category) || (filters.access && access !== filters.access) ||
        (query && !search.includes(query))) return [];
    return [{slug, category, access, ...(website ? {website} : {}), ...translation}];
  }).sort((left, right) => left.title.localeCompare(right.title, locale));
}
