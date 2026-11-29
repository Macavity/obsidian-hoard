---
name: project
description: Hoard architecture, layer rules, naming, test setup and checks. Load when working across layers, adding a module, a class or a storage format.
---

# Hoard project context

Media library stored as vault notes: one note per entry. TypeScript, esbuild, vitest + happy-dom, pnpm. Decisions live in `docs/` (`technical-framework.md`, `module-cut.md`, `context.md`, `note-format.md`, `values.md`); this skill is a summary.

## Layers

`src/` has these zones; the rules are tool-enforced (`.fallowrc.json` `boundaries`, `eslint.config.mjs`, proven by `test/architecture.test.ts`).

1. `src/app/` — composition root. `main.ts` is a lifecycle shell (`onload`, `onunload`, registrations). The object graph is built in `src/app/wiring/`: one file per module plus one composition file (`compose.ts`). The only place that may `new` a `*Manager` / `*Service` / `*Reader` / `*Writer`, and the only zone that imports module internals.
2. `src/modules/<x>/` — one folder per module, added with the task that builds it (zone and edges named in that task's spec). Inside: `ui/` (DOM only), `services/` (readers, writers, services), `domain/` (types and pure functions about glossary terms, no Obsidian, no I/O). `exports.ts` is the module's deliberate public surface: only named re-exports of what others need.
3. `src/design-system/` — reusable UI components. Knows no module and no Type: gets rows, field definitions and callbacks.
4. `src/shared/` — what at least two modules use: `domain` (Entry base contract, shared vocabulary), `listing` (search, filter, sort, shelves; generic, stateless), `util` (one file per topic, no catch-all).
5. Stylesheets sit beside their components (`src/design-system/PosterCard.css`, …); `src/styles/index.css` `@import`s them in cascade order, bundled to `dist/styles.css`.
6. Tooling and test helpers: `scripts/**`, `test/**`.

Rules:

- A module imports `shared`, `design-system` and other modules' `exports.ts`, never their internals. `shared` may import a module through a listed edge (rare way out). `design-system` imports only `shared`.
- No cycles between modules. A module that only reads and is called by nobody depends on the owners; a module that owners call defines the interface and the owners implement it.
- `ui/` imports neither `shared/storage` nor `src/app`; it may import values from the `services/` of its own module. Services import no UI.
- Edges are listed per module in `.fallowrc.json` (`allow` for values, `allowTypeOnly` for types), explicit zones and `requireAllFiles`.
- Every change to an `exports.ts`, every new module edge and every new import of module exports in `shared` goes through the `exports-reviewer` agent (`.claude/agents/exports-reviewer.md`); CI flags such changes in the `rules-changed` job. Changing `eslint.config.mjs` or `.fallowrc.json` is a reviewed rule change and needs the owner's approval.

## Classes

- No managers. A `*Reader` reads and holds the entries of its owner and reports changes, a `*Writer` writes notes, a small `*Service` does one task. Rules about progress, status and dates are pure functions in `domain/`.
- No codecs. Note properties to entry and back are two pure functions per Type, kept in the owner.
- Two classes that need each other are a cut error; do not wire them together with lambdas. Wiring lives in `src/app/wiring/`.
- The ESLint `new` rule covers the suffixes `Manager`, `Service`, `Reader`, `Writer`. A service-like class with another suffix must be added to the rule and to `architecture.test.ts`.
- Dependencies are `private readonly` constructor parameters; `App` only for `super(app)` or inside `src/app`. Elsewhere inject narrow Obsidian objects (`Vault`, `Workspace`, `MetadataCache`, or a `Pick`).
- Files that read outside data (API responses, note properties, stored settings, cache) are listed for `no-unsafe-type-assertion`; add each new such file.

## The note is the record

An entry is one note; progress, status and ratings live in its properties (say "properties", not "frontmatter", in UI text). Folder layout: `docs/note-format.md`. Secrets stay on the device. Never keep entry data in `data.json`.

## Naming

- CSS prefix `hoard-`; plugin id `hoard`.
- Obsidian UI text: sentence case, "properties" for YAML metadata.
- Code, comments and commits in English.

## Mobile

The plugin is not desktop-only; `src` uses no desktop-only API. Every feature works in the phone layout (phone first, no tablet CSS ahead of need).

## Tests

- vitest + happy-dom. `obsidian` is aliased to `test/__mocks__/obsidian.ts`; add mock exports there, minimal.
- A test sits next to its source (`Foo.ts`, `Foo.test.ts`, `scripts/**/*.test.mjs`) and belongs to that zone. `test/` holds shared helpers (fakes, DOM helpers, the Obsidian mock) and `architecture.test.ts`; it imports nothing from `src`.
- `pnpm test` also writes Istanbul coverage (read by fallow CRAP scores).

## Checks

- `pnpm typecheck`, `pnpm lint` (style plus dead-CSS check: every class in `src/**/*.css` must appear literally in `src/`, so no template-string class names), `pnpm test`, `pnpm build`.
- `pnpm quality` / `pnpm quality:audit` — fallow. No exceptions: inline `fallow-ignore` is forbidden; an exception is a reasoned entry in `.fallowrc.json` with the owner's approval.
- `pnpm smoke` — runs the e2e specs in Docker against a copy of `hoard-test-vault/` (needs Colima running, never Docker Desktop; `pnpm smoke:native` for the host desktop); in CI only on `main` pushes and on PRs with the label `smoke` or from a fork.

## Key files

`manifest.json`, `src/app/main.ts`, `src/app/wiring/compose.ts`, `src/styles/`, `.fallowrc.json`, `eslint.config.mjs`, `test/architecture.test.ts`, `docs/technical-framework.md`.
