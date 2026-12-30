# Work / Signal Foundry

An inspectable source snapshot behind
[work.matiushkin.com](https://work.matiushkin.com/en) — Ivan Matiushkin's
bilingual commercial portfolio for custom websites, business automation and
bespoke software.

<!-- portfolio-navigation:start -->
[← Ivan's project index](https://github.com/Hadezu#selected-work) ·
[Experience the live website](https://work.matiushkin.com/en) ·
[Describe a similar project](https://work.matiushkin.com/en/contact)
<!-- portfolio-navigation:end -->

## Start with the live product

The current production website is **Signal Foundry**: a custom green-black
visual system with interactive copper 3D, responsive Polish and English
experiences, commercial service journeys, project cases and working engineering
demonstrations.

[Open Signal Foundry](https://work.matiushkin.com/en) ·
[Website development](https://work.matiushkin.com/en/services/websites) ·
[Business automation](https://work.matiushkin.com/en/services/business-automation) ·
[Custom software](https://work.matiushkin.com/en/services/custom-software)

The live website has evolved beyond this older public source snapshot.
The current project list describes production, **not the source scope in this
repository**.

## Related delivered website — Golubie

Golubie is a separate production website for an accommodation business.
It has 80 public pages across four languages.
The availability enquiry form saves submissions to a database and sends email notifications.
- Case study in Polish: https://work.matiushkin.com/projects/golubie
- Case study in English: https://work.matiushkin.com/en/projects/golubie
- Website development services: https://work.matiushkin.com/services/websites
Golubie's source code is outside this portfolio snapshot.

## Business workflows you can try

Two working applications show how a spreadsheet-driven process can become a
usable business tool. These are original demonstrations with synthetic data,
not client deployments or live banking/payment integrations.

- **Membership and dues:** check member imports, reconcile payments and review
  unresolved items. [Project and delivery scope](showcases/association-operations/README.md).
- **Bookings and payment events:** reserve a resource, confirm a simulated
  payment and inspect cancellation or repeated-event handling.
  [Project and delivery scope](showcases/booking-payments/README.md).

The implementation is public in the separate
[Operations Desk repository](https://github.com/Hadezu/operations-desk-reliability).
Each project page explains what a tailored implementation can include and how
to discuss your own workflow.

## Working demos

- **Training Flow.** Run a short SCORM course, resume progress, review quiz answers and download this browser’s attempt history as CSV.
  [Demo](https://work.matiushkin.com/en/training) · [Case in English](https://work.matiushkin.com/en/projects/training-flow) ·
  [Opis po polsku](https://work.matiushkin.com/projects/training-flow) · [Source](https://github.com/Hadezu/training-workflow-demo).
- **Field Kit.** Record checks, resolve an issue and produce a handover offline. Export and restore a backup of saved jobs between browsers.
  [Demo](https://work.matiushkin.com/samples/field-kit/?lang=en) · [Case in English](https://work.matiushkin.com/en/projects/field-service-pwa) ·
  [Opis po polsku](https://work.matiushkin.com/projects/field-service-pwa) · [Source](https://github.com/Hadezu/field-service-pwa-demo).
- **Content Desk.** Edit bilingual pages, restore a local draft and compare revisions before role-based approval and publishing.
  [Demo](https://work.matiushkin.com/en/content-desk) · [Case in English](https://work.matiushkin.com/en/projects/content-desk) ·
  [Opis po polsku](https://work.matiushkin.com/projects/content-desk) · [Source](https://github.com/Hadezu/content-desk-demo).

These independent demos use synthetic data. Training attempts are scoped to one
browser, Field Kit saves jobs on the device, and Content Desk uses temporary
demo workspaces. Each source link opens a separate runnable project.

The [training walkthrough](showcases/training-flow/README.md) and [Field Kit walkthrough](showcases/field-service-pwa/README.md) show more of each workflow.

## Destination directory

Browse a fictional tourism catalogue in [Polish](https://work.matiushkin.com/demos/destination-directory/places?lang=pl)
or [English](https://work.matiushkin.com/demos/destination-directory/places?lang=en).
Create a workspace to edit and review a place, publish it, and verify the change
in the visitor catalogue. The Work Worker and D1 also handle rollback and JSON
backup recovery. The hosted demo uses fictional content and 24-hour workspaces.
The [source and local runbook](docs/destination-directory.md) describe the editorial
flow, tests and optional dedicated local storage.

## Product configurator demo

Configure a desk or cabinet with dependent options, calculate a sample price
and lead time, and download the quote as JSON. The Worker validates choices
against its versioned synthetic catalog and calculates the quote on the server.

This snapshot includes the Polish and English interface, the catalog, quote
and validation endpoints, and local API and browser tests. The demo is
stateless and uses fictional products, prices and lead times. It has no
connection to a client PIM, inventory system, ordering or payments.

Run the snapshot locally using the instructions below, then open
`/en/api-tests#product-configurator` or `/api-tests#product-configurator`.
The corresponding hosted routes are the
[English API testing page](https://work.matiushkin.com/en/api-tests#product-configurator)
and the [Polish API testing page](https://work.matiushkin.com/api-tests#product-configurator).
The hosted website may run a different revision.

## Economic Network — new public project

An internal commercial CRM with independent GPT/Gemini workflows, shared company history, approvals, Telegram/ChatGPT control and cost tracking. The public demo uses fictional data and no model calls.

[PL project](https://work.matiushkin.com/proof/economic-network) · [EN project](https://work.matiushkin.com/en/proof/economic-network) · [Demonstration and implementation notes](showcases/economic-network/README.md)

The operational CRM backend and private data are not included in this repository.

## What this repository proves

This is a curated, runnable inspection snapshot of the portfolio's React,
TypeScript, Three.js, Cloudflare Worker and D1 foundations. It lets a technical
reviewer inspect real interface code, interactive behaviour and selected
business-data demonstrations without receiving private deployment history,
provider credentials or production bindings.

| Business need | Live experience | Source in this snapshot |
| --- | --- | --- |
| Distinctive interactive website | [Signal Foundry](https://work.matiushkin.com/en) | `src/PortfolioHome.tsx`, `src/hero3d-scene.ts`, `src/hero-assembly-*` |
| Excel/CSV reconciliation | [Migration](https://work.matiushkin.com/en/proof/migration) | `src/migration-*`, `worker/native/` |
| API contract and failure checks | [API tests](https://work.matiushkin.com/en/api-tests) | `src/api-contract.ts`, `src/api-test-pack.ts`, `worker/index.ts` |
| Explain reporting discrepancies | [Revenue BI](https://work.matiushkin.com/en/proof/revenue-bi) | `src/revenue-*`, `worker/native/` |
| Operational exception review | [Operations exceptions](https://work.matiushkin.com/en/operations-exceptions) | `src/OperationsPage.tsx`, native rules |
| Evaluated AI-assisted extraction | [AI lab](https://work.matiushkin.com/en/proof/ai-automation) | `src/ai-lab-model.ts`, `worker/ai-lab.ts` |

These examples use synthetic data and explicit test scenarios. They demonstrate
implemented mechanisms; they do not claim client results, certified vendor
integrations or guaranteed production outcomes.

## Snapshot boundary

The repository is intentionally **not a byte-identical production backup**.
Its source baseline contains 48 sitemap routes (24 PL/EN pairs) and 13
interactive demonstrations at the snapshot date. The live website has since
evolved beyond that source snapshot.

The snapshot keeps production delivery boundaries safe:

- no production secrets, customer data, prospect records or private history;
- no deployment workflow or production resource identifiers;
- local contact delivery, metrics collection and paid AI inference disabled;
- synthetic/test data clearly identified;
- original portfolio code and branding published for inspection without a new
  general reuse licence.

See [source provenance](SOURCE.md), [presentation scope](PRESENTATION-SCOPE.md)
and [verification scope](docs/VERIFICATION.md).

## Run locally

Node **24** and npm are required; a Cloudflare account is not.

```sh
npm ci
npm run cf-types
npm run setup:local
npm run dev
```

Open the localhost URL printed by Vite. D1 runs locally and the default runner
selects the native TypeScript backend.

## Verify the public snapshot

```sh
npm test
npm run build
npx playwright install chromium
npm run setup:local
npm run test:e2e
npx playwright test --config playwright.hero.config.ts
```

The browser suite covers the local entry point, bilingual routes, measured API
results, migration recovery, disabled external actions and the adaptive hero.
See [verification](docs/VERIFICATION.md) for the exact executed scope and known
boundaries.

## Need something similar?

You do not need a finished technical specification. Describe the process that
is too manual, the website that no longer represents the company or the result
you want to create. We can define the complete project or a focused first stage
with clear acceptance criteria.

**[Describe your project](https://work.matiushkin.com/en/contact)** ·
[Explore more implementations](https://github.com/Hadezu) ·
[ivan@matiushkin.com](mailto:ivan@matiushkin.com)
