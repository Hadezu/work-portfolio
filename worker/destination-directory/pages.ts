import {contentDeskProjectPath} from '../../src/content-desk-copy';
import {ACCESS, CATEGORIES, LIMITS, ROLES, type DirectoryEntry, type DirectoryFilters, type DirectoryState, type Locale, type Place, type Role} from './model';

export const DIRECTORY_PATH = '/demos/destination-directory';
export const tr = (locale: Locale, en: string, pl: string) => locale === 'en' ? en : pl;

export function href(path: string, locale: Locale, params: Record<string, string> = {}) {
  const query = new URLSearchParams({lang: locale, ...params});
  return DIRECTORY_PATH + path + '?' + query;
}

const escape = (value: string | number) => String(value)
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const hidden = (name: string, value: string | number) => `<input type="hidden" name="${name}" value="${escape(value)}">`;

const css = `
:root{color-scheme:light;--ink:#172538;--sub:#435467;--paper:#f5f8fa;--line:#c8d6e0;--blue:#125479;--teal:#12624f;--sun:#ffbf47;
font:100%/1.55 Inter,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:var(--ink);background:var(--paper)}
*,*::before,*::after{box-sizing:border-box}
body{margin:0;min-width:0}
a{color:var(--blue);text-underline-offset:.2em}
a,button,input,select,textarea,summary{overflow-wrap:anywhere}
:focus-visible{outline:3px solid #096b9e;outline-offset:3px}
.wrap{width:min(72rem,calc(100% - 3rem));margin-inline:auto}
.skip{position:absolute;inset:1rem auto auto 1rem;translate:0 -150%;background:white;padding:.5rem;z-index:2}
.skip:focus{translate:0}
header{background:#102334;color:#fff}
.bar{display:flex;align-items:center;justify-content:space-between;gap:.5rem 1.25rem;flex-wrap:wrap;padding-block:.9rem}
.bar a{color:#fff;padding:.35rem 0}
.bar :focus-visible{outline-color:var(--sun)}
.brand{font-weight:750;text-decoration:none}
.bar nav{display:flex;gap:1.15rem;align-items:center;flex-wrap:wrap}
main{padding-block:clamp(1.75rem,4vw,3.8rem) 2.5rem}
h1,h2,h3,p{margin:0}
h1{font-size:clamp(2rem,4.5vw,3.55rem);line-height:1.08;letter-spacing:-.043em;max-width:23ch;overflow-wrap:anywhere}
h2{font-size:clamp(1.25rem,2.1vw,1.65rem);line-height:1.22;letter-spacing:-.018em}
h3{font-size:1.18rem;line-height:1.28}
p+p{margin-top:.65rem}
.lede{margin-top:.7rem;max-width:64ch;color:var(--sub)}
.stack{display:grid;gap:1.25rem;margin-top:1.5rem;align-items:start}
.panel,.card{background:white;border:1px solid var(--line);border-radius:.7rem;padding:clamp(.85rem,2vw,1.5rem);min-width:0;overflow-wrap:anywhere}
.panel>p,.panel>form,.panel>dl{margin-top:.75rem}
.split{grid-template-columns:repeat(2,minmax(0,1fr))}
.cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1rem;margin:0;padding:0;list-style:none}
.card{border-top:3px solid var(--teal);display:grid;align-content:start;gap:.6rem}
.meta{display:flex;gap:.4rem 1rem;flex-wrap:wrap;color:var(--sub);font-size:.92rem}
.card p,.preserve{white-space:pre-line}
form,fieldset{display:grid;gap:.75rem;min-width:0}
fieldset{border:1px solid var(--line);border-radius:.5rem;padding:.75rem}
label{display:grid;gap:.25rem;font-weight:650;font-size:.95rem;min-width:0}
label small{font-weight:400;color:var(--sub)}
input,select,textarea,button{font:inherit}
input,select,textarea{width:100%;min-width:0;color:var(--ink);border:1px solid #617588;background:#fff;border-radius:.38rem;padding:.5rem .65rem}
textarea{min-height:5rem;resize:vertical}
button,.button{background:var(--blue);color:#fff;border:1px solid var(--blue);border-radius:.38rem;
font-weight:700;line-height:1.3;padding:.62rem .9rem;min-height:2.65rem;justify-self:start;cursor:pointer;text-decoration:none;text-align:center}
button.secondary,.button.secondary{color:var(--blue);background:#fff}
.actions{display:flex;flex-wrap:wrap;align-items:center;gap:.75rem}
.filters{grid-template-columns:1.65fr 1fr 1fr auto;align-items:end}
.notice{padding:.75rem 1rem;background:#e6f4ee;border:1px solid #729687;border-left:4px solid var(--teal);border-radius:.35rem}
.error{background:#fff1f0;border-color:#a44c48;border-left-color:#9c312b}
summary{cursor:pointer;font-weight:750}
details>p,details>form{margin-top:.8rem}
.keys{max-width:42rem}
.keys input{font-family:ui-monospace,monospace}
footer{padding-block:1.25rem 1.75rem;color:var(--sub);border-top:1px solid var(--line);font-size:.91rem}
@media(max-width:850px){.cards,.filters{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:560px){.wrap{width:calc(100% - 1.5rem)}.cards,.filters,.split{grid-template-columns:1fr}}
`;

export function layout(locale: Locale, path: string, title: string, body: string, durable: boolean, switchParams: Record<string, string> = {}) {
  const other = locale === 'en' ? 'pl' : 'en';
  const disclaimer = durable
    ? tr(locale, 'Use fictional data only. This local reference configuration retains workspaces until removed by an operator.',
      'Używaj wyłącznie danych fikcyjnych. W tej lokalnej konfiguracji przestrzenie są zachowane do usunięcia przez operatora.')
    : tr(locale, 'Use fictional data only. Workspaces and access expire after 24 hours.',
      'Używaj wyłącznie danych fikcyjnych. Przestrzenie i dostęp wygasają po 24 godzinach.');
  return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${escape(title)}</title><style>${css}</style></head>
<body><a class="skip" href="#main">${tr(locale, 'Skip to content', 'Przejdź do treści')}</a>
<header><div class="wrap bar"><a class="brand" href="${href('/', locale)}">${tr(locale, 'Destination directory', 'Katalog miejsc')}</a><nav aria-label="${tr(locale, 'Directory navigation', 'Nawigacja po katalogu')}">
<a href="${href('/', locale)}">${tr(locale, 'Workspace access', 'Dostęp do przestrzeni')}</a>
<a href="${escape(href(path, other, switchParams))}" hreflang="${other}" lang="${other}">${other === 'en' ? 'English' : 'Polski'}</a></nav></div></header>
<main id="main" class="wrap" tabindex="-1">${body}</main>
<footer class="wrap"><p>${disclaimer}</p><p><a href="${locale === 'en' ? '/en' : ''}${contentDeskProjectPath}">${tr(locale, 'Back to the Work case study', 'Wróć do realizacji w portfolio Work')}</a></p></footer></body></html>`;
}

const title = (heading: string, lede = '') => `<h1>${escape(heading)}</h1>${lede ? `<p class="lede">${escape(lede)}</p>` : ''}`;
const button = (text: string, secondary = false) => `<button${secondary ? ' class="secondary"' : ''} type="submit">${escape(text)}</button>`;

const labels = {
  en: {
    nature: 'Nature', museum: 'Museum', heritage: 'Heritage', family: 'Family',
    'step-free': 'Step-free', 'partly-step-free': 'Partly step-free', unverified: 'Access unverified',
    editor: 'Editor', reviewer: 'Reviewer', publisher: 'Publisher',
    draft: 'Draft', submitted: 'Awaiting review', approved: 'Approved', published: 'Published',
  },
  pl: {
    nature: 'Przyroda', museum: 'Muzeum', heritage: 'Dziedzictwo', family: 'Dla rodzin',
    'step-free': 'Bez stopni', 'partly-step-free': 'Częściowo bez stopni', unverified: 'Dostęp niepotwierdzony',
    editor: 'Redaktor', reviewer: 'Recenzent', publisher: 'Publikujący',
    draft: 'Szkic', submitted: 'Do sprawdzenia', approved: 'Zatwierdzono', published: 'Opublikowano',
  },
} as const;

export function landing(locale: Locale, id = '') {
  return `${title(tr(locale, 'Destination directory', 'Katalog miejsc'),
    tr(locale, 'Explore a bilingual directory of fictional places. Create a workspace to try the editorial workflow and see your changes in its visitor view.',
      'Poznaj dwujęzyczny katalog fikcyjnych miejsc. Utwórz przestrzeń, aby przejść proces redakcyjny i zobaczyć zmiany w katalogu dla odwiedzających.'))}
<div class="stack split"><section class="panel"><h2>${tr(locale, 'Start with sample places', 'Zacznij od przykładowych miejsc')}</h2>
<p>${tr(locale, 'You will receive three separate access keys for editing, reviewing and publishing.', 'Otrzymasz trzy oddzielne klucze do edycji, recenzji i publikacji.')}</p>
<form method="post" action="${href('/create', locale)}">${button(tr(locale, 'Create workspace', 'Utwórz przestrzeń'))}</form><p><a href="${href('/places', locale)}">${tr(locale, 'Browse the sample directory', 'Przeglądaj przykładowy katalog')}</a></p></section>
<section class="panel" id="sign-in"><h2>${tr(locale, 'Sign in with a role key', 'Zaloguj się kluczem roli')}</h2>
<form method="post" action="${href('/login', locale)}" autocomplete="off">
<label>${tr(locale, 'Workspace ID', 'Identyfikator przestrzeni')}<input name="workspaceId" value="${escape(id)}" required maxlength="36" spellcheck="false" autocapitalize="off"></label>
<label>${tr(locale, 'Role key', 'Klucz roli')}<input type="password" name="key" required minlength="64" maxlength="64" autocomplete="off" spellcheck="false"></label>
${button(tr(locale, 'Sign in', 'Zaloguj się'))}</form></section></div>
<details class="panel stack"><summary>${tr(locale, 'Restore a backup', 'Przywróć kopię zapasową')}</summary>
<p>${tr(locale, 'Paste a directory JSON backup to create a separate workspace with fresh keys. The live catalogue is included. Drafts require fresh review.',
  'Wklej kopię JSON katalogu, aby utworzyć osobną przestrzeń z nowymi kluczami. Kopia zawiera opublikowany katalog. Szkice wymagają nowej recenzji.')}</p>
<form method="post" action="${href('/restore', locale)}">
<label>${tr(locale, 'Directory JSON backup', 'Kopia katalogu JSON')}<textarea name="backup" maxlength="${LIMITS.backupBytes}" required spellcheck="false"></textarea></label>
${button(tr(locale, 'Restore into a new workspace', 'Przywróć w nowej przestrzeni'))}</form></details>`;
}

export function created(locale: Locale, id: string, keys: Record<Role, string>) {
  return `${title(tr(locale, 'Workspace created', 'Utworzono przestrzeń'))}
<div class="stack"><section class="panel keys"><h2>${tr(locale, 'Save these access keys', 'Zapisz klucze dostępu')}</h2>
<p>${tr(locale, 'The keys are shown once. Keep them private and use one per role. Sign out before switching roles in the same browser.',
  'Klucze są wyświetlane tylko raz. Zachowaj je w poufnym miejscu i używaj jednego na rolę. W tej samej przeglądarce wyloguj się przed zmianą roli.')}</p>
<div class="stack"><label>${tr(locale, 'Workspace ID', 'Identyfikator przestrzeni')}<input readonly value="${id}" data-testid="workspace-id"></label>
${ROLES.map(role => `<label>${labels[locale][role]}<input readonly value="${keys[role]}" data-testid="${role}-key" spellcheck="false"></label>`).join('')}
<div class="actions"><a class="button" href="${escape(href('/', locale, {workspace: id}))}#sign-in">${tr(locale, 'Sign in', 'Zaloguj się')}</a>
<a href="${href('/w/' + id + '/places', locale)}">${tr(locale, 'Open visitor directory', 'Otwórz katalog dla odwiedzających')}</a></div>
</div></section></div>`;
}

function options<T extends keyof typeof labels.en>(locale: Locale, values: readonly T[], selected: T | '', any = '') {
  return (any ? `<option value="">${escape(any)}</option>` : '') + values.map(value =>
    `<option value="${value}"${selected === value ? ' selected' : ''}>${labels[locale][value]}</option>`).join('');
}

type PublicPlace = Pick<Place, 'slug' | 'category' | 'access' | 'website'> & Place[Locale];

const cardMeta = (locale: Locale, place: Pick<Place, 'category' | 'access'>) =>
  `<p class="meta"><span>${labels[locale][place.category]}</span><span>${labels[locale][place.access]}</span></p>`;

export function directory(locale: Locale, id: string | null, filters: DirectoryFilters, places: PublicPlace[]) {
  const path = id ? '/w/' + id + '/places' : '/places';
  return `${title(tr(locale, 'Find a place to visit', 'Znajdź miejsce do odwiedzenia'),
    tr(locale, 'Search fictional visitor places by category and step-free access.', 'Szukaj fikcyjnych miejsc według kategorii i dostępu bez stopni.'))}
<div class="stack"><form class="panel filters" method="get" action="${DIRECTORY_PATH + path}">
${hidden('lang', locale)}
<label>${tr(locale, 'Search places', 'Szukaj miejsc')}<input type="search" name="q" value="${escape(filters.q ?? '')}" maxlength="${LIMITS.search}"></label>
<label>${tr(locale, 'Category', 'Kategoria')}<select name="category">${options(locale, CATEGORIES, filters.category ?? '', tr(locale, 'All categories', 'Wszystkie kategorie'))}</select></label>
<label>${tr(locale, 'Accessibility', 'Dostępność')}<select name="access">${options(locale, ACCESS, filters.access ?? '', tr(locale, 'Any access', 'Dowolny dostęp'))}</select></label>
${button(tr(locale, 'Show places', 'Pokaż miejsca'))}</form>
<div class="actions"><h2>${tr(locale, 'Places found', 'Znalezione miejsca')} · ${places.length}</h2>
${filters.q || filters.category || filters.access ? `<a href="${href(path, locale)}">${tr(locale, 'Clear filters', 'Wyczyść filtry')}</a>` : ''}
${id ? `<a href="${href('/w/' + id + '/desk', locale)}">${tr(locale, 'Editorial desk', 'Panel redakcyjny')}</a>` : ''}</div>
${places.length ? `<ul class="cards">${places.map(place => `<li class="card">${cardMeta(locale, place)}
<h3><a href="${href(path + '/' + place.slug, locale)}">${escape(place.title)}</a></h3><p>${escape(place.summary)}</p></li>`).join('')}</ul>`
    : `<p class="notice">${tr(locale, 'No places match these filters. Clear the filters or try a shorter search.', 'Brak miejsc pasujących do filtrów. Wyczyść filtry lub skróć zapytanie.')}</p>`}</div>`;
}

export function detail(locale: Locale, path: string, place: PublicPlace) {
  return `${title(place.title, place.summary)}<div class="stack"><div><a href="${href(path, locale)}">${tr(locale, 'Back to places', 'Wróć do miejsc')}</a></div>
<section class="panel">${cardMeta(locale, place)}<h2>${tr(locale, 'Visitor information', 'Informacje dla odwiedzających')}</h2><p class="preserve">${escape(place.details)}</p>
${place.website ? `<p><a href="${escape(place.website)}" rel="noreferrer">${tr(locale, 'Example website', 'Przykładowa witryna')}</a></p>` : ''}</section></div>`;
}

function operation(state: DirectoryState, action: string, entry?: DirectoryEntry) {
  return hidden('expectedVersion', state.version) + hidden('operationId', crypto.randomUUID()) + hidden('action', action) +
    (entry ? hidden('placeId', entry.id) + hidden('revisionId', entry.current.id) : '');
}

function placeForm(locale: Locale, id: string, state: DirectoryState, entry?: DirectoryEntry) {
  const place = entry?.current.place;
  const localized = (language: Locale) => `<fieldset lang="${language}"><legend>${language === 'en' ? 'English' : 'Polski'}</legend>
<label>${tr(language, 'Title', 'Tytuł')}<input name="${language}.title" value="${escape(place?.[language].title ?? '')}" required maxlength="${LIMITS.title}"></label>
<label>${tr(language, 'Summary', 'Krótki opis')}<input name="${language}.summary" value="${escape(place?.[language].summary ?? '')}" required maxlength="${LIMITS.summary}"></label>
<label>${tr(language, 'Visitor details', 'Informacje dla odwiedzających')}<textarea name="${language}.details" required maxlength="${LIMITS.details}">${escape(place?.[language].details ?? '')}</textarea></label>
</fieldset>`;
  return `<form method="post" action="${href('/w/' + id + '/commands', locale)}">
${operation(state, entry ? 'save' : 'add', entry)}
<label>${tr(locale, 'Place URL slug', 'Identyfikator miejsca w adresie URL')}<input name="slug" value="${escape(place?.slug ?? '')}" required maxlength="${LIMITS.slug}" pattern="[a-z0-9]+(?:-[a-z0-9]+)*"><small>${tr(locale, 'Use lowercase letters, digits and hyphens.', 'Użyj małych liter bez znaków diakrytycznych, cyfr i łączników.')}</small></label>
<div class="stack split" style="margin-top:0">
<label>${tr(locale, 'Category', 'Kategoria')}<select name="category">${options(locale, CATEGORIES, place?.category ?? 'nature')}</select></label>
<label>${tr(locale, 'Accessibility', 'Dostępność')}<select name="access">${options(locale, ACCESS, place?.access ?? 'unverified')}</select></label></div>
<div class="stack split" style="margin-top:0">${localized('en')}${localized('pl')}</div>
<label>${tr(locale, 'Example website (optional)', 'Przykładowa witryna (opcjonalnie)')}<input type="url" name="website" value="${escape(place?.website ?? '')}" maxlength="150"><small>${tr(locale, 'Use a reserved HTTPS example.com, example.org or example.net address.', 'Użyj zarezerwowanego adresu HTTPS example.com, example.org lub example.net.')}</small></label>
${button(tr(locale, 'Save draft', 'Zapisz szkic'))}</form>`;
}

const actionForm = (locale: Locale, id: string, state: DirectoryState, entry: DirectoryEntry, action: string, name: string) =>
  `<form method="post" action="${href('/w/' + id + '/commands', locale)}">${operation(state, action, entry)}${button(name)}</form>`;

export function desk(locale: Locale, id: string, role: Role, state: DirectoryState, selection: DirectoryEntry | 'new' | null, updated: boolean) {
  const base = '/w/' + id;
  const header = `${title(tr(locale, 'Editorial desk', 'Panel redakcyjny'))}
<div class="stack"><div class="actions"><p>${tr(locale, 'Signed in as', 'Bieżąca rola')}: <strong>${labels[locale][role]}</strong></p>
<a href="${href(base + '/places', locale)}">${tr(locale, 'Open visitor directory', 'Otwórz katalog dla odwiedzających')}</a>
<form method="post" action="${href('/logout', locale)}">${button(tr(locale, 'Sign out', 'Wyloguj się'), true)}</form></div>
${updated ? `<p class="notice" role="status">${tr(locale, 'Change saved.', 'Zmiana zapisana.')}</p>` : ''}`;
  if (!selection) {
    return `${header}<div class="actions">
${role === 'editor' && state.places.length < LIMITS.places ? `<a class="button" href="${href(base + '/desk/new', locale)}">${tr(locale, 'Add a place', 'Dodaj miejsce')}</a>` : ''}
${role === 'publisher' ? `<a class="button" href="${href(base + '/backup', locale)}">${tr(locale, 'Download JSON backup', 'Pobierz kopię JSON')}</a>` : ''}</div>
<ul class="cards">${state.places.map(entry => `<li class="card"><p class="meta">${labels[locale][entry.status]}</p>
<h2><a href="${href(base + '/desk/' + entry.id, locale)}">${escape(entry.current.place[locale].title)}</a></h2>
<p>${escape(entry.current.place[locale].summary)}</p></li>`).join('')}</ul></div>`;
  }
  const task = tr(locale, 'Back to editorial desk', 'Wróć do panelu redakcyjnego');
  const back = `<div><a href="${href(base + '/desk', locale)}">${task}</a></div>`;
  if (selection === 'new') {
    return `${header}${back}<section class="panel"><h2>${tr(locale, 'New place', 'Nowe miejsce')}</h2>${placeForm(locale, id, state)}</section></div>`;
  }
  const entry = selection;
  const translations = (['en', 'pl'] as const).map(language => `<section class="panel" lang="${language}">
<h3>${escape(entry.current.place[language].title)}</h3><p>${escape(entry.current.place[language].summary)}</p>
<p class="preserve">${escape(entry.current.place[language].details)}</p></section>`).join('');
  const actions = [
    ...(role === 'editor' && entry.status === 'draft' ? [['submit', tr(locale, 'Submit for review', 'Przekaż do recenzji')]] : []),
    ...(role === 'reviewer' && entry.status === 'submitted' ? [['approve', tr(locale, 'Approve revision', 'Zatwierdź rewizję')]] : []),
    ...(role === 'publisher' && entry.status === 'approved' ? [['publish', tr(locale, 'Publish approved revision', 'Opublikuj zatwierdzoną rewizję')]] : []),
    ...(role === 'publisher' && entry.previous ? [['rollback', tr(locale, 'Restore previous public revision', 'Przywróć poprzednią publiczną rewizję')]] : []),
  ];
  return `${header}${back}<section class="panel"><h2>${escape(entry.current.place[locale].title)}</h2>
<p>${tr(locale, 'Current revision', 'Bieżąca rewizja')}: <strong>${labels[locale][entry.status]}</strong></p>
${cardMeta(locale, entry.current.place)}<p>${tr(locale, 'URL slug', 'Identyfikator w adresie URL')}: ${escape(entry.current.place.slug)}</p>
${entry.current.place.website ? `<p>${tr(locale, 'Example website', 'Przykładowa witryna')}: <code>${escape(entry.current.place.website)}</code></p>` : ''}
<p>${entry.published ? `${tr(locale, 'Visible to visitors', 'Widoczne dla odwiedzających')}: <a href="${href(base + '/places/' + entry.published.place.slug, locale)}">${escape(entry.published.place[locale].title)}</a>`
    : tr(locale, 'This place has no public version yet.', 'To miejsce nie ma jeszcze opublikowanej wersji.')}</p>
${actions.length ? `<div class="actions" style="margin-top:1rem">${actions.map(([action, name]) => actionForm(locale, id, state, entry, action, name)).join('')}</div>` : ''}
</section>
${role === 'editor' ? `<section class="panel"><h2>${tr(locale, 'Edit place', 'Edytuj miejsce')}</h2>
<p>${tr(locale, 'Saving creates a new draft for review. Visitors keep seeing the published revision.', 'Zapis tworzy nowy szkic do recenzji. Odwiedzający nadal widzą opublikowaną rewizję.')}</p>
${placeForm(locale, id, state, entry)}</section>` : `<div class="stack split" style="margin-top:0">${translations}</div>`}</div>`;
}

const errors: Record<string, [string, string]> = {
  malformed: ['The request could not be read.', 'Nie można odczytać żądania.'],
  validation_failed: ['Check the indicated field and submit the form again.', 'Sprawdź wskazane pole i ponownie wyślij formularz.'],
  unsupported_media: ['Use the form or send JSON.', 'Użyj formularza lub prześlij JSON.'],
  payload_too_large: ['The request exceeds the size limit.', 'Żądanie przekracza limit rozmiaru.'],
  sign_in_required: ['Sign in to this workspace with a role key.', 'Zaloguj się do tej przestrzeni kluczem roli.'],
  invalid_key: ['The workspace ID or key is invalid or has expired.', 'Identyfikator przestrzeni lub klucz jest nieprawidłowy albo wygasł.'],
  role_forbidden: ['Your current role cannot perform this action.', 'Twoja bieżąca rola nie może wykonać tej czynności.'],
  workspace_forbidden: ['Your browser session is for a different workspace.', 'Sesja przeglądarki dotyczy innej przestrzeni.'],
  cross_origin: ['Open the form inside this directory, then try again.', 'Otwórz formularz w tym katalogu i spróbuj ponownie.'],
  https_required: ['Open the directory over HTTPS.', 'Otwórz katalog przez HTTPS.'],
  stale_version: ['The workspace changed. Open the latest version before trying again.', 'Przestrzeń się zmieniła. Otwórz najnowszą wersję przed ponowną próbą.'],
  operation_conflict: ['That operation was already used with different values. Reopen the form.', 'Ta operacja została użyta z innymi wartościami. Otwórz formularz ponownie.'],
  slug_conflict: ['Another place uses this address. Enter a different URL slug.', 'Inne miejsce używa tego adresu. Wpisz inny identyfikator w adresie URL.'],
  invalid_transition: ['This revision is no longer ready for that action.', 'Ta rewizja nie jest już gotowa do tej czynności.'],
  session_changed: ['The browser session changed. Sign in again.', 'Sesja przeglądarki się zmieniła. Zaloguj się ponownie.'],
  not_found: ['This page, place or workspace is unavailable.', 'Ta strona, miejsce lub przestrzeń jest niedostępna.'],
  method_not_allowed: ['This page does not accept that request method.', 'Ta strona nie obsługuje tej metody żądania.'],
  rate_limited: ['Too many requests. Try again in a minute.', 'Za dużo żądań. Spróbuj ponownie za minutę.'],
  limit_reached: ['This workspace reached its content or session limit.', 'Ta przestrzeń osiągnęła limit treści lub sesji.'],
  unavailable: ['The directory is temporarily unavailable. Try again shortly.', 'Katalog jest chwilowo niedostępny. Spróbuj ponownie za chwilę.'],
};

export function errorPage(locale: Locale, code: string, field: string | undefined, workspaceId: string | undefined) {
  const [en, pl] = errors[code] ?? errors.unavailable;
  const publicField: Record<string, [string, string]> = {
    website: ['Example website', 'Przykładowa witryna'], slug: ['Place URL slug', 'Identyfikator w adresie URL'],
    q: ['Search places', 'Szukaj miejsc'], category: ['Category', 'Kategoria'], access: ['Accessibility', 'Dostępność'],
    'en.title': ['English title', 'Tytuł angielski'], 'en.summary': ['English summary', 'Opis angielski'],
    'en.details': ['English details', 'Informacje po angielsku'], 'pl.title': ['Polish title', 'Tytuł polski'],
    'pl.summary': ['Polish summary', 'Opis polski'], 'pl.details': ['Polish details', 'Informacje po polsku'],
    backup: ['Directory JSON backup', 'Kopia katalogu JSON'],
  };
  const displayField = field && Object.hasOwn(publicField, field) ? publicField[field] : null;
  return `${title(tr(locale, 'We could not complete the request', 'Nie udało się wykonać żądania'))}
<div class="stack"><div class="notice error" role="alert"><p>${escape(tr(locale, en, pl))}</p>
${displayField ? `<p>${tr(locale, 'Field', 'Pole')}: ${escape(tr(locale, ...displayField))}</p>` : ''}</div>
<div class="actions">
${workspaceId ? `<a href="${href('/w/' + workspaceId + '/desk', locale)}">${tr(locale, 'Open latest editorial desk', 'Otwórz aktualny panel redakcyjny')}</a>` : ''}
<a href="${escape(href('/', locale, workspaceId ? {workspace: workspaceId} : {}))}">${tr(locale, 'Workspace access', 'Dostęp do przestrzeni')}</a></div></div>`;
}
