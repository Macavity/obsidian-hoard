---
type: Flow
title: Source refresh
description: What triggers a fetch of source data, how the answer is composed and retried, and what lands in the note versus the device cache.
source:
  - src/modules/watchlist/services/SourceGateway.ts
  - src/modules/watchlist/services/SourceRefreshService.ts
  - src/modules/watchlist/ui/collectionButton.ts
  - src/modules/watchlist/domain/ranking.ts
  - src/modules/comics/services/ComicGateway.ts
  - src/modules/comics/services/ComicRefreshService.ts
  - src/shared/services/SourceCache.ts
  - src/shared/services/backgroundRuns.ts
  - src/shared/services/refreshAll.ts
  - src/app/wiring/sources.ts
  - src/app/wiring/refreshAllAction.ts
  - src/modules/books/services/BookGateway.ts
  - src/modules/books/services/BookRefreshService.ts
  - src/shared/services/EntrySourceRefresh.ts
  - src/app/wiring/bookSources.ts
  - src/app/wiring/books.ts
  - src/app/wiring/gapsSpec.ts
  - src/shared/domain/gaps.ts
  - src/shared/services/gapsDiff.ts
source_commit: 1baa9b72a345569ddf7ca70d277741dd3b924ce2
---

# Source refresh

Every owner has the same three parts: a **gateway** (asks the clients of [shared-api](../modules/shared-api.md),
composes by ranking), a **refresh service** (decides what to fetch and where it goes) and a **device cache** with a
retry state per field. Watchlist: `SourceGateway`, `SourceRefreshService`, `SourceCache`
(`src/modules/watchlist/services/`). Comics: `ComicGateway`, `ComicRefreshService`, `ComicSourceCache`
(`src/modules/comics/services/`). Books: `BookGateway`, `BookRefreshService`, `BookSourceCache` (`src/modules/books/services/`). All caches are `DeviceSourceCache` (`src/shared/services/SourceCache.ts`).
Comics and books share the refresh service's common part, `EntrySourceRefresh` (`src/shared/services/EntrySourceRefresh.ts`): `adopt`, `queueCover`, `refreshDue`, `refreshEntry`, `stop`, the lookup with its retry bookkeeping and the cache keeping; the owner supplies `keyOf`, `adoptKey`, `ask` and `settle` and its own `refreshCover`. Fields beyond `details` and `cover` (the comics' `totals`) are passed as extra fields: `refreshEntry` asks for those `extrasOf(entry)` names (all by default; a comic or book with `Totals Locked` none), `refreshDue` for those `missingExtras(entry)` names, and `keepAnswer` records their check. Opening and an explicit refresh write the same way.
Built in `src/app/wiring/sources.ts` (`wireSources`), `comicSources.ts` (`wireComicSources`) and `bookSources.ts` (`wireBookSources`). The why of the
ranking and the retry times: [data-sources.md](../data-sources.md).

An entry without a source id (property, or derivable from its `url`: `sourceKeyOf` / `leadSourceKey`) is never
asked about; every entry point returns early or answers `noid`.

```mermaid
flowchart TD
    A["Card visible, no cover<br/>queueCover(id)"] --> Q
    B["Detail view opens<br/>refreshDue(id)"] --> Q
    Q["cache.due(key, field)?<br/>BackgroundRuns + ApiCheckQueue"] --> F
    C["Card menu / detail button<br/>refresh, refreshCover, refreshEntry"] --> F
    D["Settings: Refresh all titles /<br/>Fetch missing source data;<br/>tab: Fetch again"] --> R["refreshAllTitles<br/>one entry after the other"] --> F
    F["fetch: gateway.details(ids)"] --> G{found?}
    G -- no --> X["recordLookupFailure:<br/>check per field = notfound / transient / nokey"]
    G -- yes --> W["writer.flush(), then saveQuiet<br/>note: ids, cover, seasons / totals"]
    W --> K["cache.batch: patch values +<br/>recordCheck per field"]
    K --> U["cache.onChange → views repaint"]
```

## Triggers

| Trigger | Call | Fields |
|---|---|---|
| Card without cover becomes visible (`askForMissingCover` in `design-system/CardsView.ts`) | `queueCover(id)` | cover, if due |
| Detail view opens (`DetailModal.onOpen`; comics, books: `detailOpeners.openDetail`) | `refreshDue(id)` | watchlist: credits, studio, trailer, rating (anime: no credits), plus poster when empty, `seasons` of every series/anime, `seasonDates` only once the note has seasons (`seasonFieldsOf`; `due` decides, so a held answer is asked again after 30 days; a locked note asks only `seasonDates`); comics and books: `details` (again after 30 days), plus `cover` when empty; comics also `totals` while the comic has no volumes and no chapter total, books while `Total Pages` is 0; neither when locked (`missingExtras`, the extra fields of `EntrySourceRefresh`); each only if due |
| Film detail view opens with a TMDB key (`mountCollectionButton`) | `SourceRefreshService.collection(entry)` | `collection`, only if due; the held collection otherwise, without a request |
| Watchlist card menu "refresh poster" / "refresh rating", detail view credits / trailer / rating | `SourceRefreshService.refresh(id, what)` | one of `poster`, `rating`, `credits`, `trailer`; not gated by `due` |
| Comic or book card menu "Refresh cover" | `ComicRefreshService.refreshCover(id)`, `BookRefreshService.refreshCover(id)` | cover, replaces a set one |
| Comic or book detail sources section | `refreshEntry(id)` | everything |
| Settings "Refresh all titles" | `refreshAllAction` → `refreshEntry(id)` per entry | everything |
| Settings maintenance "Fetch missing source data" | `fillGapsAction` → `refreshEntry(id)` | every owner's entries with a fillable gap (`RefreshOwner.gaps()`) |
| "Fetch again" in a tab's missing-data dialog | `ownerFillAction(...).startFor(ids)` → `refreshEntry(id)` | that owner's fillable entries, all or the ones passed |
| "Fetch again" in a detail view's dialog | `detailGaps` → `refreshEntry(id)` | that entry, at once, no question or bulk run |
| A title was just added | `adopt(id, details)` | cache only, no request; details with seasons also record the `seasons` / `seasonDates` checks, so the first open does not ask them again ([add-title](add-title.md)) |

The first two are background work: `BackgroundRuns.run(tag, task)` runs each tag (`cover:<id>`, `due:<id>`) once
at a time on the owner's `ApiCheckQueue`; a failing task is logged. The others are awaited by the caller, which
shows the notice.

## Bulk runs

`refreshAllAction.ts` runs over `RefreshOwner`s (`watchlistBulkOwner`, `comicsBulkOwner`, `booksBulkOwner` in the wiring; comics and books only
when wired). `run`: count, confirm dialog, progress notice with cancel, `refreshAllTitles`
(`src/shared/services/refreshAll.ts`), result notice. Entries go strictly one after the other; cancel and unload
are checked between entries, so the one in flight finishes; a throwing entry counts as failed (`error`).

`refreshEntry` names why an entry failed (`EntryFailure`: `notfound`, `nokey`, `failed`, `unsaved`, `error`), and
`RefreshAllResult.failures` keeps each failed id with its reason. The result notice lists the first five by id
(type folder and name) and reason, counts the rest, and then stays until dismissed: a bare count left the user unable to tell which
title failed or why.

- "Refresh all titles" walks every id, counts entries without a source id as skipped, and after a complete run
  calls `prune()`: cache keys of titles no longer in the vault are dropped.
- "Fetch missing source data" (`fillGapsAction`) walks the entries with a fillable gap of every owner and never
  prunes. A tab's dialog starts the same run for one owner (`ownerFillAction`: `start`, or `startFor(ids)` for
  the entries picked). The question counts the entries; one run at a time per action.
- What counts as a gap: `RefreshOwner.gaps()` returns `EntryGap[]` (`shared/domain/gaps.ts`: kind `cover`,
  `totals` or `seasonDates`, a reason, a category). The owner classifies from the entry and the cache's last
  check of the field (`watchGaps`, `comicGaps`, `bookGaps`; see [watchlist](../watchlist.md), [comics](../comics.md), [books](../books.md)). The
  category is `fillable` for the reasons `never` and `retry` (asking again may help) and `elsewhere` for `key`,
  `id` and `manual` (a key, an id or the user's hand is needed). Only fillable entries are walked.
- The result counts gaps, not answers: `diffGaps(before, after, ids)` (`shared/services/gapsDiff.ts`) compares the
  gaps of the asked ids before and after the run (`filled`, `elsewhere`, `open`), and `showGapsResult` reports
  "N filled, M need another source, K still open", the failure count, and points to the dialog for the reasons;
  failures are listed as above.
- `oneRunAtATime` (`bulkRun.ts`) ignores a second click while a run or its question is open; `stop()` on unload.
  `byId` maps each id to its owner.

`src/shared/services/bulkActions.ts` (`removeMany`, `changeMany`) is the multi-select of the list tabs (delete, set
status); it does not touch the sources.

## Ranking and fallback

**Watchlist** (`SourceGateway.details`): anime asks Tenrai by `malId` only, via `/anime/{id}/full`. For a root note (TV/ONA, no TV/ONA prequel) the gateway then walks the `Sequel` chain: one `/full` request per link, each through the 400 ms pacing, at most 15 links, any media type passes; every TV/ONA link with an episode count becomes a season. A link that fails (network) stops the walk: the links before it are merged and the seasons check is recorded `transient`; opening the note asks the seasons again once it is due (1 hour), although the note has seasons (`seasonFieldsOf` in `refreshDue`). A link "not found" ends the walk and the result counts as found. Film/series: TMDB first (by `tmdbId`,
else found through the IMDb id), then Cinemeta and OMDb by the IMDb id (the entry's, else the one TMDB returned).
OMDb fetches seasons only when neither TMDB nor Cinemeta has any. A source without the id it needs is not asked; one
without its key answers `nokey`. `compose` (`domain/ranking.ts`) takes per field the first non-empty value in the
order TMDB, Cinemeta, OMDb; studio only from TMDB or Tenrai; ratings per kind from fixed sources (`imdb`: OMDb then
Cinemeta, `rt`: OMDb, `mal`: Tenrai); `seasonsSource` names the source the seasons came from. Sources that failed
while another answered are listed in `details.failed`.
No source found: any `failed` → `failed`, else any `notfound` → `notfound`, else `nokey`.

**Comics** (`ComicGateway.details`): every id the comic has is asked in parallel (Tenrai manga, Comic Vine,
Wikidata), each through its pace; `composeComic` takes per field the first value in that order. A busy Wikidata
answers `failed` without a request.

**Books** (`BookGateway`): one source, Open Library, one request per lookup through its 1000 ms pace. `BookRefreshService.ask` uses the work id (`details`), else the ISBN (`resolveIsbn`); a book with neither is `noid`. There is no ranking and no partial answer.

## Note versus cache

| | Note (via `saveQuiet`: no `Date Modified` stamp) | Device cache |
|---|---|---|
| Watchlist | missing ids (`imdbId`, `tmdbId`, `malId`); cover when empty (replaced only by `refresh(id, "poster")`); seasons merged additively by `mergeSourceSeasons` on every refresh (open and explicit); with `Seasons Locked` only `fillSeasonDates`: empty release dates and MAL IDs of the note's seasons | `SourceData` under `mal:<id>`, `imdb:<tt…>` or `tmdb:<movie\|tv>:<id>`: director, cast, studio, trailer, ratings, `ratingsAt`, the film's TMDB `collection`; store key `sources` |
| Comics | missing ids; cover when empty (replaced only by `refreshCover`); `adoptSource`: `totalChapters` only raised, volumes only added in volume mode up to the source's count (a missing `Volume n` up to the count first, the rest numbered after the highest); with `Totals Locked` neither, also when empty | `ComicSourceData` under the comic's first key (`mal-manga:`, `comicvine:`, `wikidata:` in that order): author, publisher, kind, totals, cover URL, release date, URL; store key `comicSources` |
| Books | work id and link when empty; cover when empty (replaced only by `refreshCover`); `adoptSource`: `totalPages` only while 0, never lowered, pages read untouched; with `Totals Locked` not even while 0 | `BookSourceData` under `openlibrary:<work id>`: authors, year, cover URL, pages, ISBNs, URL; store key `bookSources`; an ISBN-only book's retry state under `isbn:<isbn>` until the work id is written |

Rules that hold for every write: `writeNote` first calls `writer.flush()` so queued episode or chapter clicks are
in the state it starts from, then diffs against the note's current state; no change, no write. Empty values never
overwrite (`cachePart`, `valuesOf`). With a failed source ranked at or above `seasonsSource` (`seasonsInDoubt`), a watchlist
note that already has seasons keeps them untouched, and a held rating is only filled with kinds it lacks. A comic fetch for the cover alone
(`coverOnly`) leaves totals and volumes alone (for a book: only the work id and an empty cover are filled).

## Retry state

`DeviceSourceCache.recordCheck(key, field, result)` stores `{ at, result }`; `due(key, field)` reads it:

| Result | Due again | Set when |
|---|---|---|
| `ok` | never; rating: 30 days after `ratingsAt` (`expiring` in the watchlist's `SourceCache`); watchlist `seasons` / `seasonDates` / `collection` and comics `details` / `totals` (`okHolds`): 30 days after the check | value kept |
| `transient` | 1 hour | lookup `failed`, or the value is missing while a source that could deliver it failed (`couldDeliver`) |
| `notfound` | 7 days | all sources answered, none had it |
| `nokey` | after `resetNoKey()` | no usable key; also a film's missing studio without a TMDB key |

A cached value for credits, studio or trailer is final regardless of its check (`has` in the spec). A field with an
`okHolds` entry ignores `has`: it is due by its check alone, 30 days after a found answer, so a series that got
new seasons or a comic with a new total is asked again on open. `lastResult(key, field)` returns the last check's
result (undefined = never asked) and feeds the gap classification: `transient` becomes `retry`, `nokey` becomes `key`,
`notfound` becomes `id` / `manual`, never asked becomes `never`.

Two checks exist so that "asked and answered" can be told from "never asked": the watchlist's `seasonDates` (the
release dates of the seasons; the newest season alone without a date, once the sources answered `ok` or `notfound`,
is not a gap, it is probably not announced yet) and the comics' and books' `totals` (whether chapter or volume totals,
or a page total, arrived). The refresh service records them with the answer, and a bulk run asks the same fields as opening the detail view. `syncKeys`
(`sources.ts`) compares the device's keys with the last seen ones at start, after a secret is picked and when the
settings close; on a change it calls `resetNoKey()` on the watchlist cache and, through `onKeysChanged`, on the
comics cache; the books' source needs no key.

## Unload

`compose.ts` `stopSources`: all `ApiCheckQueue`s stop (waiting tasks are dropped, a running one finishes), both
bulk actions stop after the entry in flight; then the writers flush. See [startup](startup.md).

## Where to change what

- Field ranking: `watchlist/domain/ranking.ts`, `comics/domain/ranking.ts` (books have none). Retry times: `RETRY_AFTER` in
  `shared/services/SourceCache.ts`, rating age and `okHolds` in each owner's `SourceCache.ts`.
- What counts as missing: `watchlist/domain/gaps.ts`, `comics/domain/gaps.ts`, `books/domain/gaps.ts`; the model in `shared/domain/gaps.ts`;
  the UI in [design-system](../modules/design-system.md), wired by `app/wiring/gapsSpec.ts`.
- What a refresh may write to the note: `noteAfter` in each refresh service (the shared flow: `EntrySourceRefresh.settle`), `seasonMerge.ts`, `sourceMerge.ts`; the lock (`Seasons Locked`, `Totals Locked`) and when Hoard sets it: `watchlist/domain/seasonsLock.ts`, `comics/domain/totalsLock.ts`, `books/domain/totalsLock.ts`.
- A new cached field: the owner's `sourceData.ts`, its cache spec (`fields`, `read`, `has`), and the refresh service.
- Cache internals and note writing: [shared-entries](../modules/shared-entries.md), [storage](../architecture/storage.md),
  [edit-and-write](edit-and-write.md).
