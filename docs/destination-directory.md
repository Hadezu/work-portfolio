# Destination directory

A bilingual tourism directory served by the Work Cloudflare Worker. Open
`/demos/destination-directory/places?lang=en` or `?lang=pl` to browse the five
fictional sample places. **Workspace access** leads to the editorial workflow.
Create a D1-backed workspace and keep the three keys shown in the initial
response. The visitor link exposes only published content.

## Procurement and partner handover

This reference demonstrates a delivery component for destination websites.
Durham County Council's public procurement covers design, development,
migration, hosting and support. The published value is GBP 120,000 excluding
VAT across a multi-year contract, and the published deadline is 27 January 2027
at 10:00 GMT. This is the procurement value for the whole contract.
[Find a Tender notice 121663-2026](https://www.find-tender.service.gov.uk/Notice/121663-2026) · [Structured notice mirror](https://www.procurement.co.uk/tenders/ocds-h6vhtk-07c9bd/)

| Procurement theme | Working evidence | Decisions and evidence needed for a customer |
| --- | --- | --- |
| Visitor catalogue | Bilingual server-rendered search, category/accessibility facets, and detail pages. Published revisions supply all visitor fields and slugs. Chromium tests cover keyboard navigation and 390/1440 layouts. | Content taxonomy and locales, real accessibility information, formal accessibility assessment, SEO redirects, analytics and privacy. |
| Editorial operation | Separate role sessions, exact-revision review, atomic updates and retries, rollback and portable backup recovery. | Named accounts and SSO, approval roles, credential revocation/recovery, audit and retention, training, original data migration and reconciliation. |
| Handover and support | Build, local D1 runbook and restart verification. Dedicated storage mode can be evaluated separately from the 24-hour demo. | Operating environments, ownership, traffic and content volume, load and failover tests, monitoring and incident ownership, service coverage and measured recovery objectives. |

A complete Durham platform, supplier eligibility, a client reference, and WCAG
certification require their own evidence. The reference uses fictional content.
A partner can run the demo and use the same test to check a handover.

## Operate the editorial cycle

1. **Editor.** Open or add a place, enter Polish and English titles, summaries
   and visitor details, save, then submit for review. Every save creates a new
   revision and clears the review state.
2. **Reviewer.** Sign in separately, open the revision and check both languages,
   category, accessibility, slug and any optional website. Approve the revision.
3. **Publisher.** Publish the approved revision. Verify its visitor link and
   filters. **Restore previous public revision** rolls back one publication.
   The previous public slug stays reserved while it is available for rollback.

Role keys grant demo capabilities. Workspace IDs are public identifiers and
carry no editorial permission. Anyone with the visitor link can read published
fictional content. The demo validates size, shape, slugs, reserved example URLs
and obvious contact patterns. Keep identifying information out of free text and
search. Text validation cannot determine who a sentence describes.

A publisher can download a versioned JSON content backup. Keep it in approved
storage because it includes current drafts as well as published and previous
public revisions. The restore form validates the entire backup, creates a
separate workspace with new keys and IDs, preserves both public projections,
and leaves the original intact. Sign in with a new key to open a new session.
Fresh review is required to publish an imported draft. If all role keys are
lost, the reference has no user account recovery. A saved content backup can
be restored with fresh keys.

## Verify locally

Use the public checkout and its locked dependencies. The regular local setup
applies the existing local D1 migrations. All demo workspaces expire after 24
hours. Run the following in the repository root.

```powershell
npm ci
npm run setup:local
npm run dev
```

Open the printed local origin and append `/demos/destination-directory/places?lang=en`.
Restart the local server from the same directory and revisit a published
workspace link to check persistence. The local footer link redirects to the
matching Content Desk case on Work. [English case](https://work.matiushkin.com/en/projects/content-desk) · [Polish case](https://work.matiushkin.com/projects/content-desk)

Stop the interactive server before running the native test suite. Its local
Worker server starts automatically.

```powershell
npm test
npm run build
npx playwright install chromium
npm run test:e2e -- destination-directory.spec.ts
```

### Dedicated local storage

`DESTINATION_DIRECTORY_STORAGE=durable` selects
`destination_directory_records` through a server-side allowlist. It requires the
additive [durable.sql](../worker/destination-directory/durable.sql) schema, kept
outside normal migrations. Use a separate local state folder and start the built
Worker with an explicit local setting. On Windows a short state path under TEMP
avoids workerd path-length errors.

```powershell
$env:WRANGLER_SEND_METRICS = 'false'
$directoryState = Join-Path $env:TEMP 'work-destination-directory-durable'
npm run build
npm exec -- wrangler d1 migrations apply portfolio-local --local --persist-to $directoryState
npm exec -- wrangler d1 execute portfolio-local --local --persist-to $directoryState --file worker/destination-directory/durable.sql
npm exec -- wrangler dev --config dist/portfolio_local/wrangler.json --local --persist-to $directoryState --ip 127.0.0.1 --port 5188 --inspector-port 0 --var DESTINATION_DIRECTORY_STORAGE:durable
```

The default mode uses feature-specific lab and record IDs in the existing
`demo_runs` table. Workspace access expires after 24 hours, and Work's cron
deletes expired rows. In dedicated local mode the workspace does not expire
when that cron runs. Browser sessions expire at 24 hours, and a fresh sign-in
cleans out expired sessions in that workspace. The Worker refuses durable mode
on a non-loopback origin. Changing modes selects another table. Transfer a
workspace intentionally using content export and restore.

## HTTP contract

Native HTML forms use the same routes and transitions as JSON callers. For JSON
send `Accept: application/json`, and use `Content-Type: application/json` plus
the exact same-site `Origin` on POST. Paths below are relative to
`/demos/destination-directory`.

| Path | Method | Purpose |
| --- | --- | --- |
| `/places`, `/places/:slug` | GET | Read the built-in synthetic visitor catalogue. |
| `/create` | POST | Send an empty object, create a workspace and receive three role keys. |
| `/login` | POST | Send `workspaceId` and `key`. The server assigns the role and sets the cookie. |
| `/logout` | POST | Send an empty object to revoke the current session. |
| `/w/:id/places`, `/w/:id/places/:slug` | GET | Read the public projection. List filters include `lang`, `q`, `category` and `access`. |
| `/w/:id/desk` | GET | Read authenticated workspace state and the session role. |
| `/w/:id/commands` | POST | Send `action`, `expectedVersion` and UUID `operationId`. For an existing place include `placeId` and `revisionId`. `save` and `add` require the structured `place`. |
| `/w/:id/backup` | GET | Download the publisher-only JSON content backup. |
| `/restore` | POST | Send the backup object and receive a separate workspace with fresh keys. |

The cookie is HttpOnly and SameSite=Strict, with Secure and a host-only name
on HTTPS. Storage contains only hashes of keys and session tokens. Keys are
absent from URLs and backups. Responses are no-store and noindex. The preview
has no background network dependencies, and Work's mutation and read rate
limit bindings are namespaced to the feature.

The update compares the original report and verifies the actor session still
exists. A successful effect and its replay record commit together. The latest
64 successful operation IDs are remembered per workspace and scoped to the
live actor session. An identical retry succeeds with `replayed: true`. Reusing
that ID with another payload returns 409. An older version stays stale after
the replay window. Anonymous create/restore requests produce isolated
workspaces, including a deliberate repeat.

HTTP reports 400 for malformed encoding/JSON, 401 for missing authentication or
an invalid key, 403 for wrong workspace/role/origin, 404 for missing content,
409 for stale revisions or conflicting transitions, 413 for a request over the
wire limit, 415 for an unsupported media type, 422 for a validly encoded but
invalid payload, 429 for throttling, and 503 for backend failure. The directory
supports 16 places, 16 live sessions and a UTF-8 JSON content backup of up to
96,000 bytes per workspace. It stores one current and up to two public revisions
per place.

## Release, rollback and recovery

For an approved release, pin the reviewed commit, build and test in staging,
export and verify content that must survive, and record the previously approved
Worker release ID. Exercise EN/PL visitor reads and synthetic publish/recovery
before switching traffic. A code rollback returns to the preceding Worker
version. Keep the dedicated table while workspaces are being recovered. Use
publisher restore into a fresh workspace to validate recovered content before
sharing its visitor URL. The optional schema is additive, allowing code rollback
without reversing a data migration.

Before a customer rollout, agree who provisions and revokes editors and which
SSO claims map to roles, retention/deletion for operational and audit data,
processor and data region terms, editorial ownership, accessibility criteria,
traffic and content capacity, monitoring and incident ownership, support coverage
and backup/recovery objectives. Configure and verify those decisions on authorized
infrastructure. This reference has no customer SLA or incident history.
