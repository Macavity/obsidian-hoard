---
type: Module
title: Comics module
description: How the comics module is built (entry model, progress rules, sources, UI) and where to change what.
source:
  - src/modules/comics/domain/model.ts
  - src/modules/comics/domain/entryProps.ts
  - src/modules/comics/ui/ComicForm.ts
  - src/modules/comics/domain/progress.ts
  - src/modules/comics/domain/comicEdit.ts
  - src/modules/comics/domain/sourceKey.ts
  - src/modules/comics/services/ComicGateway.ts
  - src/modules/comics/services/ComicRefreshService.ts
  - src/modules/comics/ui/ComicDetailModal.ts
  - src/modules/comics/ui/comicsAddFinder.ts
  - src/modules/comics/ui/comicsAddCreator.ts
  - src/app/wiring/comics.ts
source_commit: f99f1aa6787879068fcb2cfd8d61796ffed30287
---

# Comics module

`src/modules/comics/` owns the type `Comic`: one note per comic in the folder `Comics/` (`COMIC_FOLDER`, `domain/model.ts`). Three layers: `domain/` (pure functions, no Obsidian), `services/` (reader, writer, sources), `ui/` (tab, dialogs). The module has no `exports.ts`; `src/app/wiring/comics.ts` and `comicSources.ts` import its files directly and are the only place it is assembled. The *why* of its rules is in [../comics.md](../comics.md); the note layout in [../note-format.md](../note-format.md).

```mermaid
flowchart LR
  subgraph wiring[app/wiring]
    W1[comics.ts] --> W2[comicSources.ts]
  end
  UI[ui: comicsTab, ComicDetailModal, ComicEditModal, comicsAddFinder, comicsAddCreator] --> R[ComicsReader]
  UI --> WR[ComicsWriter]
  UI --> RS[ComicRefreshService]
  RS --> G[ComicGateway] --> API[shared/api: Tenrai, Comic Vine, Wikidata]
  RS --> C[ComicSourceCache]
  RS --> WR
  R --> N[(notes in Comics/)]
  WR --> N
  C --> L[(device store: comicSources)]
```

## Domain (`domain/`)

| File | What it holds |
| --- | --- |
| `model.ts` | `ComicEntry` (extends `EntryBase`: `author`, `malId`, `comicVineId`, `wikidataId`, `chaptersRead`, `totalChapters`, `volumes: Volume[]`, `lastRead`), `COMIC_STATUSES` (also the sort and shelf order), `PICKABLE_COMIC_STATUSES` (without `To be released`) |
| `entryProps.ts` | `COMIC_PROPS` (property names), `comicFromProps` (tolerant read, never throws, defaults per field, status default `Plan to read`), `comicToProps` (order of a new note; optional fields only with a value), `readVolume` / `volumeToProps` |
| `progress.ts` | `trackingMode` (volumes if any, else chapters), `readCount` / `totalCount` / `comicProgress` (`Progress`; `percentOf` makes the percent), the edits that run the completion rule (`setChaptersRead`, `setTotalChapters`, `toggleVolume`, `fillVolumes`, `clearVolumes`), `stampRead` (`Last Read`), `toVolumeMode` / `toChapterMode` |
| `volumes.ts` | `addVolume`, `removeVolume`, `editVolume`: structural, no completion rule |
| `volumesPatch.ts` | `patchVolumes`: writes `Volumes` field by field through `shared/util/patchList`, so unknown fields of a volume object survive |
| `newComic.ts` | `ComicDraft` (what the form edits), `blankDraft`, `newComic` (id `Comics/<safeName>`) |
| `comicEdit.ts` | `draftOf`, `changedOnly`, `losesVolumes`, `applyEdit` |
| `release.ts` | `withReleaseDate`: a future date sets `To be released`, nothing else touches the status |
| `sourceKey.ts` | `comicIdsOf` (id property, else the id the `URL` points at), `comicSourceKeys` (`mal-manga:`, `comicvine:`, `wikidata:`), `leadSourceKey` (first key = cache key) |
| `comicLink.ts` / `sourceLinks.ts` | `parseComicLink` (MAL, AniList, Comic Vine `4050-`, Wikidata; pattern only) / `sourceLinks`, `SOURCE_NAMES` (Tenrai is shown as MyAnimeList) |
| `ranking.ts` | `composeComic`: per field the first of Tenrai, Comic Vine, Wikidata with a value |
| `sourceData.ts` / `sourceMerge.ts` | `ComicSourceData` (what the cache holds) / `adoptSource` (additive merge into the note; with `Totals Locked` volumes and chapter total stay) |
| `totalsLock.ts` | when Hoard sets `Totals Locked` by itself: `draftDeviates` (adding below the sources' totals), `editLowersTotal`, `removalLocks` (removing a volume while one stays) |
| `entryProps.ts`, `comicEdit.ts` | `Platform` is read, written and edited like `Category` (`EntryBase.platform`); `ui/ComicForm.ts` has the Platform chips from `readPlatforms`, the detail view the pills (`design-system/ReadingDetailModal.ts`), `ui/filterModel.ts` the filter section, `listSearch.ts` the `platform` field |
| `hitDraft.ts` / `sourceKind.ts` | `hitDraft` (add form from a hit and the answer), `withoutSourceAuthor` / `categoryForKind` |
| `library.ts` / `shown.ts` | `comicInLibrary` (source key, else exact normalised title) / `shownAuthor` (note's, else cache's) |
| `listConfig.ts`, `listSort.ts`, `listSearch.ts` | `COMIC_SHELVES`, `COMIC_LIST_STATE` (store key `comicsList`, default sort `dateAdded` desc), sort keys and comparators, search fields (title, author, category, year, rating, chapters); built on [shared-listing.md](shared-listing.md) |

Progress in short: volume mode counts only volumes whose `releaseDate` is not in the future; `applyCompletion` sets `Completed` (and `Date Finished` if `setFinishDateAutomatically`) when `autoCompleteOnLastEpisode` is on, the total is above 0 and read ≥ total, and reopens a `Completed` entry to `Reading` when read < total. `ComicRules` are these two settings, shared with the watchlist.

## Services (`services/`)

- **`ComicsReader`** / **`ComicsWriter`**: thin subclasses of `EntryReader` / `EntryWriter` ([shared-entries.md](shared-entries.md)). The writer's spec stamps `Date Modified` and `Last Read` (`stampRead`) and routes `Volumes` through `patchVolumes`.
- **`ComicGateway`**: the one door to the sources ([shared-api.md](shared-api.md)). `search` asks all available sources at once, returns hits in ranking order plus `skipped` (no Comic Vine key, busy Wikidata, failed), throws only when every asked source failed; `withoutTwins` drops a Wikidata hit that carries the Comic Vine id of a Comic Vine hit. `details(ids)` asks every source the ids name and composes with `composeComic`, naming `failed` sources. `resolveLink` (an AniList manga is mapped to its MAL id, `nomal` if none), `ping` (Comic Vine key test), `hasKey`. One pace per source (`comicPacing`; `COMIC_VINE_GAP_MS` 1000, `WIKIDATA_GAP_MS` 500); the Tenrai pace is shared with the watchlist.
- **`ComicSourceCache`**: `DeviceSourceCache` under the device store key `comicSources`, fields `details` and `cover` (the cover itself lives in the note; only its check is cached).
- **`ComicRefreshService`**: `adopt` (after adding: answer to the cache only), `queueCover` (card without cover in view), `refreshDue` (detail opened), `refreshCover` (card menu; the only call that replaces a set cover), `refreshEntry` (detail refresh button and bulk runs), `stop`. Every write goes `writer.flush()` → `noteAfter` → `writer.saveQuiet`. A comic without a source key is `noid` and is never requested. Sequence and note-vs-cache split: [../flows/source-refresh.md](../flows/source-refresh.md).

## UI (`ui/`)

The UI is built on the design system's reading blocks, shared with the books ([design-system.md](design-system.md#reading-owners)); the files here hold what is the comics' own.

- **`statuses.ts`**: `comicStatuses`, the `StatusVocabulary` the tab, the form and the detail view's pill draw from (picks, labels, the status change through `stampProgress`).
- **`comicsTab.ts`**: `comicsTabSpec` fills `readingTabSpec` with cards (`cardModel.ts`, `comicColorsOf`), rows (`rowModel.ts` over `ReadingRows`), filters (`filterModel.ts`: Status, Rating, Category, Platform), sort keys, shelves, texts (`tabTexts.ts`); card menu = Edit, favourite, "Refresh cover". `comicsBulk` is `statusBulk` with `comicStatuses`.
- **`ComicDetailModal.ts`**: a `ReadingDetailModal` (saves every change at once; progress clicks go through `queueChange` → `writer.queueSave`, other edits through `edit` → `flush` → `writer.save` in a `SerialQueue`). Its progress section by `trackingMode`: the design system's `Counter` (−1, +1, read field, total field; empty total = 0 = unknown; not bounded) or `VolumeGrid.ts` (tick cells, all / none / add, per-volume name, release date, remove; a future volume's cell is disabled; styles in `VolumeGrid.css`). The shared lock button of `Totals Locked` heads the progress; removing a volume locks through `queueLockingChange` (`removalLocks`). Own parts: `detailStats.ts` (progress line), `detailSources.ts` (a link per source id over `renderDetailSources`), `refreshAction.ts` (`coverRefresh`, `sourcesRefresh`: `noticedRefresh` with the comics' notices). See [../flows/edit-and-write.md](../flows/edit-and-write.md).
- **`ComicEditModal.ts`** + **`ComicForm.ts`**: the form (`mountComicForm` over `mountReadingForm`, purpose `add` or `edit`; own fields: the mode and its counters, the volume count field only when switching a chapter comic to volumes; source id fields only on edit; the shared lock row, switched on by `editLowersTotal` on edit and `draftDeviates` when adding from a hit). The modal is a `ReadingEditModal` and applies `changedOnly` → `losesVolumes` confirmation → `applyEdit`.
- **`comicsAddFinder.ts`** + **`comicsAddCreator.ts`** + **`ComicHitForm.ts`**: the comics' `AddFinder` (kind `comic`: `search`, `resolveUrl` for a pasted link; a hit's payload is `ComicPayload`: the hit and, for a resolved link, the sources' answer) and `AddCreator` (`handForm` via `blankDraft`, `hitForm` via `mountComicHitForm`, which waits for `gateway.details` unless the payload brought the answer). Saving: `readingAdd`'s `saver` (design system) runs `saveFetched` with `writer.create(newComic(draft))`, then `refresh.adopt`. Dialog flow: [../flows/add-title.md](../flows/add-title.md).

## Wiring (`src/app/wiring/`)

`comics.ts`: `wireComics` (reader + writer via `wireOwner`), `comicsAddOwner`, `comicTabSources` / `detailSources` (authors and publisher from the cache by `leadSourceKey`), `comicsOpeners` (detail, edit, add over `detailOpeners`, which hands the detail view the comics' `DetailGaps`; `openDetail` first calls `refresh.refreshDue`), `comicsViewTab` (tab id `comics`, over `listViewTab` with the tab's `ListGaps`), `comicsBulkOwner` (ids for "Refresh all titles", `gaps()` for "Fetch missing source data" and the tab's dialog, and cache `prune`; `comicGaps` / `hasTotals` in `modules/comics/domain/gaps.ts`, checks `details` and `totals` with a 30-day `okHolds`). `comicSources.ts`: `wireComicSources` (cache, gateway, refresh service on a fresh `ApiCheckQueue`), `testComicVine`. `compose.ts` calls them; when the comics cannot be wired it mounts an empty comics tab and the watchlist keeps working ([../flows/startup.md](../flows/startup.md), [../architecture/overview.md](../architecture/overview.md)).

## Where do I change X

| Change | File |
| --- | --- |
| A note property (name, default, order) | `domain/entryProps.ts` (+ `model.ts`, `newComic.ts`, `comicEdit.ts` `DRAFT_KEYS` if the form edits it) |
| Completion, reopen, counting, `Last Read` | `domain/progress.ts` |
| What a refresh may write to the note | `domain/sourceMerge.ts`, `noteAfter` in `services/ComicRefreshService.ts`; when Hoard locks the totals: `domain/totalsLock.ts` |
| Which source wins a field | `domain/ranking.ts` |
| A new source or link pattern | `domain/sourceKey.ts`, `comicLink.ts`, `sourceLinks.ts`, `services/ComicGateway.ts`, client in `shared/api` |
| Request spacing | `services/ComicGateway.ts` (`*_GAP_MS`, `comicPacing`) |
| Retry timing of the cache | `shared/services/SourceCache.ts` (`RETRY_AFTER`) |
| Form fields | `ui/ComicForm.ts`; prefill from a hit: `domain/hitDraft.ts` |
| Shelves, sort keys, search fields | `domain/listConfig.ts`, `listSort.ts`, `listSearch.ts` |
| Card / row content | `ui/cardModel.ts`, `ui/rowModel.ts` (columns and cells: `design-system/ReadingRows.ts`) |
| Texts | `src/shared/i18n/en/comics.ts`, `de/comics.ts` |

## Failure points

- `ReadingDetailModal.current()` (the comic detail view) throws when neither the reader nor the view holds an entry; `onOpen` closes at once if the id is unknown, and the view closes when the note disappears.
- `refreshEntry` / `refreshCover` return `failed` when the note cannot be saved; a failed lookup only records the retry state (`recordLookupFailure`).
- A partial answer (one source failed) records `details` as `transient`, so it is due again after an hour.
- `saver` from `readingAdd` (used in `comicsAddCreator.ts`): `writer.create` returning `null` leaves the dialog open; a failing `adopt` is only logged, the note stays.
