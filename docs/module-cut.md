# Module cut

## Owners

Two modules own entries, cut by the form of progress:

- `watchlist` owns `Anime`, `Movie` and `Series`.
- `comics` owns `Manga` and `Comic`.

No module knows all Types. Each owner reads only the folders of its own Types. There is no shared entry index and no shared dispatcher.

Most features are specific to one owner and stay there. Only what is listed below is shared.

## What goes where

- **Shared UI** lives in `design-system`. Its components know no Type: they get rows, field definitions and callbacks.
- **`domain/`** holds types and pure functions about glossary terms (see `context.md`), nothing else: no Obsidian, no I/O, no UI, no state. `shared/domain` holds only the Entry base contract and the vocabulary every owner uses. Anything specific to a Type lives in the `domain/` of its owner.
- **`shared/listing`** holds the list logic that is the same for every owner: search, filter, sorting, shelves. Generic and strictly typed, without state and without knowledge of a Type.
- **`shared/util`** holds helpers that touch no glossary term. One file per topic, no catch-all file.

## Kinds of classes

- No managers. A class does one thing: a `*Reader` reads and holds the entries of its owner and reports changes, a `*Writer` writes notes, a small `*Service` does one task. Rules about progress, status and dates are pure functions in `domain/`.
- No codecs. Turning note properties into an entry and back is two pure functions per Type, kept in the owner.

## Boundaries

The technical framework starts with an empty frame: `app`, `design-system`, `shared`, `styles`, `tooling` and `test-helpers`. The zone of a module and its edges are defined when the module is built.

Rules for those edges:

- The spec of the task that adds a module names its zone and its edges.
- No cycles between modules, checked in review.
- A module that only reads and is called by nobody depends on the owners (the dashboard). A module that owners call defines the interface itself and the owners implement it (the add dialog).
- `shared` may import a module through a listed edge, as a rare way out.

## Zones as built

`settings` (`src/modules/settings/`) and `watchlist` (`src/modules/watchlist/`) are the first module zones (`.fallowrc.json`). Each may import `design-system` and `shared`; neither imports the other, and only `app` imports both.

- **No edge `watchlist -> settings`.** The watchlist UI declares the slice of settings it reads as a module-local type (`TabSettingsRead`, `DetailSettingsRead`, `ProgressSettingsRead`, `AddSettingsRead`). The `SettingsService` satisfies them structurally, and `src/app/wiring/` hands it in. An edge would add a reviewed rule and a public surface for a handful of read-only fields; the slice types keep each consumer's needs visible where they are used.
- **No `exports.ts` yet.** A module gets its public surface with its first consumer outside `app`; `app` imports module files directly.
- **Wiring.** Instances exist only in `src/app/wiring/`: `settings.ts` (root, base store, settings service, settings tab), `watchlist.ts` (reader, writer, view, openers), `seasonFolds.ts` (collapsed seasons in the device store) and the composition `compose.ts`. Dependencies are separate constructor parameters, never a `*Deps` bag.
- Settings are read through `SettingsRead` and written through `SettingsWrite`; the watchlist through `WatchlistRead` and `WatchlistWrite`.
- The Type folders are shared vocabulary (`shared/storage/VaultLayout`). The five status names are typed twice, in `settings` for their colours and in `watchlist/domain` for the rules; without an edge, neither module imports the other's copy, and the colour record is keyed by the same fixed strings.
