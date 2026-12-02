---
type: Module
title: Watchlist module
description: How the watchlist module (Movie, Series, Anime) is built, and where to change what.
source:
  - src/modules/watchlist/domain/model.ts
  - src/modules/watchlist/domain/entryProps.ts
  - src/modules/watchlist/ui/entryFormFields.ts
  - src/modules/watchlist/domain/progress.ts
  - src/modules/watchlist/domain/shown.ts
  - src/modules/watchlist/services/SourceRefreshService.ts
  - src/modules/watchlist/services/SourceGateway.ts
  - src/modules/watchlist/services/WatchlistWriter.ts
  - src/modules/watchlist/ui/WatchlistTab.ts
  - src/modules/watchlist/ui/DetailModal.ts
  - src/app/wiring/watchlist.ts
source_commit: f99f1aa6787879068fcb2cfd8d61796ffed30287
---

# Watchlist module

`src/modules/watchlist/` owns the types `Movie`, `Series` and `Anime`: one note per entry, in the type folder of the
same name. It has three layers: `domain/` (pure functions, no Obsidian), `services/` (reader, writer, sources) and
`ui/` (tab spec, dialogs). Nothing in the module instantiates itself: `src/app/wiring/watchlist.ts` and
`src/app/wiring/sources.ts` build and connect everything (see [architecture/overview.md](../architecture/overview.md)).
The decisions behind the behaviour are in [watchlist.md](../watchlist.md).

```mermaid
flowchart LR
  wiring[app/wiring/watchlist.ts + sources.ts] --> ui
  wiring --> services
  ui[ui: WatchlistTab spec, DetailModal, EditModal, add provider] --> domain
  ui --> services
  services[services: Reader, Writer, SourceGateway, SourceRefreshService, SourceCache] --> domain
  services --> shared[shared: EntryReader, EntryWriter, DeviceSourceCache, api clients]
  ui --> ds[design-system: ListTab, DetailFields, forms]
```

## Domain (`domain/`)

- **Model** – `model.ts`: `WatchEntry` (extends the shared `EntryBase`), `Season` (`name`, `episodes`, `watched[]`,
  `skipped[]`, `releaseDate`), `WATCH_TYPES`, `WATCH_STATUSES` (also the order of status sorting and of the By status
  shelf) and `PICKABLE_STATUSES` (all but `To be released`). A film always has `seasons: []`.
- **Note mapping** – `entryProps.ts`: `PROPS` (property names), `entryFromProps(id, type, props)` (never throws; an
  unreadable value costs only its own field; the type comes from the folder, not from `Type`) and `entryToProps`
  (property order of a new note; optional properties only with a value). `readSeason`/`seasonToProps` map one season;
  watched and skipped episodes are range texts (`shared/domain/episodeRange.ts`: `parseRange`, `formatRange`, `MAX_EPISODE`).
  A season count above the limit or a skip beyond its season makes the whole `Seasons` list read as empty.
  `seasonsPatch.ts` writes `Seasons` field by field onto the note's own objects. Format: [note-format.md](../note-format.md).
- **Progress and status** – `progress.ts`. Counts (`totalEpisodes`, `countingEpisodes`, `watchedEpisodes`,
  `watchProgress` (for `percentOf`), `watchedMinutes`, `remainingMinutes`) use only seasons whose release date is not in the future
  (`isReleased`); skipped episodes do not count. Edits: `toggleEpisode`, `fillSeason`, `clearSeason` (all through
  `applyCompletion`: auto-complete on the last counting episode when the setting is on, reopen to `Watching` when a
  tick is taken back), `toggleMovieWatched`, `changeStatus` (= `withStatus` + `stampWatched`). `Completed` always
  clears the priority. `stampWatched` sets `Last Watched` when watched episodes rise or the entry newly completes (`stampProgress("lastWatched", …)` from `shared/domain/progress.ts`, the stamp comics and books use for `Last Read`).
- **Release** – `release.ts`: `withReleaseDate`, the only place that sets `To be released`.
- **New and edited entries** – `newEntry.ts` (`newEntry(draft, rules, now)`: defaults, id `<Type>/<safe name>`,
  added-as-Completed ticks released seasons), `entryEdit.ts` (`applyEdit`: only changed fields onto the current
  entry; a film drops seasons), `seasonText.ts` (the edit form's seasons text: `Name: N (skips) [date]`).
- **Sources** – `sourceKey.ts` (`idsOf`: id properties, else ids parsed from `URL`; `sourceKeyOf`: `mal:<id>` for
  anime, else `imdb:<tt…>`, else `tmdb:<movie|tv>:<id>`, null without an id), `sourceData.ts` (`SourceData`, the cache
  record; `SourceField`), `ranking.ts` (`SEARCH_ORDER`, `compose`, `couldDeliver`, `mergeRatings`), `seasonMerge.ts`
  (`mergeSourceSeasons`), `titleLink.ts` (pasted IMDb/TMDB/MAL/AniList links), `hitId.ts`, `library.ts`
  (`isInLibrary`), `collectionMatch.ts` (TMDB collection parts against the library).
- **Shown values** – `shown.ts`: `shownCredits`, `shownTrailer`, `shownRatings` combine note override, cache and
  hand-added names. `creditPool.ts` feeds the "add credit" dialog.
- **Platform** – `Platform` is read and written in `entryProps.ts` and `entryEdit.ts` (`EntryBase.platform`); `listSearch.ts` has a `platform` search field; the add and edit forms use the design system's `platformField` (restricted, coloured chips from `watchPlatforms`); `ui/detailHeader.ts` turns the names into badge-tail pills with its `platformPills`; `ui/filterModel.ts` adds the Platform filter section. Decisions: [watchlist.md](../watchlist.md#platform).
- **List** – `listSort.ts` (`SORT_KEYS`, `entryComparator`), `listSearch.ts` (`searchFields`, `creditQuery`),
  `shelves.ts` (`SHELF_REGISTRY`, `WATCH_SHELVES`), `listState.ts` (`WATCH_LIST_STATE`, store key `list`). The generic
  machinery is in [modules/shared-listing.md](shared-listing.md).

## Services (`services/`)

- `WatchlistReader` – `EntryReader` over the three type folders with `entryFromProps`; type `WatchlistRead`.
- `WatchlistWriter` – `EntryWriter` with `WATCH_WRITER_SPEC`: stamps `Date Modified`, patches `Seasons` via
  `patchSeasons`, never touches `Seasons` of a film. Type `WatchlistWrite`. Internals of both:
  [modules/shared-entries.md](shared-entries.md), [flows/edit-and-write.md](../flows/edit-and-write.md).
- `SourceGateway` – the one door to TMDB, Cinemeta, OMDb and Tenrai: `search(kind, query)` (first source in the ranking
  that answers; failed ones in `skipped`), `details(kind, ids)` (all available sources, composed; failed ones in
  `failed`; OMDb asked for seasons only when TMDB and Cinemeta have none), `resolveLink(link)`, `collection(ids)`
  (TMDB collection with at least two parts), `hasKey`. Clients: [modules/shared-api.md](shared-api.md).
- `SourceCache` – `DeviceSourceCache` under store key `sources`: credits, studio and trailer are final once found,
  the rating is due again after 30 days, a found collection 30 days after its check (collections gain parts); poster
  and seasons only have check states (their values live in the note).
- `SourceRefreshService` – `adopt(id, details)` (after adding; records the season checks when the details have seasons), `refreshDue(id)` (detail view opened),
  `queueCover(id)` (card without cover shown), `refresh(id, what)` (user asked: `poster | rating | credits |
  trailer`), `refreshEntry(id)` (bulk runs), `collection(entry)` (collection button: the cached collection while
  its check holds, else one `gateway.collection` request; a miss or failure keeps a held collection). Writes ids,
  cover and seasons through `writer.saveQuiet` after `writer.flush()`, everything else to the cache. An anime never
  asks for credits. Sequence and retry states: [flows/source-refresh.md](../flows/source-refresh.md).
- `bulkActions.ts` – `setStatusMany`: `changeStatus` per id through the shared `changeMany`.

## UI (`ui/`)

- **Tab** – `WatchlistTab.ts`: `watchlistTabSpec(...)` returns a `ListTabSpec` for the design system's `ListTab`
  (cards, rows, filters, sort keys, bulk, openers, texts); see [modules/design-system.md](design-system.md). Helpers:
  `cardModel.ts`, `rowModel.ts` + `rowCells.ts`, `filterModel.ts`, `tabSearch.ts`, `tabTypes.ts`
  (`WatchlistOpeners`, `CardSources`, `TabBulk`), `refreshAction.ts` (refresh with one notice and busy state).
- **Detail view** – `DetailModal.ts` implements `DetailEditor` (`current()`, `settings()`, `edit(change)`): every
  change saves at once through a `SerialQueue`, after `writer.flush()`, applied to the reader's current entry. Parts:
  `detailHeader.ts` (cover, inline title, badges), `detailPills.ts` (status, priority), `detailStats.ts` +
  `detailStatsView.ts`, `detailSources.ts` (rating badges, trailer button), `detailCredits.ts` (studio, director,
  cast, refresh), `collectionButton.ts`. Contracts in `detailContext.ts` (`DetailSources`, `DetailCollections`).
  On open it subscribes to reader and cache changes and calls `sources.refreshDue(id)`. Own saves and changes
  elsewhere (the note edited by hand, sync) take one path, `repaint()`, so every part follows the note; a reader batch
  that left the entry object as it was only recounts the collection, an open title input keeps its draft, and the
  cover is redrawn only when address or name changed.
- **Progress** – `progressSection.ts` (`progressMount` → `EpisodeProgress`): episode and season clicks go through
  `writer.queueSave`, the section shows the queued state until the reader catches up; a film gets
  `MarkWatchedButton.ts` and saves through the detail view. `EpisodeGrid.ts` draws one season. Collapsed seasons come
  from `SeasonFolds` (device store, `src/app/wiring/seasonFolds.ts`).
- **Edit** – `EditModal.ts` (on the design system's `EntryEditModal`) + `EditForm.ts`: title, type, categories,
  runtime, link, cover, trailer, seasons text; hands on an `EntryEdit` with changed fields only.
- **Add** – `watchlistAddProvider.ts` (`createWatchlistAddProvider`: the `AddProvider` of the add module with
  `search`, `renderForm`, `resolveUrl`), `AddHitForm.ts` (fetches the hit's details, falls back to the hit),
  `AddForm.ts` (`mountAddForm`, `defaultPriority`). Flow: [flows/add-title.md](../flows/add-title.md).
- **Credits by hand** – `addCreditAction.ts` (`openAddCredit`) + `AddCreditModal.ts`: stages names, saves them as
  `Added Director` / `Added Cast`.
- **Collections** – `CollectionModal.ts` + `collectionAdd.ts` (`createPartAdder`: one details request per missing
  part, then a new film `Plan to watch`). Films only; needs a TMDB key. The collection itself comes from the cache
  through `SourceRefreshService.collection`, so opening a detail view does not ask TMDB each time.

## Wiring (`src/app/wiring/watchlist.ts`)

`wireWatchlist` (reader + writer via `wireOwner`), `watchlistOpeners` (detail, edit, favourite, add, help, shelf
dialogs), `tabBulk` (delete and status of a selection), `listCredits` (shown names for the search), `createTabSearch`
(lets the detail view set the open tab's search), `watchlistAddProvider`, `watchlistViewTab` (the `ViewTab` mounted in
the Hoard view) and `watchlistBulkOwner` (the watchlist as "Refresh all titles" / "Fetch missing source data" see it; its `gaps()` is `watchGaps` over the entries with the cache's last checks and the TMDB key). The classifier lives in `modules/watchlist/domain/gaps.ts` (`watchGaps`, `undatedSeasons`); the cache holds the checks `seasons`, `seasonDates` (30-day `okHolds`).
Gateway, cache and refresh service are built in `src/app/wiring/sources.ts` (`wireSources`).

## Where do I change X

| Change | File |
| --- | --- |
| A new note property | `domain/model.ts`, `domain/entryProps.ts` (`PROPS`, read, write), `domain/newEntry.ts` default |
| Status vocabulary or order | `domain/model.ts` (`WATCH_STATUSES`, `PICKABLE_STATUSES`) |
| Auto-complete, reopen, `Last Watched` | `domain/progress.ts` |
| What counts as progress / time left | `domain/progress.ts`; shown in `ui/detailStats.ts`, `ui/cardModel.ts` |
| `To be released` rule | `domain/release.ts` |
| Source ranking or field composition | `domain/ranking.ts`, `services/SourceGateway.ts` |
| What a refresh writes to note vs cache | `services/SourceRefreshService.ts` (`noteAfter`, `cachePart`) |
| Season merge rules | `domain/seasonMerge.ts` |
| Cache expiry | `services/SourceCache.ts` (`WATCHLIST_SOURCES`) |
| Override/cache/hand-added order | `domain/shown.ts` |
| Sort keys, search fields, shelves | `domain/listSort.ts`, `domain/listSearch.ts`, `domain/shelves.ts` |
| Card, row, filter panel, card menu | `ui/cardModel.ts`, `ui/rowModel.ts`, `ui/filterModel.ts`, `ui/WatchlistTab.ts` |
| Detail view layout | `ui/DetailModal.ts` (`build`, `paint`) and the `detail*.ts` part |
| Add or edit form fields | `ui/AddForm.ts`, `ui/EditForm.ts` + `domain/entryEdit.ts` |

## Failure points

- An entry without a source id (`sourceKeyOf` → null) gets no request; `refresh` answers `noid`.
- `SourceRefreshService.writeNote` flushes queued episode clicks first; skipping that would drop a queued edit.
- When the reader has no entry (note gone, invalid YAML), `DetailModal.save` and `EpisodeProgress.change` still hand
  the change to the writer, which reports the reason; the view keeps its last state.
- A details answer whose failed sources rank at or above `seasonsSource` merges seasons only into a note that has none
  (`takesSeasons`, `seasonsInDoubt`). With `seasonsLocked` only empty dates and MAL IDs are filled (`fillSeasonDates`), and the seasons are not asked while the note has none.
