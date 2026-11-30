---
type: Decision
title: Note format
description: How an entry is stored as a note (folders, properties, body) and the principles for reading and writing it.
source:
  - src/modules/watchlist/domain/entryProps.ts
  - src/modules/comics/domain/entryProps.ts
  - src/modules/settings/domain/platforms.ts
  - src/shared/storage/VaultLayout.ts
  - src/shared/domain/entry.ts
  - src/shared/storage/EntryWriter.ts
  - src/shared/storage/noteBody.ts
  - src/modules/watchlist/domain/progress.ts
  - src/modules/comics/domain/progress.ts
  - src/modules/comics/domain/sourceMerge.ts
  - src/modules/books/domain/entryProps.ts
  - src/modules/books/domain/history.ts
  - src/modules/books/domain/progress.ts
  - src/shared/domain/history.ts
source_commit: 1baa9b72a345569ddf7ca70d277741dd3b924ce2
---

# Note format

One entry is one note. Notes lie in one folder per Type directly under the root folder (chosen by the user, default `Hoard/`): `Movie/`, `Series/`, `Anime/`, `Comics/` and `Books/`; a note deeper down or elsewhere is no entry. The Type of an entry is its folder, never a property it is read from. The entry id is the path below the root without `.md` (`Series/Dark`). A note also needs at least one property to count as an entry.

The file name is the entry's name with characters no OS accepts replaced by `-`; a taken name gets ` 2`, ` 3` …. The body of a new note is an empty `## Notes` section; the plugin reads and replaces only that section and leaves the rest of the body alone.

How the generic reader and writer work: [modules/shared-entries.md](modules/shared-entries.md). One write step by step: [flows/edit-and-write.md](flows/edit-and-write.md).

## Watchlist notes (`Movie/`, `Series/`, `Anime/`)

Defined in `src/modules/watchlist/domain/entryProps.ts` (`PROPS`, `entryFromProps`, `entryToProps`).

- **Always written:** `Name`, `Type`, `Status`, `Rating`, `Runtime`, `Date Started`, `Date Finished` (empty as null), `Date Added`, `Date Modified`. `Type` is written but never read back: the folder decides.
- **Only with a value:** `Priority`, `Favorite` + `Date Favorited`, `Last Watched`, `Release Date`, `Cover`, `URL`, `Category`, `Platform`, the source ids `IMDb ID`, `TMDB ID`, `MAL ID`, the overrides `Director`, `Cast`, `Studio`, `Trailer`, `Community Rating`, the hand-added names `Added Director`, `Added Cast`, `Seasons`, `Seasons Locked`, and `History` (written last).
- **`Seasons`** (series and anime only): a list of objects `{Name, Episodes, Watched, Skipped, Release Date, MAL ID}`; `Watched` and `Skipped` are episode ranges as text, written only when non-empty. `MAL ID` (anime only, whole number > 0) is written only with a value and read tolerantly; it joins a season to its MyAnimeList entry in the merge. A film's `Seasons` are neither read nor touched.
- **`Seasons Locked`** (series and anime only): `true` or absent; only boolean `true` counts. The user keeps the seasons as they are: no source refresh changes their list or episode counts ([watchlist.md](watchlist.md)).
- `Category` is a list and has no effect on the path.
- `Platform` is a list of platform names (where the entry is watched), only written when non-empty. See "Platform" below.

`Seasons` and `Volumes` are lists of nested objects, each with its own progress and release date. Seasons of one series are often released years apart, and one release state per entry cannot express that. The cost: Obsidian's property editor shows nested objects read-only.

## Comic notes (`Comics/`)

Defined in `src/modules/comics/domain/entryProps.ts` (`COMIC_PROPS`, `comicFromProps`, `comicToProps`). A comic note is in `Comics/`, whatever its origin.

- **Always written:** `Name`, `Status`, `Rating`, `Date Started`, `Date Finished`, `Date Added`, `Date Modified`; in chapters mode also `Chapters Read` and `Total Chapters`.
- **Only with a value:** `Favorite` + `Date Favorited`, `Last Read`, `Release Date`, `Cover`, `URL`, `Category`, `Platform`, `Author`, the source ids `MAL ID`, `Comic Vine ID`, `Wikidata ID`, `Volumes`, `Totals Locked`, and `History` (written last).
- `Author`: a list, only what the user wrote. A source refresh writes ids, a missing cover, a higher chapter total and added volumes to the note; the source's author stays in the device cache.
- `Total Chapters`: 0 or none means unknown.
- `Volumes`: a list of `{Name, Read, Release Date}`; only boolean `true` counts as read.
- `Totals Locked`: `true` or absent; only boolean `true` counts. No source refresh changes the volumes or `Total Chapters` ([comics.md](comics.md)).
- No `Type`, no `Runtime`, no `Priority`. A `Priority` already in the note stays as a foreign property.

**Chapters or volumes.** The mode is whether the note has `Volumes`; there is no property for it. When a note has `Volumes` and a chapter counter, the volumes win and the counter stays in the note as it is.

## Book notes (`Books/`)

Defined in `src/modules/books/domain/entryProps.ts` (`BOOK_PROPS`, `bookFromProps`, `bookToProps`). A book note is in `Books/`.

- **Always written:** `Name`, `Status`, `Rating`, `Pages Read`, `Total Pages`, `Date Started`, `Date Finished` (empty as null), `Date Added`, `Date Modified`.
- **Only with a value:** `Favorite` + `Date Favorited`, `Last Read`, `Release Date`, `Cover`, `URL`, `Category`, `Platform`, `Author`, `ISBN`, `Open Library ID`, `Totals Locked`, and `History` (written last).
- `Author`: a list, only what the user wrote. A source refresh writes the work id and link, a missing cover and a page total that was 0 (not with `Totals Locked`); the source's author stays in the device cache.
- `Total Pages`: 0 means unknown (no percent, no bar, never auto-completes). `Pages Read` and `Total Pages` are whole numbers from 0.
- `ISBN`: digits only (ISBN-10 may end in `X`), hyphens and spaces are dropped on read; a number written without quotes reads as its digits (a number with fewer than 10 digits gets its leading zeros back, YAML drops them). `Open Library ID`: a work id (`OL…W`); a work link in `URL` gives the same id.
- `Totals Locked`: `true` or absent; only boolean `true` counts. No source refresh changes `Total Pages`, also while it is 0 ([books.md](books.md)).
- The format of a book (paperback, ebook, audiobook, …) is `Platform`; there is no property for it. No `Type`, no `Runtime`, no `Priority`.

## Platform

`Platform` (watchlist, comics and books) is a list of names, one entry can sit on several platforms. It is stored as plain text, like `Category`, and read tolerantly (a single value reads as a one-element list).

- **The names in a note are the user's truth, not the settings'.** The settings hold the platforms the user can pick from ([settings.md](settings.md)); a value in a note that is not in them is kept and shown, in the neutral colour. Removing a platform from the settings changes no note.
- **Catalog names are stored in English** (`Netflix`, `Prime Video`, `Print`), whatever the UI language; the display goes through `labelFor("platform", name)`. A name the user added is shown as written.
- **Catalog renames are not migrated.** A note keeps the name it was written with; renaming a catalog entry in code later leaves old notes showing the old name as an own value.
- No logos: they are trademarks, and fetching them would break the plugin's offline and privacy stance. A platform is a name with a colour.

## Note and cache

The note holds what the user decides and what makes the entry: progress, status, dates, ids, cover, seasons or volumes. Source data that is only shown (credits, studio, trailer, community ratings; for comics the details such as author and publisher) stays in the device cache. `Director`, `Cast`, `Studio`, `Trailer` and `Community Rating` in a note are the user's overrides, shown instead of the cached value; a refresh never touches them. What a refresh writes where: [flows/source-refresh.md](flows/source-refresh.md), [architecture/storage.md](architecture/storage.md).

## Properties written by use

- `Favorite` (`true`, absent otherwise) and `Date Favorited` (ISO timestamp) are written when the favourite is set and removed when it is taken off. Only boolean `true` reads as a favourite. Toggling does not stamp `Date Modified`.
- `Date Modified` (ISO timestamp) is stamped on every user edit that changes a property, and when the `## Notes` text changes. Writes made by a source refresh do not stamp it. An edit that changes nothing writes nothing.
- `Last Watched` (ISO timestamp) is set when the number of watched episodes rises or the entry newly becomes Completed, which includes marking a film watched. Taking a tick back does not touch it.
- `Last Read` (ISO timestamp) is set when chapters read rise, a volume is newly ticked or the comic newly becomes Completed; for a book when the pages read rise or it newly becomes Completed. Taking back does not touch it.
- `History` (list of text lines, oldest first) gets one line per local day and action, written together with the edit in the same `processFrontMatter` write; only when non-empty. Line: `YYYY-MM-DD HH:mm · action · detail`, local wall-clock time without zone. Actions: `watched` (`S1: 3-5; S2: 1`, season = 1-based position in `Seasons`), `read` (`Ch: 12-15` in chapter mode, `Vol. 3; Vol. 4` in volume mode, `p: 121-180` for the pages of a book), `status` (`from → to`, as stored, untranslated), `rating` (the new number, `0` = removed).
  - Merge: today's line of an action is updated (progress unioned, take-backs removed, an empty line dropped; `status` keeps the first from and the last to, a round trip drops the line; `rating` last value wins; several lines of one day merge in time order, not note order). Earlier days are never changed; lines Hoard does not understand stay in place. A write rebases onto the note's current `History`, so a line synced in meanwhile is kept.
  - Only the user's own saves are logged: source refresh and favourite write none, and hand edits in Obsidian are not logged, so a change that arrives by sync is not logged twice.
  - Limit: a user-owned property named `History` is shared with Hoard; its unknown lines are kept, and a single value that is no list stays as the first element.

## Principles

- **Notes hold plain, stable values.** Date-only fields (`Date Started`, `Date Finished`) are `YYYY-MM-DD`; the stamps are ISO timestamps. Status and priority are stored as written, never translated, and a status outside the known ones is read and kept. Display settings and the UI language change only what is shown.
- **Hoard stores no calculated values.** Progress and totals follow from the seasons, or from the chapters or volumes of a comic or the pages of a book, and are computed when a title is shown. A stored copy goes stale (hand edits, a release date that passes), and a stale value is worse than none.
- **Reading is tolerant and never writes.** A missing or unreadable value costs only its own field, which takes its default: no `Name` → the file name, no `Status` → `Plan to watch` / `Plan to read`, a text written as a number reads as text, a single value reads as a one-element list. A season without name or episode count, or a volume without name, is skipped. Nothing is re-evaluated or repaired on read.
- **A write changes only what the edit changed.** Properties are compared between the state the edit started from and its result; only differing keys are set or removed. The same holds inside `Seasons` and `Volumes`, field by field.
- **What the plugin does not understand stays in the note:** unknown properties, unknown fields in a season or volume object, list elements it could not read, and everything in the body outside `## Notes`.
