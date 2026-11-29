---
type: Domain
title: Glossary
description: What the plugin's domain terms (entry, type, owner, category, source kind, season, root, volume, shelf, favourite, progress) mean.
source:
  - src/shared/domain/entry.ts
  - src/modules/watchlist/domain/model.ts
  - src/modules/comics/domain/model.ts
  - src/modules/comics/domain/sourceKind.ts
  - src/modules/settings/domain/platforms.ts
  - src/modules/comics/domain/progress.ts
  - src/modules/watchlist/domain/progress.ts
  - src/shared/listing/shelves.ts
  - src/shared/storage/VaultLayout.ts
  - src/modules/books/domain/model.ts
  - src/modules/books/domain/progress.ts
source_commit: 1baa9b72a345569ddf7ca70d277741dd3b924ce2
---

# Context

Glossary of the plugin's domain language. No implementation details; "lives in" names where the term is defined.

## Terminology

- Use **"properties"** when referring to YAML metadata at the top of Markdown files.

### Entry

One tracked work (a series, a film, a comic run, a book), stored as exactly one note in the vault. Entry is the shared base concept: the fields every tracked work has (name, status, rating, dates, cover, category, favourite), regardless of where its data comes from.
Lives in: `src/shared/domain/entry.ts` (`EntryBase`); extended by `WatchEntry`, `ComicEntry` and `BookEntry`.

### Type

What a watchlist entry is: `Movie`, `Series` or `Anime`. Fixed vocabulary; it decides what progress means: a film is simply completed once, a series or anime is watched episode by episode. The type of a watchlist entry is decided by its folder, not by a property.
Comics are not one of these types: a comic has no `type` field. Its own folder is `Comics`, and a comic of any origin (manga, manhwa, manhua, western comic) is the same kind of entry; where its data comes from follows from its source ids (`malId`, `comicVineId`, `wikidataId`). Books are not a watchlist Type either: a book has its own folder `Books`, no `type` field, and counts pages; its data comes from Open Library by work id or ISBN (`openLibraryId`, `isbn`). The five vault folders are `Movie`, `Series`, `Anime`, `Comics`, `Books`.
Lives in: `src/modules/watchlist/domain/model.ts` (`WATCH_TYPES`), `src/shared/storage/VaultLayout.ts` (`TYPE_FOLDERS`).

### Status

Where an entry stands. Watchlist: Watching, Plan to watch, Completed, To be released, Dropped. Comics and books: Reading, Plan to read, Completed, To be released, Dropped. "To be released" is set by a future release date, never picked by hand.
Lives in: the owners' `domain/model.ts`.

### Category

The user's own classification of an entry. Freely definable and changeable; an entry can have several. A label for grouping and display with no effect on behaviour and no effect on where the entry is stored.
Lives in: `EntryBase.category`; `src/shared/listing/category.ts` (names in use).

### Platform

Where an entry is watched or read (Netflix, Kindle, Physical media, Print …); for a book also its format (paperback, ebook, audiobook …). A list per entry, stored as the note property `Platform`. The user picks from their own platform list in the settings (one for watching, one for reading), filled from a catalog in code or by hand, each with a colour. A value outside that list is kept and shown neutral.
Lives in: `EntryBase.platform`; `src/modules/settings/domain/platforms.ts` (catalog and list helpers).

### Source kind

What a comic data source calls the form of a work: Manga, Manhwa, Manhua, One-shot, Doujinshi, Comic, Graphic novel, Webcomic, Comic strip. Finer than the comic itself and not stored with the entry. Its only use is to prefill the Category when a comic is added, through a mapping of kind to category (by default the category has the kind's name; the user can change the mapping).
Lives in: `src/shared/api/comicTypes.ts` (`SOURCE_KINDS`), `src/modules/comics/domain/sourceKind.ts`.

### Season

A section of a series or anime with its own episodes, its own progress and its own release date. A season that is not released yet does not count towards the entry's total or progress.
Lives in: `src/modules/watchlist/domain/model.ts` (`Season`).

### Root

An anime note whose MyAnimeList entry is TV or ONA and has no TV/ONA prequel. Only a root note follows the sequel chain and shows every season of the series; other anime notes keep one season. See [data-sources.md](data-sources.md).

### Volume

A section of a comic that the user ticks as read, with its own release date; the counterpart of a season, but without chapters of its own. A volume that is not released yet does not count towards the entry's total or progress.
Lives in: `src/modules/comics/domain/model.ts` (`Volume`).

### History

Per-entry log of the user's own changes: one line per local day and action (watched, read, status, rating), stored in the entry's note as the `History` property. Hand edits and source refreshes are not logged. Chosen over a shared file because one entry's event is always a write to its own note: no new sync-conflict case, and it is in the metadata cache for a later dashboard. A deleted entry loses its history. "Recently watched" does not read it.
Lives in: `src/shared/domain/history.ts`; added by the owners' `spec.stamp` (`WatchlistWriter.ts`, `comicsWriter.ts`, `booksWriter.ts`) and replayed onto the note through `spec.patchProp`.

### Shelf

A row of the card view: a strip such as "Recently added", "Favorites", "Recently released" or the owner's "recently used" strip (Recently watched, Recently read), or a grouping of the library by status, Category and, for the watchlist only, Type. The user switches shelves on and off and orders them; only one grouping can be on at a time.
Lives in: `src/shared/listing/shelves.ts`, the owners' `domain/shelves.ts` and `domain/listConfig.ts`.

### Favourite

An entry the user marked with the heart. It has its own shelf and filter.
Lives in: `EntryBase.favorite`.

### Progress

How far the user has got through an entry. What it consists of follows from the kind of entry: for a film, completed or not (100 or 0); for a series or anime, watched episodes of the released seasons, skipped episodes not counted. A comic counts chapters or volumes, one of the two per entry: volumes as soon as the note has any, chapters otherwise (the default). A book counts pages read over total pages; a total of 0 is unknown and gives no percentage and no auto-completion.
Lives in: `src/modules/watchlist/domain/progress.ts`, `src/modules/comics/domain/progress.ts`, `src/modules/books/domain/progress.ts`.
