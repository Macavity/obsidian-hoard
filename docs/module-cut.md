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

`settings` (`src/modules/settings/`) and `watchlist` (`src/modules/watchlist/`) are the first module zones (`.fallowrc.json`). Each may import `design-system` and `shared`.

- **Edge `watchlist -> settings`, types only** (`allowTypeOnly`). A module that reads settings says so with this edge; `settings` imports no module, so there is no cycle. This is the pattern for every further module.
- **`settings/exports.ts`** is the public surface: the read-only model `ReadonlySettings` and the read role `SettingsRead<S>`. The mutable `HoardSettings` and writing (`SettingsWrite`) stay inside `settings` and `app`.
- **Slices.** A consumer names the settings it reads as `Pick<ReadonlySettings, ...>` (`CardSettings`, `TabSettings`, `DetailSettings`, `ProgressSettings`, `AddFormSettings`, `AddSettings`) and takes `SettingsRead<ThatSlice>`, or `Pick<SettingsRead<ThatSlice>, "get">` when it does not listen. No consumer takes the whole model. `src/app/wiring/` hands in the one `SettingsService`.
- `watchlist` has no `exports.ts`: nothing outside `app` imports it yet.
- **Wiring.** Instances exist only in `src/app/wiring/`: `settings.ts` (root, base store, settings service, settings tab), `watchlist.ts` (reader, writer, view, openers), `seasonFolds.ts` (collapsed seasons in the device store) and the composition `compose.ts`. Dependencies are separate constructor parameters, never a `*Deps` bag.
- Settings are read through `SettingsRead` and written through `SettingsWrite`; the watchlist through `WatchlistRead` and `WatchlistWrite`.
- The Type folders are shared vocabulary (`shared/storage/VaultLayout`). The five status names are written twice: in `watchlist/domain` for the rules, which owns them, and in `settings` as the keys of `statusColors`, since `settings` cannot import `watchlist`. A type test in `watchlist/ui/cardModel.test.ts` fails the typecheck when the two lists differ.
