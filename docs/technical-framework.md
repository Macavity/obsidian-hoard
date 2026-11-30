---
type: Decision
title: Technical framework
description: Which architecture and tooling rules the repo enforces, where each is enforced, and the conventions the lint messages point to.
source:
  - .fallowrc.json
  - tsconfig.json
  - eslint.config.mjs
  - stylelint.config.mjs
  - test/architecture.test.ts
  - scripts/lib/css-classes.mjs
  - scripts/check-eslint-disables.mjs
  - wdio.conf.mjs
  - .github/workflows/ci.yml
  - .github/workflows/smoke.yml
  - scripts/smoke-docker.mjs
  - package.json
source_commit: 1baa9b72a345569ddf7ca70d277741dd3b924ce2
---

# Technical framework

`eslint.config.mjs` (`ARCH_DOC`), `stylelint.config.mjs`, `scripts/check-eslint-disables.mjs` and `test/architecture.test.ts` send people here from their error messages, so this path stays. Commands and setup: [CONTRIBUTING.md](../CONTRIBUTING.md) and [CLAUDE.md](../CLAUDE.md). Zones and import edges as built: [architecture overview](architecture/overview.md), [module cut](module-cut.md).

## Rules that hold, and where they are enforced

**Zones and edges** (`.fallowrc.json` `boundaries`, `requireAllFiles: true`): `app`, `design-system`, `shared`, `styles`, `tooling`, `test-helpers`, `obsidian-mock` and one zone per module (`settings`, `watchlist`, `add`, `agent-skills`, `comics`, `books`). Today `shared` and `design-system` import no module; `watchlist`, `comics` and `books` reach `settings` and `add` for types only (`allowTypeOnly`); `app` reaches everything. A new edge is a config change that goes through the `exports-reviewer` agent. CI flags edits to rule files (`rules-changed` job, informational).

**Module barrel** (ESLint `import-x/no-restricted-paths`): another module, `shared` and `design-system` reach a module only through its `src/modules/<m>/exports.ts`. `exports.ts` only re-exports by name from its own module (`export { a } from './x'`; no definitions, no `*`, no `../`). Fallow decides which edges exist, ESLint that they go through the barrel.

**Constructor injection.** Objects are built once, in `src/app`. Outside `src/app` and `*.test.ts`, `new X()` is an error when the class name ends in `Manager`, `Service`, `Reader`, `Writer`, `Cache` or `Gateway`: take it as a constructor dependency. A service-like class with another suffix must be added to the `NO_NEW_SERVICE` selector in `eslint.config.mjs` and to `test/architecture.test.ts`. Also banned everywhere: `*Deps` interfaces/types, an identifier named `deps`, a rest parameter in a constructor (dependencies are separate, named, `private readonly` parameters). Two services that need each other are a cut error, not something to wire with lambdas. `main.ts` is a lifecycle shell (`onload`, `onunload`); the object graph lives in `src/app/wiring/` (one file per module plus `compose.ts`). Only `src/app` may hold `App` or use `this.app`; modules take `Vault`, `Workspace`, `MetadataCache` or a `Pick`.

**Layers inside a module.** Services (`src/modules/*/services`, `src/shared/{services,storage,api}`) import no Obsidian UI classes (`App`, `Modal`, `Notice`, `Setting`, `PluginSettingTab`, `ItemView`, `Menu`; no namespace/default import of `obsidian`), no `ui/` or `design-system`, and no `i18n`: they report codes, the UI turns them into text and notices. `ui/` imports neither `shared/storage` nor `src/app`; it may import values (not only types) from its own module's `services/`. Test code lives next to its source (`Foo.ts`, `Foo.test.ts`); only `*.test.ts` may import `test/`, and `test/` imports nothing from `src`. `test/` holds shared helpers, the Obsidian mock and `architecture.test.ts`.

**Outside data is read from `unknown`, never asserted.** `@typescript-eslint/no-unsafe-type-assertion` is on for a hand-kept file list in `eslint.config.mjs` (storage, API clients, readers/writers, caches, `entryProps`, settings `validate.ts`, `ListStateStore`, ...). Every new file that reads API responses, note properties, stored settings or cache data must be added to that list. The same block bans UI and i18n imports.

**Styles.** No inline styles: `el.style` is banned, `setCssProps` takes custom properties only (`--…`). Hoard classes are `hoard-<block>[__<element>][--<modifier>]` (`BEM_PATTERN` in `scripts/lib/css-classes.mjs`, also the Stylelint pattern; non-`hoard-` classes must not start with `hoard-`). `pnpm lint` also fails on a class defined in CSS that no source string references, on a stylesheet `src/styles/index.css` does not `@import`, and on abbreviated name parts outside `ALLOWED_SHORT`. Each component's `.css` sits beside it; `src/styles/index.css` only sets their order.

**UI text.** Sentence case (see `.claude/skills/obsidian-ref/references/ux-copy.md`). `obsidianmd/ui/sentence-case` is off in the config because the rule knows only English; the casing is a writing convention. It also may not be disabled inline (`scripts/lib/eslint-disables.mjs`). Text goes through `src/shared/i18n` (`en`, `de`).

**TypeScript** (`tsconfig.json`): `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `isolatedModules`, target and lib ES2022, no `allowJs`. `@ts-ignore` and `@ts-nocheck` are banned; `@ts-expect-error` is banned in `src` and allowed with a description in `test/**` and `*.test.ts`. `@typescript-eslint/no-empty-function`, `require-await`, and `no-console` (only `warn`, `error`, `debug`) are errors; `src/app/main.ts` is not exempt from any of them (`architecture.test.ts`).

**No inline configuration in `src`.** `noInlineConfig: true` for `src/**/*.ts`, so `eslint-disable` comments do nothing there; `scripts/check-eslint-disables.mjs` additionally rejects undescribed directives, the never-disable rules (`no-static-styles-assignment`, `no-explicit-any`, `ui/sentence-case`) and any `fallow-ignore` comment in `.ts` and `.css`. A fallow exception exists only as an entry with a reason in `.fallowrc.json`, with the owner's approval. One rule is off, `css-dead-surface`: fallow scans markup only and never sees a class set through Obsidian's `cls:` option or `toggleClass`, so every finding is a false alarm; `scripts/check-css-classes.mjs` (part of `pnpm lint`) checks for dead CSS classes instead. The config has no `thresholdOverrides`; `health.maxCrap` is 30 and reads Istanbul coverage from `coverage/coverage-final.json`; `audit.gate` is `new-only`. `ignoreDependencies` and `ignorePatterns` exist only for tooling: `scripts/**`, `test/e2e/**` and `test/lint/**` are outside fallow (still linted by ESLint, which ignores only `dist`, `node_modules`, `.claude`, `scripts/**/*.d.mts`), so the packages only the WebdriverIO specs use or `wdio.conf.mjs` names as strings are listed in `ignoreDependencies`.

**Obsidian API level.** `manifest.json` has `isDesktopOnly: false` and `minAppVersion` 1.13.0; `test/minAppVersion.test.ts` fails when `src` uses an API newer than `minAppVersion`. Phone layout is part of every feature, not a follow-up.

## Gate and smoke

No git hooks and no agent hook. CI (`ci.yml`): job `check` runs typecheck, lint, test, build, plus `fallow audit` on pull requests. Workflow `smoke.yml` runs on every push to `main`, on `workflow_dispatch`, and on a pull request only with the label `smoke` or from a fork (a workflow of its own, so adding the label does not restart `check`); the local run before every PR is the gate. Its job `smoke` runs `pnpm smoke` in the same container as locally, caches the Obsidian download (`SMOKE_CACHE_DIR`, weekly key, since `wdio.conf.mjs` takes the latest Obsidian) and uploads the screenshots as artifact `smoke-screenshots`. Locally the smoke still runs before a PR, on Colima: the script uses the Docker context `colima` whenever it exists, whatever context is active, so it never lands in a Docker Desktop kept for other work ([CONTRIBUTING.md](../CONTRIBUTING.md)). `wdio.conf.mjs` runs every spec twice: desktop and phone emulation (360x800, DPR 2). Specs check the note on disk, not only the UI (changed properties only, the rest byte-identical) and take screenshots of the key states for the PR. The test vault is `hoard-test-vault/`; smoke runs on a temporary copy. Visual regression testing does not exist; the UI still changes on purpose.

## Questioned and kept

- No mechanical acyclicity check between modules: it would only push more permissions into the config.
- `shared` is meant to stay small; that is a guideline, not a lint rule.
- Release tooling (`release.yml`, `scripts/release-decide.mjs`, `lint:bot`) is part of the framework; see the release skill.
