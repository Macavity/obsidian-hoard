---
type: Architecture
title: Storage
description: What Hoard stores where, which class reads and writes it, and what syncs with the vault.
source:
  - src/shared/storage/VaultLayout.ts
  - src/shared/storage/noteWrite.ts
  - src/shared/storage/baseFile.ts
  - src/shared/storage/SharedConfigStore.ts
  - src/shared/storage/LocalStore.ts
  - src/shared/storage/SecretStore.ts
  - src/shared/storage/SecretNames.ts
  - src/shared/services/SourceCache.ts
  - src/shared/listing/ListStateStore.ts
  - src/app/wiring/settings.ts
  - src/app/wiring/rootMove.ts
  - src/modules/books/services/BookSourceCache.ts
  - src/modules/books/domain/listConfig.ts
source_commit: 1baa9b72a345569ddf7ca70d277741dd3b924ce2
---

# Storage

Four places. Two lie in the vault and travel with it; two stay on the device.

```mermaid
flowchart LR
    subgraph vault[Vault: travels with the vault]
        notes["Entry notes<br/>&lt;root&gt;/Movie|Series|Anime|Comics|Books/*.md"]
        base["&lt;root&gt;/Hoard.base (any name)<br/>hoard: block"]
    end
    subgraph device[Device only]
        data["Plugin data file<br/>{ version, ui }"]
        secrets["Obsidian secret storage"]
    end
    EntryReader --> notes
    EntryWriter --> notes
    SharedConfigStore --> base
    SettingsService --> SharedConfigStore
    LocalStore --> data
    ListStateStore --> LocalStore
    DeviceSourceCache --> LocalStore
    SecretNames --> LocalStore
    SecretStore -- read only --> secrets
    SecretStore -- name per key --> SecretNames
```

## Layout: `VaultLayout`

`src/shared/storage/VaultLayout.ts` maps ids to paths. Nothing else builds a path.

- Root: the folder of the first (path-sorted) `.base` file with a top-level `hoard:` key (`detectBase`,
  `VaultLayout.findBase`); `Hoard` (`DEFAULT_ROOT`) when there is none. The root may be the vault root (`''`).
- Type folders are fixed: `Movie`, `Series`, `Anime`, `Comics`, `Books` (`TYPE_FOLDERS`). The folder of a note is its type.
- Entry id = note path below the root without `.md`, e.g. `Series/Dark`. `pathOf(id)` and `classify(path, folders)`
  convert; `classify` accepts only notes directly inside one of the folders passed, so an owner never sees
  another owner's notes.
- Base file: `<root>/<baseName>` (`basePath`): `Hoard.base` if it has a `hoard:` key, otherwise the first `hoard:` base in the root that is not a copy (`<name> <n>.base`) of another; a new base is `Hoard.base`.

The layout is created in `startSettings` (`src/app/wiring/settings.ts`) and handed around as a function
`() => VaultLayout`, because the root changes when a synced base is adopted or moved.

The root follows the base file. `SharedConfigStore.onRelocate` reports a rename or delete of a `.base` and a `hoard:` base that appears while the store is deferred or its base is missing; `SettingsWiring.relocate` then detects the base, builds a new `VaultLayout` from its path, reloads the settings, fixes the folder filter and emits `onRootChanged` if the root differs. `createBaseAt(root)` makes a given root the root and creates the base there (fresh install). The user moves the root with `RootMover` (`src/app/wiring/rootMove.ts`): type folders first, the base last under its own name, via `fileManager.renameFile`. Why and which refusals: [../settings.md](../settings.md).

## Entry notes

One note per entry; its properties are the entry, its `## Notes` section the free text. Format and principles:
[note-format.md](../note-format.md).

- Read: `EntryReader` (`src/shared/services/EntryReader.ts`), one subclass instance per owner.
- Write: `EntryWriter` (`src/shared/storage/EntryWriter.ts`), one subclass instance per owner. See
  [shared-entries](../modules/shared-entries.md) and [edit-and-write](../flows/edit-and-write.md).
- `src/shared/storage/noteWrite.ts` holds the file helpers under the writer: `updateFrontMatter` (Obsidian's
  `processFrontMatter`; returns false instead of throwing and reports `invalid-yaml` or `write-failed`),
  `noteFile`, `freeNotePath` (`<name>.md`, `<name> 2.md`, …), `ensureFolder`, `trashNote` (trash, not delete).
- `src/shared/storage/noteBody.ts` reads and replaces the `## Notes` section only.

## Base file: the `hoard:` block

Every setting lives in the `hoard:` block of the base file. Why: [settings.md](../settings.md).

- `src/shared/storage/baseFile.ts`: pure text functions. `readHoardBlock` parses only the block;
  `writeHoardBlock` replaces or appends only the block and leaves every other line byte-identical;
  `findInFolderPath` / `replaceInFolderPath` touch the one `file.inFolder("…")` line under `filters:` → `and:`;
  `createBaseFile` writes a new base with that filter, one table view and the block.
- `src/shared/storage/SharedConfigStore.ts`: holds the loaded `{ version, settings }`.
  - `load()` reads the block; only keys in `sharedKeys` (`SHARED_SETTING_KEYS`, every key of the default settings)
    are kept. A missing or unreadable block loads as empty settings.
  - `update(patch)` patches the given keys into the block through `vault.process`. An unreadable block is not
    written over: it reports `config-unreadable` and keeps the old in-memory state.
  - `start()` watches the vault: a changed base is reloaded and listeners are told, unless the content equals what
    is loaded (its own write echoing back).
  - No base yet (`deferBase`): nothing is created at start. `ensureBase()` creates folder and base on the first
    write (a settings change, or an owner's first note write); a base that syncs in meanwhile is adopted instead
    (`appeared`: new root, settings reloaded, readers rescan).
  - `ensureFilter()` corrects the folder filter to the root; `'missing'` when the base has none.
- `SettingsService` (`src/modules/settings/services/SettingsService.ts`) sits on the store: validates, fills
  defaults, saves only values that differ. See [settings](../modules/settings.md).

## Plugin data: `LocalStore`

`src/shared/storage/LocalStore.ts` wraps the plugin's `loadData` / `saveData`: a key-value map `ui` under
`{ version: 1, ui }`. Settings never live here.

- `get(key, read)` hands the raw value to a tolerant reader; `set`, `delete`, `renameKey` save the whole file.
- Data with a higher `version` is never written over: `isWritable` is false, changes last for the session, and
  the start shows a lasting notice. Anything else that is not Hoard's starts empty.

Keys in use:

| Key | Written by | Content |
| --- | --- | --- |
| `tab` | `src/app/HoardView.ts` | id of the tab open last |
| `list`, `comicsList`, `booksList` | `ListStateStore` (`src/shared/listing/ListStateStore.ts`) | view, filters, sort, shelf layout, preset per list. [shared-listing](../modules/shared-listing.md) |
| `sources`, `comicSources`, `bookSources` | `DeviceSourceCache` | source cache per owner, see below |
| `collapsedSeasons:<id>` | `src/app/wiring/seasonFolds.ts` | collapsed season indices of one entry; follows a rename, goes with a removal |
| `secretNames` | `SecretNames` | secret names that differ from the default |
| `agentSkillTargets` | `src/modules/agent-skills/services/skillInstallAction.ts` | targets the skills were installed to |

## Device source cache

`DeviceSourceCache<D, F>` (`src/shared/services/SourceCache.ts`): what the sources said, keyed by source id, plus a
check `{ at, result }` per field. Each owner subclasses it with a `SourceCacheSpec` and its own store key:
`SourceCache` (`src/modules/watchlist/services/SourceCache.ts`, key `sources`), `ComicSourceCache`
(`src/modules/comics/services/ComicSourceCache.ts`, key `comicSources`) and `BookSourceCache`
(`src/modules/books/services/BookSourceCache.ts`, key `bookSources`, keyed `openlibrary:<work id>`, fields `details` and `cover`).

- `due(key, field)`: a found value is final; an expiring field (the watchlist's rating, 30 days) is due again
  after its age. A check `transient` is retried after an hour, `notfound` after seven days, `nokey` only after
  `resetNoKey()` (the keys changed).
- `batch(run)` turns a burst of changes into one save; `prune(keep)` drops keys of titles no longer in the vault;
  `onChange` reports the changed key after each save.
- Fields whose value is written to the note (poster, seasons, comic and book cover) keep only their check here.

What goes to the note and what to the cache: [source-refresh](../flows/source-refresh.md) and
[data-sources.md](../data-sources.md).

## Secrets

API keys live in Obsidian's secret storage. Hoard reads them and writes none.

- `SecretStore` (`src/shared/storage/SecretStore.ts`): `read()` returns the trimmed, non-empty values of the four
  keys `tmdbKey`, `omdbKey`, `tenraiKey`, `comicVineKey`, each looked up under the name the device uses.
- `SecretNames` (`src/shared/storage/SecretNames.ts`): the name per key, in `LocalStore` under `secretNames`.
  Only names that differ from the default (`hoard-tmdb-key`, `hoard-omdb-key`, `hoard-tenrai-key`,
  `hoard-comicvine-key`) are stored; `''` means the user unlinked the key.
- An Obsidian without `app.secretStorage` holds no key (`NO_SECRET_STORAGE` in `src/app/wiring/sources.ts`).
- `syncKeys` in `src/app/wiring/sources.ts` compares the keys with the ones last seen and calls `resetNoKey()` on
  both caches after a change.

## What syncs, what stays

| Data | Place | Travels with the vault |
| --- | --- | --- |
| Entries, notes text | entry notes | yes |
| Settings | `hoard:` block of the base file (`Hoard.base` by default) | yes |
| List state, open tab, collapsed seasons | plugin data file | no |
| Source cache | plugin data file | no |
| Secret names, skill targets | plugin data file | no |
| API keys | Obsidian secret storage | no |

The code treats the plugin data file as device-local (comment on `DataPlugin` in `LocalStore.ts`); whether a sync
tool carries the plugin folder is outside the code.
