---
type: Module
title: Shared entry reader, writer and source cache
description: What the generic EntryReader, EntryWriter and DeviceSourceCache do, and how an owner (watchlist, comics, books) parametrises them.
source:
  - src/shared/services/EntryReader.ts
  - src/shared/storage/EntryWriter.ts
  - src/shared/storage/noteWrite.ts
  - src/shared/storage/noteBody.ts
  - src/shared/services/SourceCache.ts
  - src/shared/domain/entry.ts
  - src/shared/util/patchList.ts
  - src/modules/watchlist/services/WatchlistWriter.ts
  - src/modules/watchlist/services/WatchlistReader.ts
  - src/app/wiring/owners.ts
  - src/shared/services/EntrySourceRefresh.ts
  - src/modules/books/services/booksWriter.ts
  - src/modules/books/services/BookSourceCache.ts
  - src/app/wiring/books.ts
source_commit: 1baa9b72a345569ddf7ca70d277741dd3b924ce2
---

# Shared entry reader, writer and source cache

Three generic classes in `src/shared/` carry every owner's data: `EntryReader` holds the entries of an owner's type folders in memory, `EntryWriter` writes their notes, `DeviceSourceCache` keeps what the sources said on the device. They know no Type and no property name; an **owner** ([watchlist](watchlist.md), [comics](comics.md), [books](books.md)) supplies those. The reasons behind careful writing are in [../watchlist.md](../watchlist.md) and [../note-format.md](../note-format.md); one edit end to end is [../flows/edit-and-write.md](../flows/edit-and-write.md).

## Building blocks

| File | What it is |
| --- | --- |
| `shared/domain/entry.ts` | `EntryBase`: fields every owner's entry has (`id`, `name`, `status`, `rating`, dates, `url`, `cover`, `category`, `favorite`, `dateFavorited`); `withFavorite(e, on, now)` |
| `shared/services/EntryReader.ts` | `EntryRead<E>` (`list`, `get`, `onChange`), `EntryReader<E, T>`, `FromProps<E, T>` |
| `shared/storage/EntryWriter.ts` | `EntryWrite<E>`, `EntryWriter<E>`, `EntryWriterSpec<E>`, `WriterEntries<E>`, `SaveResult`, `WriteOptions` |
| `shared/storage/noteWrite.ts` | `updateFrontMatter`, `noteFile`, `freeNotePath`, `parentOf`, `ensureFolder`, `trashNote` |
| `shared/storage/noteBody.ts` | `extractNotes`, `replaceNotesSection` for the `## Notes` section |
| `shared/services/SourceCache.ts` | `DeviceSourceCache<D, F>`, `SourceCacheSpec<D, F>`, `ExpiringField<D>` |
| `shared/services/changeListeners.ts` | `ChangeListeners`: `add`, `remove`, `emit` in order of registration |
| `shared/domain/read.ts` | tolerant readers for unknown data: `readString`, `readOptionalNumber`, `readList`, `readStringList`, `readRecord`, `at` |
| `shared/util/patchList.ts` | `patchList` + `ListCodec<T>`: patch a list of objects in a note field by field |
| `shared/util/serialQueue.ts` | `SerialQueue.run(task, failure)`: tasks one after another, a failure is logged and the queue goes on |

An entry's `id` is its note path below the root without `.md` (e.g. `Series/Dark`); `VaultLayout` (`shared/storage/VaultLayout.ts`) converts with `pathOf`, `idFromPath`, `idOf` and `classify(path, folders)`, which accepts only notes directly inside one of the given type folders.

## EntryReader

- `start()` scans `vault.getMarkdownFiles()` and subscribes to `metadataCache` `changed` and vault `delete` / `rename`. `rescan()` reads everything again and notifies once (root moved to a synced base). `stop()` unsubscribes and drops a pending notification.
- A note becomes an entry when `classify` places it in one of the owner's folders **and** its cached frontmatter has at least one key; then `fromProps(id, type, frontmatter)` builds it. The reader reads only Obsidian's metadata cache, never the file.
- `put(id, entry)` compares by `JSON.stringify` and does nothing when equal; otherwise it updates the map and queues a notification. Notifications are batched: one `emit` 150 ms (`CHANGE_BATCH_MS`) after the last change.
- A rename out of the folders acts as a delete, one into them as a create.
- `noteOwnWrite(id, props)` is the writer's echo hook: it updates the entry from the properties as written (empty props remove it), so the vault's later `changed` event for the same write finds no difference.
- It never writes and never shows UI.

## EntryWriter

Constructor: `(vault, fileManager, layout, entries: WriterEntries<E>, spec, yaml, notify, ensureBase, now?)`. `entries` is the owner's reader (`list`, `get`, `noteOwnWrite`).

| Method | Behaviour |
| --- | --- |
| `create(entry)` | free path via `freeNotePath` (` 2`, ` 3` …) from `folderOf(entry)` + `safeName(name)`; tells the reader first, then `vault.create` with the YAML of `toProps` and an empty `## Notes` section. Failure: reader entry withdrawn, notice `create-failed`, returns `null` |
| `save(before, after, opts?)` | writes the properties that differ, with the stamps; moves the note when name or folder changed |
| `saveQuiet(before, after)` | the same without `spec.stamp` (source writes, favourite toggle) |
| `queueSave(before, after)` | holds the edit per id and writes after 500 ms without a further click (`QUEUED_SAVE_DELAY_MS`); a click made while the entry's queued write runs builds on that write, including the history lines it stamps |
| `flush()` | writes everything queued now and waits for running writes |
| `setNotes(id, text)` / `readNotes(id)` | replace / read the `## Notes` body; `setNotes` does nothing when the text is unchanged, else stamps `spec.dateModifiedProp` |
| `remove(id)` | drops a queued edit, `fileManager.trashFile`, removes the entry from the reader |
| `nameTaken(name, exceptId?)` | case-insensitive name check against the reader's list |

Common rules: all writes run on one promise chain, each after the one before; properties are changed only through `fileManager.processFrontMatter` (`updateFrontMatter`); problems go out as `StorageNotice` codes through `notify` (silent for `save(..., { bulk: true })`, which only returns `ok: false`); after each successful write `ensureBase()` runs and its failure is only logged. `start()` follows renames of notes that have a queued edit; `stop()` unsubscribes and clears the timer.

## How an owner parametrises them

```mermaid
flowchart TD
  wireOwner["wireOwner (app/wiring/owners.ts)"] --> R["WatchlistReader / ComicsReader / BooksReader"]
  wireOwner --> W["WatchlistWriter / ComicsWriter / BooksWriter"]
  R -- "extends, passes folders + fromProps" --> ER[EntryReader]
  W -- "extends, passes EntryWriterSpec" --> EW[EntryWriter]
  EW -- "noteOwnWrite / list / get" --> ER
```

**Reader**: a subclass passes its folders and `fromProps`. `WatchlistReader` → `WATCH_TYPES` + `entryFromProps`; `ComicsReader` → `[COMIC_FOLDER]` + `comicFromProps`; `BooksReader` → `[BOOK_FOLDER]` + `bookFromProps`.

**Writer**: a subclass passes an `EntryWriterSpec<E>`:

| Spec member | Meaning | Watchlist | Comics | Books |
| --- | --- | --- | --- | --- |
| `folders` | the owner's type folders | `WATCH_TYPES` | `[COMIC_FOLDER]` | `[BOOK_FOLDER]` |
| `folderOf(entry)` | folder of an entry's note | `entry.type` | `COMIC_FOLDER` | `BOOK_FOLDER` |
| `toProps(entry)` | note properties in the order of a new note | `entryToProps` | `comicToProps` | `bookToProps` |
| `dateModifiedProp` | property `setNotes` stamps | `Date Modified` | `Date Modified` | `Date Modified` |
| `stamp(before, after, now)` | applied before a stamped save | sets `dateModified`; `history` via `applyHistory(…, watchHistoryOf)` | `stampRead` (sets `lastRead` on progress) + `dateModified`; `history` via `applyHistory(…, comicHistoryOf)` | `stampProgress` (pages) + `dateModified`; `history` via `applyHistory(…, bookHistoryOf)` |
| `patchProp?` | value a changed property gets (`next` undefined for a removed key; undefined result deletes it) | `Seasons` → `patchSeasons`; `History` → `rebaseHistory` | `Volumes` → `patchVolumes`; `History` → `rebaseHistory` | `History` → `rebaseHistory` |
| `keptProps?(after)` | properties a save never touches | `Seasons` when `after.type === "Movie"` | – | – |

`patchSeasons` / `patchVolumes` call `patchList(raw, before, after, codec)`: only the fields this edit changed are written onto the note's own objects, so unknown fields and elements the reader skipped stay; removed items drop their element from the end, added ones are appended. When the note's list does not line up with `before` (not a list, or a different number of readable elements) the whole list of `after` is written.

**Wiring**: `wireOwner(plugin, settings, notify, { Reader, Writer })` builds both on `settings.layout`, passes the reader as the writer's `entries`, `stringifyYaml`, and `() => settings.store.ensureBase()`; registers `reader.rescan()` on `onRootChanged` and both `stop()`s as plugin cleanups; calls `writer.start()`. The caller starts the reader later ([../flows/startup.md](../flows/startup.md)). `wireWatchlist`, `wireComics` and `wireBooks` are one-line calls of it.

## DeviceSourceCache

Device-local cache of source answers, keyed by source id, stored under `spec.storeKey` in the `LocalStore` ([../architecture/storage.md](../architecture/storage.md)). Per key it holds `data: D` and a check (`at`, `result`) per field `F`.

- `get(key)` returns a clone; `patch(key, part)` merges data; `recordCheck(key, field, result)` stores the outcome of a lookup (`ok`, `notfound`, `transient`, `nokey`).
- `due(key, field)`: unknown key → due. A field whose `spec.has[field]` says the data holds it is final. Otherwise the last check decides: `transient` is due after 1 hour, `notfound` after 7 days, `ok` and `nokey` never by time. A field in `spec.expiring` is due again `maxAge` after `fetchedAt(data)`.
- `resetNoKey()` deletes every `nokey` check (called when the keys changed, see [settings.md](settings.md)); `prune(keep)` drops keys not in `keep`.
- `batch(run)` suspends saving and saves once at the end. `onChange(cb)` is called per changed key after a save.
- Stored data is read tolerantly through `spec.read`; a broken check is dropped.

The watchlist's `SourceCache` (`modules/watchlist/services/SourceCache.ts`) uses `storeKey: "sources"`, fields `poster`, `seasons`, `credits`, `studio`, `trailer`, `rating`; `credits`, `studio` and `trailer` are final once found, `rating` expires after 30 days, `poster` and `seasons` count their check only because their values live in the note. The comics' `ComicSourceCache` (`comicSources`) and the books' `BookSourceCache` (`bookSources`, keyed `openlibrary:<work id>`, fields `details` and `cover`) are built the same way. Use in a refresh: [../flows/source-refresh.md](../flows/source-refresh.md); comics and books share the common part of it, `EntrySourceRefresh` (`src/shared/services/EntrySourceRefresh.ts`), in which an owner supplies its key, its question, and what an answer changes.

## Where to change what

- A new note property of an owner: its `domain/entryProps.ts` (`PROPS`, `…FromProps`, `…ToProps`); the generic classes need no change.
- A property that must survive edits untouched or be patched in place: `keptProps` / `patchProp` of the owner's spec.
- A new stamp written "by use": the owner's `stamp`, or the domain function the UI applies before saving (the watchlist stamps `Last Watched` through `stampWatched` in its progress section and `changeStatus`).
- Retry periods: `RETRY_AFTER` in `shared/services/SourceCache.ts`.
