import {describe, expect, it} from 'vitest';
import {
  createDirectory, projectDirectory, parseBackup, parseCommand, makeBackup, transition,
  type DirectoryCommand, type DirectoryState, type Place,
} from '../worker/destination-directory/model';

const first = (state: DirectoryState) => state.places[0];
const command = (state: DirectoryState, action: DirectoryCommand['action'], place?: Place) => parseCommand({
  action, expectedVersion: state.version, operationId: crypto.randomUUID(),
  placeId: first(state).id, revisionId: first(state).current.id, ...(place ? {place} : {}),
});
const edit = (state: DirectoryState): Place => ({
  ...first(state).current.place, slug: 'dune-study-centre', category: 'museum', access: 'step-free',
  en: {title: 'Dune Study Centre', summary: 'Synthetic interpretation stop.', details: 'Indoor visitor route.'},
});

describe('destination directory rules', () => {
  it('projects only published revisions through localized search and facets', () => {
    const seed = createDirectory();
    expect(seed.places).toHaveLength(5);
    expect(projectDirectory(seed, 'pl', {q: 'lawka'}).length).toBeGreaterThan(0);
    const draft = transition(seed, 'editor', command(seed, 'save', edit(seed)));
    expect(projectDirectory(draft, 'en', {q: 'Dune'})).toEqual([]);
    expect(projectDirectory(draft, 'en', {category: 'museum', access: 'step-free'})
      .some(place => place.slug === 'dune-study-centre')).toBe(false);
    expect(projectDirectory(draft, 'en', {}).map(place => place.slug)).toEqual(
      projectDirectory(seed, 'en', {}).map(place => place.slug));
  });

  it('requires role and exact revision at each step, publishes and rolls back', () => {
    const seed = createDirectory();
    const draft = transition(seed, 'editor', command(seed, 'save', edit(seed)));
    expect(() => transition(draft, 'publisher', command(draft, 'publish'))).toThrow();
    expect(() => transition(draft, 'reviewer', command(draft, 'submit'))).toThrow();
    const submitted = transition(draft, 'editor', command(draft, 'submit'));
    const approve = command(submitted, 'approve');
    if (!('revisionId' in approve)) throw new Error('Review target required');
    expect(() => transition(submitted, 'reviewer', {...approve, revisionId: first(seed).current.id})).toThrow();
    const approved = transition(submitted, 'reviewer', approve);
    const approvedThenEdited = transition(approved, 'editor', command(approved, 'save', edit(seed)));
    expect(() => transition(approvedThenEdited, 'publisher', command(approvedThenEdited, 'publish'))).toThrow();
    const published = transition(approved, 'publisher', command(approved, 'publish'));
    expect(projectDirectory(published, 'en', {q: 'Dune'}).map(place => place.slug)).toEqual(['dune-study-centre']);
    const rolledBack = transition(published, 'publisher', command(published, 'rollback'));
    expect(projectDirectory(rolledBack, 'en', {})).toEqual(projectDirectory(seed, 'en', {}));
    expect(() => transition(rolledBack, 'publisher', command(rolledBack, 'publish'))).toThrow();
  });

  it('exports just content, restores the projection and requires fresh approvals', () => {
    const seed = createDirectory();
    const draft = transition(seed, 'editor', command(seed, 'save', edit(seed)));
    const submitted = transition(draft, 'editor', command(draft, 'submit'));
    const approved = transition(submitted, 'reviewer', command(submitted, 'approve'));
    const backup = makeBackup(approved);
    expect(JSON.stringify(backup)).not.toMatch(/operationId|revisionId|publisher|approved/);
    const restored = createDirectory(parseBackup(JSON.parse(JSON.stringify(backup))));
    expect(first(restored).id).not.toBe(first(seed).id);
    expect(first(restored).status).toBe('draft');
    expect(projectDirectory(restored, 'en', {})).toEqual(projectDirectory(seed, 'en', {}));
    expect(() => transition(restored, 'publisher', command(restored, 'publish'))).toThrow();
    expect(() => parseBackup({...backup, places: [...backup.places, backup.places[0]]})).toThrow();
    expect(() => parseBackup({...backup, role: 'publisher'})).toThrow();
  });

  it('reserves the previous public slug so another draft cannot block rollback', () => {
    const seed = createDirectory();
    const previousSlug = first(seed).current.place.slug;
    const draft = transition(seed, 'editor', command(seed, 'save', edit(seed)));
    const submitted = transition(draft, 'editor', command(draft, 'submit'));
    const approved = transition(submitted, 'reviewer', command(submitted, 'approve'));
    const published = transition(approved, 'publisher', command(approved, 'publish'));
    const hijackingPlace = {...published.places[1].current.place, slug: previousSlug};
    const request = parseCommand({
      action: 'add', expectedVersion: published.version, operationId: crypto.randomUUID(), place: hijackingPlace,
    });
    expect(() => transition(published, 'editor', request)).toThrow('slug_conflict');
    const backup = makeBackup(published);
    expect(() => parseBackup({...backup, places: [...backup.places, {current: hijackingPlace, published: null, previous: null}]}))
      .toThrow('validation_failed');
    const rolledBack = transition(published, 'publisher', command(published, 'rollback'));
    expect(first(rolledBack).published?.place.slug).toBe(previousSlug);
  });

  it('uses the same multiline limit after browser CRLF serialization', () => {
    const seed = createDirectory();
    const place = edit(seed);
    const details = 'abc\r\n' + 'a'.repeat(676);
    const saved = transition(seed, 'editor', command(seed, 'save', {...place, pl: {...place.pl, details}}));
    expect(first(saved).current.place.pl.details.length).toBe(680);
    expect(() => command(seed, 'save', {...place, en: {...place.en, title: '\r\nNo controls'}})).toThrow('validation_failed');
  });

  it('reimports an exported example URL at the 150-character field limit', () => {
    const seed = createDirectory();
    const website = 'https://' + 'a'.repeat(60) + '.' + 'b'.repeat(60) + '.' + 'c'.repeat(8) + '.example.org';
    expect(website).toHaveLength(150);
    const saved = transition(seed, 'editor', command(seed, 'save', {...edit(seed), website}));
    expect(parseBackup(makeBackup(saved)).places[0].current.website).toBe(website);
  });

  it('rejects unknown fields, wrong types, private-looking text and unsafe links', () => {
    const seed = createDirectory();
    const place = edit(seed);
    for (const bad of [
      {...place, role: 'publisher'}, {...place, access: true}, {...place, slug: '../foo'},
      {...place, website: 'https://real-domain.com/'}, {...place, website: 'javascript:alert(1)'},
      {...place, website: 'https://example.com@evil.example/'},
      {...place, en: {...place.en, details: 'Person: example@example.com'}},
      {...place, pl: {...place.pl, title: 'X'.repeat(101)}},
    ]) expect(() => command(seed, 'save', bad as Place)).toThrow();
  });
});
