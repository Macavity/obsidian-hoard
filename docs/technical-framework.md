# Technical framework

The tooling is copied from the earlier version. A 1:1 copy is the default; a deviation needs a clear need. This page lists only the deviations and the rules that were questioned and kept.

## Deviations from the earlier version

- **fallow exceptions.** The repo starts without `thresholdOverrides` and without `ignore*` entries, apart from the tooling exclusion below. Inline `fallow-ignore` is forbidden in `.ts` and `.css`, because an inline exception goes unseen. An exception exists only as an entry with a reason in `.fallowrc.json`, needs the owner's approval, and is justified only if splitting further would make the code worse and test coverage is in place. The thresholds (cyclomatic 20, cognitive 15, CRAP 30) are written into the config so a fallow update cannot move them silently.
- **Tooling scripts.** `scripts/**` and the smoke flows are tooling. They are linted, since ESLint is about style, but fallow does not apply to them: they are excluded by a fixed config entry, not by a threshold exception. Because the smoke flows are excluded, fallow cannot see what they import: the packages only the WebdriverIO specs use (`@wdio/globals`, `mocha`, `wdio-obsidian-service`) and the ones `wdio.conf.mjs` names as strings (`@wdio/local-runner`, `@wdio/mocha-framework`) are listed in `ignoreDependencies`.
- **TypeScript.** `strict: true`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `noFallthroughCasesInSwitch`. `target`, `lib` and esbuild are all ES2022. No `allowJs`. `@ts-ignore` and `@ts-nocheck` are banned; `@ts-expect-error` needs a description and is allowed only in `test/**` and `*.test.ts` files.
- **ESLint.** `obsidianmd/settings-tab/prefer-setting-definitions` is on: the settings tab is new, so it uses the declarative settings API from the start (`minAppVersion` 1.13 or later). `no-empty-function` and `no-prototype-builtins` are on. Only `dist/**`, `node_modules/**` and `.claude/**` are ignored; `scripts/**` is linted.
- **Dependency injection.** Two services that need each other are a cut error; wiring them together with lambdas is not an accepted way out. `main.ts` is a lifecycle shell (`onload`, `onunload`, registrations). The object graph is built in `src/app/wiring/`, one file per module plus one composition file.
- **Layers inside a module.** `ui/` may import values (functions, constants, enums) from the `services/` of its own module, not only types. Creating instances stays restricted to `src/app`.
- **Tests.** A test file sits next to its source file (`Foo.ts`, `Foo.test.ts`) and belongs to the zone of its module. `test/` holds only shared helpers (fakes, DOM helpers, the Obsidian mock) and `architecture.test.ts`. It imports nothing from `src`; fakes for domain types live in their module. Every zone may import `test/`, but ESLint allows that only in `*.test.ts`.
- **Zones.** The repo starts with the frame only: `app`, `design-system`, `shared`, `styles`, `tooling`, `test-helpers`. Module zones and their edges come with each module; see `module-cut.md`. Each component's stylesheet sits beside it; the `styles` zone only holds the entry that sets their order.
- **Gate.** No git hooks and no agent hook. The gate is the CI job on the pull request plus the verification step before opening one: typecheck, lint, tests, `fallow audit`. The verification step also runs the smoke, which runs locally in Docker (faster than CI) and therefore stays out of CI; see below.
- **Dropped.** `npm-proxy.mjs` (replaced by `packageManager` and `engines`), `lint-wrapper.mjs` (replaced by a plain command chain), `.coderabbit.yaml`, unused devDependencies. The pnpm overrides are derived anew from `pnpm audit`, not copied.

## Mobile, test vault and smoke

All three are elementary parts of the framework, present from the start.

- **Mobile.** The plugin is not desktop-only, and `src` uses no desktop-only API. Every feature task delivers its behaviour in the phone layout too; a task that works on desktop only is unfinished. Phone first: there is no tablet CSS ahead of need.
- **Test vault.** A vault inside the repo, with the scripts to link, open, reset and reload it for manual testing; the smoke runs on a temporary copy instead. The technical framework task brings the vault (nearly empty) and the scripts. Every feature task adds hand-written notes for its cases, edge cases included (broken properties, a minimal note).
- **Smoke.** Flows played in Obsidian against a temporary copy of the test vault: WebdriverIO specs in a Docker container, with a native desktop variant (`pnpm smoke:native`). The technical framework task brings the runner and one step: the plugin loads without an error. Every feature task adds the flows for its behaviour. Every flow also runs at phone width.
- **Smoke specs** check the note on disk, not only the UI: exactly the expected properties change, everything else stays byte-identical.
- **Screenshots.** A pull request needs screenshots. The smoke takes them at the key states of the flows a task adds, on desktop and at phone width, and they go into the pull request together with the smoke result.
- **No visual regression for now.** Comparing styles or pixels between two builds pays off once the layout is stable; until then every task changes the UI on purpose.

## Questioned and kept

- **`audit.gate: new-only`** stays.
- **Boundaries** stay as they are: explicit zones and edges in `.fallowrc.json`, `requireAllFiles`, the ESLint barrel rule, `architecture.test.ts` and the `exports-reviewer` agent. `shared` may import from a module through a listed edge, types as well as values such as enums. `shared` is meant to stay small and a rare way out; that is a guideline, not a lint rule. There is no mechanical acyclicity check, since it would only push more permissions into the config. There are no cycles between modules.
- **Layer rules** stay: `ui/` imports neither `shared/storage` nor `src/app`; services import no UI.
- **The `new` rule** keeps its name suffixes `Manager` and `Service` and gains `Reader`, `Writer`, `Cache` and `Gateway`. A service-like class with another suffix must be added to the rule and to `architecture.test.ts`.
- **`no-unsafe-type-assertion`** keeps its hand-kept file list. Every new file that reads outside data (API responses, note properties, stored settings, cache) must be added to it.
- **`obsidianmd/ui/sentence-case`** stays off: the rule knows only English.
- **Release tooling** (`release.yml`, release scripts, `lint:bot`) is part of the framework from the start.
