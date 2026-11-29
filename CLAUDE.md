# Hoard

Obsidian plugin (id `hoard`). Package manager: pnpm.

## Commands

- `pnpm build` – typecheck + production build into `dist/`
- `pnpm dev` – watch build
- `pnpm lint` / `pnpm lint:fix`
- `pnpm test` – vitest + happy-dom; also writes Istanbul coverage to `coverage/`, which fallow reads for CRAP scores. Missing coverage, not refactoring, is the usual fix for a CRAP finding.
- `pnpm quality` – fallow full-repo analysis (dead code, dupes, complexity)
- `pnpm quality:audit` – fallow audit of changed files vs `main`; also runs in CI
- `pnpm check` – typecheck + lint + test + quality
- `pnpm smoke` – integration check (desktop + phone): WebdriverIO specs in a Docker container, own temporary copy of `hoard-test-vault/`, no window; specs that ask live sources run in a serial phase of their own (`API_SPECS` in `wdio.conf.mjs`), and what a unit test can check is not repeated in a spec; needs Colima running: `colima start --cpu 4 --memory 8`. It always uses the Docker context `colima` when it exists, whatever context is active. `colima start` makes `colima` the active context; switch back with `docker context use desktop-linux` (Docker Desktop serves other, unrelated containers). Never start Docker Desktop for the smoke: it is never the right fix for a smoke that cannot reach Docker. In CI it runs on `main` pushes, and on PRs only with the label `smoke` or from a fork (see CONTRIBUTING.md)
- `pnpm smoke:native` – same specs on the host desktop, one Obsidian per variant (a window opens and takes the focus a few times per run); for macOS-looking screenshots, debugging, and when Docker is not running
- **Gate before every PR** (no git or agent hook): `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm quality:audit`, `pnpm build`, `pnpm smoke`.
- `pnpm quality:audit` exits 0 with advisories open: its "Styling" section (duplicate blocks, dead surface, selector complexity) is only a warning locally, but CI posts it on the PR as "Review needed". Before a PR, read that section, not just the exit code: fix what is a real duplicate or dead rule, and name the rest to the user with the reason (e.g. a class set from TypeScript).
- `fallow-ignore` comments are forbidden. Any fallow exception (`thresholdOverrides`, config `ignore*` entries) needs the user's explicit approval first, as a config entry with a reason. Never add one on your own.
- A change to a `src/modules/*/exports.ts` (a module's public surface), a new module edge in `.fallowrc.json`, or a new import of module exports in `src/shared/`, goes through the `exports-reviewer` agent (`.claude/agents/exports-reviewer.md`) before it is committed. Fix or answer every challenge; unresolved ones go to the user.

## Skills

Obsidian knowledge lives in `.claude/skills/` (`obsidian-dev`, `obsidian-ops`, `obsidian-ref`, `project`, `release`). Maintained by hand.

## Codebase wiki

- `docs/` is the source-grounded wiki of this codebase. Before touching an unfamiliar area, read `docs/index.md` and follow its links instead of re-exploring `src/`. Load pages on demand; the code stays the source of truth.

## Github Code Review Policies

- **NEVER respond to comments on GitHub as the User.** 
- When you fixed and pushed a review finding, resolve its thread yourself, without a reply.
- When in doubt about any other outward action through their account, ask first.
- **No hidden memory — this repo is the only source of truth.** Agent memory outside the repo is not documentation: it is unreviewed, invisible to the human, and drifts against the code. Never cite it as fact or act on it without re-deriving from the repo first. Findings worth keeping get written into docs/.
- **Specs and plans are local, never committed.** Write them to `.claude/specs/` and `.claude/plans/` (both git-ignored), whatever path a skill suggests by default.
- **Never commit on `main`.** Every change, goes on a branch and lands through a PR. Before the first commit, check the branch; on `main`, create one first.
- Commit your work as you go, usually one per group of tasks which relate together.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/): `type(scope): summary`, e.g. `feat(settings): add sync toggle`, `fix`, `refactor`, `docs`, `test`, `chore`, `ci`.
- Keep your output concise and focused.

## Pull requests

Ensure the branch name follows the pattern feat/{ticket}-{short-description}, fix/{ticket}-{short-description}, or release/{version}.

Body:
- **Start with Why** - Motivation of the change, concise.
- **What changed** - Summary of the change, concise.
- **Screenshot** of the visible change, taken in the test vault with `obsidian vault="hoard-test-vault" dev:screenshot path=<file>`. Push it as `pr-<branch>.png` to the orphan branch `screenshots` (never to `main`) and embed it as `https://github.com/<owner>/<repo>/blob/screenshots/<file>?raw=true`; a `raw.githubusercontent.com` URL answers 404 while the repository is private.
- One line linking the wiki pages changed in this PR; they hold the decisions. 
- Known, untouched problems may follow as a final line.

**Anyone else** (fork or external maintainer) – the owner reviews without your context. Body:
- Ensure this change is wanted before opening a PR. If unsure, open an issue or a discussion first.
- All of the above.

## Terminology

