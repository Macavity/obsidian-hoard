---
type: Decision
title: Watchlist decisions
description: Which rules the watchlist follows for writing, status, source data and the library, and why.
source:
  - src/modules/watchlist/domain/progress.ts
  - src/modules/watchlist/domain/release.ts
  - src/modules/watchlist/domain/shown.ts
  - src/modules/watchlist/domain/seasonMerge.ts
  - src/modules/watchlist/services/SourceRefreshService.ts
  - src/shared/listing/shelves.ts
  - src/shared/listing/listState.ts
  - src/shared/services/bulkActions.ts
  - src/shared/storage/EntryWriter.ts
  - src/app/wiring/refreshAllAction.ts
source_commit: f99f1aa6787879068fcb2cfd8d61796ffed30287
---

# Watchlist

The `watchlist` module owns `Movie`, `Series` and `Anime`. This page holds the decisions the code cannot explain; how
the module is built is in [modules/watchlist.md](modules/watchlist.md). The Hoard view has two tabs, Watchlist and
Comics; the list machinery both use is shared ([module-cut.md](module-cut.md),
[modules/shared-listing.md](modules/shared-listing.md)), and the decisions below on library, bulk runs and careful
writing hold for both. Comic-specific ones are in [comics.md](comics.md).

## Careful writing

The note is the user's record (see [values.md](values.md)), so a write changes as little as possible: only the
properties the edit changed (`EntryWriter.write`), and inside `Seasons` only the changed fields of the note's own
season objects (`patchSeasons`), so fields the plugin does not know and elements it could not read survive. A view
that shows an old state must not overwrite what changed elsewhere in the meantime: the detail view and the edit form
apply a change to the reader's current entry, not to the state they opened with. A write that fails is never silent:
it reports through the notice channel, or through the result of its bulk run. Mechanics:
[flows/edit-and-write.md](flows/edit-and-write.md), [modules/shared-entries.md](modules/shared-entries.md).

## Status

- **Status is the user's.** Set by hand (`changeStatus`), it is independent of the episodes: completing an entry does
  not tick episodes and sets no finish date. It only clears the priority and stamps `Last Watched`.
- **Completion driven by episodes acts only when an episode changes.** Completing on the last counting episode is a
  setting (`autoCompleteOnLastEpisode`; the finish date with `setFinishDateAutomatically`). The way back is not a
  setting: taking a tick back on a `Completed` entry always reopens it to `Watching` and clears the finish date. A
  film's "Mark as watched" button always completes it with today as finish date.
- **"To be released" is set by a future release date, never picked.** Entering a future date (detail view, or adding
  a title, whatever status was chosen there) sets it; the pickers do not offer it. Nothing else re-evaluates it:
  clearing the date, a past date or the date passing never change the status, and the reader takes the status as
  stored. There is no release tracking beyond this.

## Source data

- **The note holds the user's values, the device cache holds API data.** Director, cast, studio, ratings and trailer
  live in the cache, keyed by the source id (`mal:<id>` for anime, else `imdb:<id>`, else `tmdb:<movie|tv>:<id>`), not
  by the note path, so renaming a note needs no bookkeeping. The cache is in the device-local store and does not sync
  ([architecture/storage.md](architecture/storage.md)).
- **Shown value:** the override from the note, else the cache; the hand-added names come after, without duplicates
  (case ignored). A community rating in the note replaces all source badges. A refresh never overwrites what the user
  wrote in the note, and never empties a cached value.
- **What a refresh writes to the note:** cover, source ids and seasons, because progress and cards hang on them. They
  are written with `saveQuiet`, without stamping `Date Modified`, as they are not the user's edit. Everything else
  stays in the cache. Adding a title is different: the add form is prefilled from the sources, so runtime, release
  date and link also land in the new note, as the user's first values.
- **Seasons are merged additively, unless the user keeps them** (`Seasons Locked`): without the lock every refresh (opening the detail view, "Refresh", "Refresh all titles") adds missing seasons at the end, also one the user deleted; counts are only raised, empty release dates
  filled; nothing is lowered, removed or renamed, and watched and skipped episodes are never touched. A season
  matches by `MAL ID` (anime), else by name, else a generically named one ("Season 2") matches the source's season
  of that number; a matching season without `MAL ID` gets it filled. When a source
  ranked at or above the one the seasons came from failed, only a note without seasons takes them, since another
  source names seasons differently.
- **A deliberate deviation is kept by `Seasons Locked`.** With the lock no source changes the season list or an
  episode count; empty release dates and `MAL ID`s of the seasons the note has are still filled (the lock protects
  what was overridden, nothing else), and an empty list stays empty. Hoard sets the lock itself where the user
  visibly deviates: the add dialog writes one combined "Season 1" because the episodes field no longer shows the
  source's total, or the edit form drops, renames or shortens a season (`seasonsLock.ts`). It shows it: the edit and
  add forms' toggle switches on live before saving and can be switched off, and the detail view has a lock button
  above the seasons that switches it. Not detected: a deviation typed into the note by hand outside Hoard; the user
  sets the lock there. Why a lock and not a question per refresh: most notes are only behind the source (a running
  series), and asking each of them would be noise.
- **Anime seasons come from the MAL sequel chain, for a root note only.** A root note (TV/ONA entry without a TV/ONA
  prequel) gets one season per TV/ONA link of the chain, so the first part's note shows the whole series; later
  parts' notes keep their one season (and get its `MAL ID`). The add dialog's "already in library" also counts the
  season `MAL ID`s of anime notes. Non-goals: grouping like TMDB, merging separate part notes, syncing progress
  between a root and a part note (it may exist twice, deliberately), parts without a known episode count (added on
  a later refresh), branches (first TV/ONA sequel wins), the order of a part added later (it goes to the end). Rules: [data-sources.md](data-sources.md).
- **Missing data is fetched on open, not at start, and shown instead of hidden.** Opening a detail view asks, for
  a series or anime, its seasons and their release dates again once the last found answer is 30 days old (new
  seasons appear without a manual refresh), together with the cached fields that are due and an empty cover. A card
  without a cover asks for it when it is shown. An entry with a source id that lacks a cover, seasons, or the release
  date of a season other than the newest shows a gap: ⚠ when asking again may help (never asked, or the last
  attempt failed), ⓘ when it needs another source (a TMDB key or id, or the user's hand). The icons with the
  number of entries sit in the tab's count line and in the detail view's title; a click lists the entries and their
  reasons. The newest season alone without a date is no gap once the sources answered: it is probably not announced.
  Many titles at once are filled by "Fetch missing source data" (settings, Maintenance, every owner) or by "Fetch
  again" in the dialog (one tab); both walk only fillable entries and report per gap how many were filled and how
  many need another source. "Refresh all titles" (settings, Sources) asks everything. Why and how:
  [flows/source-refresh.md](flows/source-refresh.md).
- **A cover is filled when empty.** The bulk runs and the background fetches never replace a set cover; only a
  poster refresh the user asks for (card menu) does.

Sequence and retry states: [flows/source-refresh.md](flows/source-refresh.md); sources and ranking:
[data-sources.md](data-sources.md).

## Platform

- **A list per entry** (`Platform`): a title is often on several services, or on one and as physical media.
- **Pick from the settings, keep what is outside.** The form offers only the watch platforms of the settings, but a value already in the note stays in the form and in the list, shown neutral. Details of storage: [note-format.md](note-format.md); the lists and the catalog: [settings.md](settings.md), [modules/settings.md](modules/settings.md).
- **Filter by Category rules:** a title is hidden only when all its platforms are excluded; "No platform" is an option. The platform is also a search field (`platform`).
- **Shown in the detail view** as coloured pills in the badge row, next to the categories.
- **No logos**, on purpose: trademarks, and fetching them would break the offline and privacy stance.

## Library

- **History is kept per entry** in its `History` property (watched episodes, status, rating; one line per day and
  action), shown newest first in the detail view; format and merge in [note-format.md](note-format.md). It lives in
  the note so one entry's event is one write to one file, with no new sync-conflict case; a deleted entry loses its
  history. A series that becomes a film logs no episodes, since its seasons stay in the note. There is no timeline
  across entries yet. "Recently watched" still comes from `Last Watched`, falling back
  to `Date Finished`; an entry with neither is not on it.
- **The "Recently …" strips take the ten newest of the whole library first**, and search and filter narrow them
  afterwards. A search therefore never pulls older titles into a strip. (Favorites is not capped.)
- **By type, By status and By Category exclude each other.** With all three off there is one flat grid of all titles.
- **UI state stays on the device:** view, filters, sorting, shelf layout, the one saved filter preset and the
  collapsed seasons. The search and the selection last for the session only.
- **A click on a credit searches that field** (director, cast or studio) with the name as a quoted phrase, after
  closing the detail view.
- **A list row opens the detail view.** There is no inline editing in the list.
- **Bulk status goes through the same rule as a single change** (`changeStatus`), including the cleared priority and
  `Last Watched` on `Completed`.
- **The selection survives search and filter.** A warning line over the view counts the selected titles they hide,
  and the delete question names their number too.
- **A bulk run reports once.** Bulk status and bulk delete show no notice per failed note; the result notice counts
  the failures and names the first five notes. The settings runs "Refresh all titles" and "Fetch missing source data"
  run over the watchlist and the comics together, one run at a time, and end with one result notice that gives counts.
