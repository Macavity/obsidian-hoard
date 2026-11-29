# Contributing

Thanks for your interest in contributing to Hoard. For anything beyond a small fix, open an issue or a discussion first so the change is agreed before you write it.

## Development setup

```bash
pnpm install
pnpm dev        # watch build
pnpm build      # typecheck + production build
```

Build artifacts (`main.js`, `manifest.json`, `styles.css`) are produced in `dist/`; `manifest.json` is copied there from the repo root and `styles.css` is bundled from the component stylesheets, each beside its component (`IconButton.css` next to `IconButton.ts`); `src/styles/index.css` `@import`s them in cascade order; both are rebuilt on change during `pnpm dev`). To install the build into a real vault, `pnpm vault:link [vault-name]` copies `dist/` into that vault's plugin folder.

## Testing

`pnpm test` runs vitest + happy-dom with coverage; `obsidian` is mocked in `test/__mocks__/obsidian.ts`.

- A test sits next to its source: `src/**/*.test.ts`, `scripts/**/*.test.mjs`.
- `test/` holds only shared helpers (fakes, DOM helpers, the Obsidian mock) and the architecture test (`test/architecture.test.ts`).

## Test vault

`hoard-test-vault/` is a vault inside the repo. Integration runs (`pnpm smoke`) use a temporary copy of it, never a working vault. For manual testing in your own Obsidian, all CLI calls go through `scripts/lib/cli.mjs`, which always passes `vault="hoard-test-vault"` and aborts unless that vault is registered at the main checkout's `hoard-test-vault` (override with `HOARD_TEST_VAULT`). Git worktrees share that vault.

Setup for manual testing in your own Obsidian (once; `pnpm smoke` needs none of it):

1. `pnpm vault:link-test` creates the symlink `hoard-test-vault/.obsidian/plugins/hoard` -> `dist/` (a symlink, not a Finder alias).
2. `pnpm vault:open`, confirm "Open folder as vault" in Obsidian, turn off Restricted mode and make sure `hoard` is enabled.
3. `pnpm dev` in one terminal; `pnpm reload` after each rebuild.

Commands:

- `pnpm vault:reset` disables `hoard`, removes any modal left open, restores `hoard-test-vault/` to `HEAD`, removes untracked files, writes the seed `scripts/fixtures/hoard-data.json` as `data.json`, waits until Obsidian's index matches the disk and enables `hoard` again.
- `pnpm ide:css-vars` regenerates `scripts/ide/obsidian-variables.css` from the running test vault: a reference list of Obsidian's own CSS variables so the IDE resolves them; it is never bundled.
- `pnpm vault:theme <name|default>` switches the vault to a theme from `scripts/themes.json` (downloaded on first use into the git-ignored `hoard-test-vault/.obsidian/themes/`). Check any stylesheet change against a few themes, light and dark.
- `pnpm reload` reloads the plugin in the running vault.
- `pnpm vault:reset` refuses (exit 1, nothing touched) while untracked notes would be deleted, in this checkout or in the registered vault; move or version them, or pass `--force`.

Windows: the `obsidian` command exists once the command line interface is enabled in Obsidian's settings (General), and only in terminals opened after that. Nothing brings the Obsidian window to the front there, so keep it visible and uncovered yourself.

CLI calls time out after 30 s; keep the test vault window visible, otherwise Chromium throttling causes timeouts. If Obsidian hangs, run `obsidian vault="hoard-test-vault" reload` and `pnpm vault:reset`.

Fixtures are hand-written notes. Every feature adds notes for its cases, edge cases included (broken properties, a minimal note), and lists them in `hoard-test-vault/Welcome.md`.

## Smoke

`pnpm smoke [--spec test/e2e/specs/<step>.e2e.mjs]` builds, then runs the WebdriverIO specs (`test/e2e/specs/`) in a Linux Docker container on a virtual display, through `wdio-obsidian-service`, which downloads its own Obsidian. A Docker runtime must be running; for maintainers that is Colima, never Docker Desktop (see below). The image is built once per lockfile state. Nothing touches your own Obsidian or the registered vault, no window opens, and runs in several worktrees can overlap. Run it locally before you open a PR. CI runs it (workflow `smoke.yml`, screenshots as artifact `smoke-screenshots`) on every push to `main`, on demand (`workflow_dispatch`), and on a pull request only with the label `smoke` or from a fork; set the label when the local run is not enough, e.g. you could not run it. A full run takes about 3 min in two phases: first every spec that asks no live source, 4 in parallel (`WDIO_MAX_INSTANCES` overrides); then the specs that ask the rate-limited live sources (Tenrai, Cinemeta, Wikidata…), one Obsidian at a time, desktop and phone included (`API_SPECS` in `wdio.conf.mjs`; a new spec that asks a source goes on that list). What a unit test can check belongs in a unit test, not in a spec: specs keep what needs the real app.

The image and the Obsidian cache need about 3–4 GB. If Docker Desktop keeps its data on a disk that is not always there, give the smoke a runtime of its own on the internal disk: `brew install colima docker`, then `colima start --cpu 4 --memory 8 --disk 20` (VM disk under `~/.colima`, grows as needed; `--disk` applies only when the VM is created, later starts need just `colima start --cpu 4 --memory 8`). `pnpm smoke` uses the context `colima` whenever it exists, whatever context is active, and the active context only without it (as on the CI runner); `SMOKE_DOCKER_CONTEXT=<name>` picks one explicitly. `colima start` makes `colima` the active context for every `docker` command; if you use Docker Desktop for other work, switch back with `docker context use desktop-linux`. `SMOKE_CACHE_DIR=<dir>` keeps the Obsidian download in a host directory instead of the volume `hoard-smoke-obsidian-cache`.

`pnpm smoke:native` runs the same specs on the host desktop: real Obsidian windows open and take the focus briefly. To keep that rare, all specs of a variant share one Obsidian there (`WDIO_ONE_INSTANCE=1`, set by the script): it starts once for desktop and once for phone, plus the restart the `load` spec asks for, and `test/e2e/root.mjs` puts it back on the fixture notes and the seed between spec files, without a restart. After a failed test the rest of that spec file is skipped and the next file runs. With `--spec` the named spec gets an Obsidian of its own, as in the container. Use it for screenshots that should look like macOS (the container renders with another font and DPR 1 on desktop) and for debugging; `WDIO_SHOW=1` keeps the window in front. It never uses your Obsidian profile: `wdio.conf.mjs` gives the sandbox its own `HOME` and fails the run if `~/.obsidian-cli.sock` changed.

- Every spec runs twice, in the container each in a fresh Obsidian with its own temporary copy of `hoard-test-vault/` and the seed `scripts/fixtures/hoard-data.json` as `data.json` (the vault as it is in the working tree, without the local Obsidian state git ignores: a linked plugin, themes, the workspace): desktop and phone (360x800, DPR 2, `body.is-phone`). A feature works in both or it is unfinished.
- Specs reach only the main window: the test vault's `app.json` sets `settingsPopoutWindow: false`, since desktop Obsidian otherwise opens the settings in a window of their own.
- `shot(step, name)` writes screenshots to `$SMOKE_OUT/<step>/<name>--<variant>.png` (variant `desktop` or `phone`; default `$SMOKE_OUT` is `test/e2e/screenshots/` in the checkout, git-ignored, for `pnpm smoke` and `pnpm smoke:native`; it lies inside the checkout because Colima shares only the home directory with its VM). A failed test leaves `failed--<variant>.png` there.
- Checks that need a TMDB or OMDb API key are skipped and logged in the sandbox, which has no keys.
- The specs check what the feature does, starting with: the plugin loads and its manifest matches `package.json`.
- Screenshots of the key states go into the pull request together with the smoke result.

## Code quality

[Fallow](https://fallow.tools) measures dead code, duplication and complexity; the policy lives in `.fallowrc.json`.

- `pnpm quality` analyzes the whole repo and must pass before you open a PR. No unused exports, no duplicates, no function above the thresholds (cyclomatic 20, cognitive 15, CRAP 30).
- `pnpm quality:audit` checks only the files you changed against `main` and fails on findings your change introduces. CI runs the same audit on every PR.
- `pnpm check` runs typecheck, lint, test and quality in one go; `pnpm typecheck`, `pnpm lint`, `pnpm test` exist for quick iteration.
- Handle findings by fixing the code. `fallow-ignore` comments are forbidden. An intentional exception is an entry with a reason in `.fallowrc.json` (`entry`, `usedClassMembers`, `ignoreDependencies`, `thresholdOverrides`), needs the maintainer's approval, and is justified only when splitting further would make the code worse and tests cover it. Never raise thresholds to hide a hotspot.
- `pnpm lint` mirrors the Obsidian review bot: every `eslint-disable` needs a `-- reason`, some rules can never be disabled (`scripts/lib/eslint-disables.mjs`), and every class in any `src/**/*.css` must be referenced from `src/` (`scripts/check-css-classes.mjs`).
- Layer and module-edge rules are enforced by ESLint, `.fallowrc.json` and `test/architecture.test.ts`. Changing a module's `exports.ts`, a module edge or those rule files is a reviewed rule change (CI job `rules-changed`).

## Community plugin scanner

Obsidian's plugin directory lints every submitted plugin with `eslint-plugin-obsidianmd`. Its adjustments to the recommended config are documented on the plugin's [configuration page](https://github.com/obsidianmd/eslint-plugin/blob/master/docs/configuration.md#community-plugin-scanner-configuration). It skips `**/i18n/**`, `**/scripts/**`, `**/test/**`, `**/docs/**` and all `.mjs` files, and turns the sentence-case rules off. `pnpm lint:bot` applies that configuration to the tracked sources and prints findings per rule and level (information only, exit code 0; `--list` adds file and line). It is a reading of the documentation, not the scanner itself, so it can lag behind.

## Pull requests

- Branch names: `feat/<ticket>-<short-description>`, `fix/<ticket>-<short-description>` or `release/<version>`.
- Keep changes focused; one topic per PR.
- Before opening: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm quality:audit`, `pnpm build` and `pnpm smoke`. CI runs the check job (with `fallow audit` on pull requests) and `rules-changed`; `smoke` only as described under Smoke.
- The PR body starts with why, then what changed, with screenshots of the visible change.
- A PR that changes user-visible behaviour adds a line under `## [Unreleased]` in `CHANGELOG.md`.

## Releases

Maintainers cut releases with `pnpm version <patch|minor> --no-git-tag-version` (updates `manifest.json` and `package.json`; `versions.json` gains the new stable version), move the `Unreleased` section of `CHANGELOG.md` under the new version (`## [x.y.z]`), check the README, commit on a `release/<version>` branch and merge it through a PR. Merging publishes: the release workflow reruns the gate, tags the merge commit with the bare version, builds and attaches `main.js`, `manifest.json` and `styles.css` from `dist/` with build provenance attestation and uses the version's `CHANGELOG.md` section as the release notes. Agents follow `.claude/skills/release/SKILL.md`.
