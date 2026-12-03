---
type: Architecture
title: Architecture overview
description: Which zones and layers exist, which imports between them are allowed, and where objects are built.
source:
  - .fallowrc.json
  - eslint.config.mjs
  - test/architecture.test.ts
  - src/app/main.ts
  - src/app/wiring/compose.ts
  - src/modules/settings/exports.ts
  - src/modules/add/exports.ts
  - src/shared/i18n/index.ts
  - src/styles/index.css
source_commit: 1baa9b72a345569ddf7ca70d277741dd3b924ce2
---

# Architecture overview

How the code is cut. The reasons are in [module-cut.md](../module-cut.md) and
[technical-framework.md](../technical-framework.md).

## Zones

| Zone | Path | Holds |
| --- | --- | --- |
| `app` | `src/app/**` | Plugin class (`main.ts`), composition root (`wiring/`), `HoardView.ts`, `notices.ts`. See [startup](../flows/startup.md). |
| `design-system` | `src/design-system/**` | Type-free UI building blocks. See [design-system](../modules/design-system.md). |
| `shared` | `src/shared/**` | `api`, `domain`, `i18n`, `listing`, `services`, `storage`, `util`. See [shared-api](../modules/shared-api.md), [shared-entries](../modules/shared-entries.md), [shared-listing](../modules/shared-listing.md), [storage](storage.md). |
| `settings` | `src/modules/settings/**` | [settings](../modules/settings.md) |
| `watchlist` | `src/modules/watchlist/**` | Owner of `Movie`, `Series`, `Anime`. [watchlist](../modules/watchlist.md) |
| `comics` | `src/modules/comics/**` | Owner of `Comics`. [comics](../modules/comics.md) |
| `books` | `src/modules/books/**` | Owner of `Books`. [books](../modules/books.md) |
| `add` | `src/modules/add/**` | The add dialog of all owners. [add-title](../flows/add-title.md) |
| `agent-skills` | `src/modules/agent-skills/**` | Installer of the bundled agent skills. [agent-skills.md](../agent-skills.md) |
| `styles` | `src/styles/**` | `index.css`: one `@import` per component stylesheet, in cascade order. |

Each module is one zone (`boundaries.zones` in `.fallowrc.json`, with `coverage.requireAllFiles` on). Three more
zones are not plugin source: `tooling` (`*.mjs`, `vitest.config.ts`), `test-helpers` (`test/**`) and `obsidian-mock`
(`test/__mocks__/obsidian.ts`).

## Allowed edges

Source of truth: `boundaries.rules` in `.fallowrc.json`. Everything not listed is forbidden.

```mermaid
flowchart TD
    app --> settings & watchlist & comics & books & add & agentSkills[agent-skills]
    app --> ds[design-system]
    app --> shared
    watchlist -. type only .-> settings
    watchlist -. type only .-> add
    comics -. type only .-> settings
    comics -. type only .-> add
    books -. type only .-> settings
    books -. type only .-> add
    settings & watchlist & comics & books & add --> ds
    settings & watchlist & comics & books & add & agentSkills --> shared
    ds --> shared
    styles -. "@import css" .-> app & ds & watchlist & comics & books & add
```

- `shared` imports no other source zone; `design-system` imports only `shared`.
- `settings`, `add` and `agent-skills` import no module. `agent-skills` has no edge to `design-system`.
- `watchlist`, `comics` and `books` do not import each other. Their edges to `settings` and `add` are `allowTypeOnly`.
- Nothing imports `app`.
- Every source zone may also import `test-helpers` (`test/**`) and `obsidian-mock`; ESLint narrows that to
  `*.test.ts` files, and `test/` itself must not import `src`.

Inside `shared` the non-test imports are: `util` → nothing; `domain` → `util`; `api` → `domain`;
`storage` → `domain`, `util`; `services` → `api`, `domain`, `storage`, `util`; `listing` → `domain`, `storage`,
`util`; `i18n` → `api` (`apiErrorText.ts` only). No tool enforces this inner order.

## exports.ts

fallow decides which module edges exist; ESLint (`import-x/no-restricted-paths`) decides that they go through
`src/modules/<m>/exports.ts`. That holds for other modules, for `shared` and for `design-system`; `src/app` is exempt
and imports module internals directly.

- An `exports.ts` may only re-export by name from its own module (no `export *`, no definitions, no `../`).
- Today two exist. `settings/exports.ts`: types `ReadonlySettings`, `SettingsRead`. `add/exports.ts`: types
  `AddCreator`, `AddDone`, `AddFinder`, `AddFormContext`, `AddFormHandle`, `AddHit`, `AddKind`, `AddSearch`. `app` imports `addOwner` and `AddOwner` from
  `add/domain/provider.ts` directly (exempt, like all of `src/app`).
- `watchlist`, `comics`, `books` and `agent-skills` have none: only `app` imports them.
- A change to an `exports.ts` or a new edge goes through the `exports-reviewer` agent (see `CLAUDE.md`).

## Layers inside a module

`domain/`, `services/`, `ui/` (`add` has no `services/`). Observed direction: `ui` → `services` → `domain`;
`domain` imports neither. No `domain/` file imports `obsidian`.

Enforced by `eslint.config.mjs`, tested in `test/architecture.test.ts`:

- **UI** (`src/modules/*/ui/**`): no import from `shared/storage` or `app`. It may import i18n, `shared/domain`,
  the design system and the interfaces of its own services.
- **Services** (`src/modules/*/services/**`, `src/shared/services/**`, `src/shared/storage/**`, `src/shared/api/**`):
  no import of `ui/`, `design-system/` or `i18n`; no `App`, `Modal`, `Notice`, `Setting`, `PluginSettingTab`,
  `ItemView`, `Menu` from `obsidian`, no namespace or default import of it. They report a code
  (`StorageNotice` in `src/shared/storage/storageTypes.ts`); `src/app/notices.ts` turns it into text.
- **Everywhere outside `src/app`**: no `this.app`, and no `new` of a class named `*Manager`, `*Service`, `*Reader`,
  `*Writer`, `*Cache` or `*Gateway` (tests excepted).
- **Everywhere in `src`**: no `*Deps` type, no identifier `deps`, no rest parameter in a constructor, no inline
  style, no inline ESLint directive.
- **Files that read outside data** (a fixed list in `eslint.config.mjs`): no unsafe type assertion.

## Composition root

`src/app/main.ts` holds the `Plugin` subclass and nothing else: `onload` sets the language and calls `compose(this)`
from `src/app/wiring/compose.ts`; `onunload` calls the returned `unload()`. Every reader, writer, cache, gateway and
service is constructed in `src/app/wiring/`, with its dependencies as explicit constructor parameters, and handed to
the UI. What a module needs from another module at run time (the settings buttons that refresh titles, the add dialog
with its owners) is assembled there too. Step by step: [startup](../flows/startup.md).

## i18n

`src/shared/i18n/index.ts` holds the registry `{ en, de }`; each language is a folder of topic files
(`en/index.ts`, `de/index.ts`).

- `setLanguage(lang)` builds a lookup chain: exact language, base language (`de-AT` → `de`), then `en`; languages
  not in the registry are skipped. `main.ts` calls it first in `onload` with Obsidian's `getLanguage()`.
- `t(key, params?)` walks the chain and returns the first hit, replaces `{name}` placeholders, and falls back to
  the key itself. It never throws. `TranslationKey` is derived from the English files, so a missing key is a type
  error.
- A leaf may be `{ one, other, zero? }`: the form is picked from `params.count` with `Intl.PluralRules` of the
  first language in the chain.
- Services and storage must not import i18n (see above); UI, design system and `app` call `t()`.
