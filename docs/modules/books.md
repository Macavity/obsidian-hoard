---
type: Module
title: Books module
description: How the books module is built (entry model, progress rules, Open Library source, UI) and where to change what.
source:
  - src/modules/books/domain/model.ts
  - src/modules/books/domain/entryProps.ts
  - src/modules/books/domain/progress.ts
  - src/modules/books/domain/bookEdit.ts
  - src/modules/books/domain/bookLink.ts
  - src/modules/books/domain/sourceKey.ts
  - src/modules/books/domain/sourceMerge.ts
  - src/modules/books/domain/totalsLock.ts
  - src/modules/books/domain/sourceData.ts
  - src/modules/books/domain/gaps.ts
  - src/modules/books/domain/hitDraft.ts
  - src/modules/books/domain/library.ts
  - src/modules/books/domain/shown.ts
  - src/modules/books/domain/history.ts
  - src/modules/books/domain/release.ts
  - src/modules/books/domain/sourceLinks.ts
  - src/modules/books/domain/listConfig.ts
  - src/modules/books/domain/listSort.ts
  - src/modules/books/domain/listSearch.ts
  - src/modules/books/services/BookGateway.ts
  - src/modules/books/services/BookRefreshService.ts
  - src/modules/books/services/BookSourceCache.ts
  - src/modules/books/services/booksWriter.ts
  - src/modules/books/ui/statuses.ts
  - src/modules/books/ui/booksTab.ts
  - src/modules/books/ui/BookDetailModal.ts
  - src/modules/books/ui/BookForm.ts
  - src/modules/books/ui/booksAddFinder.ts
  - src/modules/books/ui/booksAddCreator.ts
  - src/app/wiring/books.ts
  - src/app/wiring/bookSources.ts
  - src/app/wiring/ownerViews.ts
  - src/shared/services/EntrySourceRefresh.ts
  - src/shared/listing/readingOrder.ts
source_commit: 1baa9b72a345569ddf7ca70d277741dd3b924ce2
---

# Books module

`src/modules/books/` owns the `Book`: one note per book in the folder `Books/` (`BOOK_FOLDER`, `domain/model.ts`). Three layers: `domain/` (pure functions, no Obsidian), `services/` (reader, writer, source), `ui/` (tab, dialogs). The module has no `exports.ts`; `src/app/wiring/books.ts` and `bookSources.ts` import its files directly and are the only place it is assembled. The *why* is in [../books.md](../books.md); the note layout in [../note-format.md](../note-format.md). It is built like [comics](comics.md) on the shared reading blocks ([design-system.md](design-system.md#reading-owners)), with one counter (pages) and one source.

```mermaid
flowchart LR
  subgraph wiring[app/wiring]
    W1[books.ts] --> W2[bookSources.ts]
    W1 --> W3[ownerViews.ts]
  end
  UI[ui: booksTab, BookDetailModal, BookEditModal, booksAddFinder, booksAddCreator] --> R[BooksReader]
  UI --> WR[BooksWriter]
  UI --> RS[BookRefreshService]
  RS --> G[BookGateway] --> API[shared/api: Open Library]
  RS --> C[BookSourceCache]
  RS --> WR
  R --> N[(notes in Books/)]
  WR --> N
  C --> L[(device store: bookSources)]
```

## Domain (`domain/`)

| File | What it holds |
| --- | --- |
| `model.ts` | `BookEntry` (extends `EntryBase`: `author`, `isbn`, `openLibraryId`, `pagesRead`, `totalPages`, `totalsLocked`, `lastRead`), `BOOK_STATUSES` (also the sort and shelf order), `PICKABLE_BOOK_STATUSES` (without `To be released`) |
| `entryProps.ts` | `BOOK_PROPS` (property names), `bookFromProps` (tolerant read, never throws, defaults per field, status default `Plan to read`, ISBN stripped of hyphens and spaces), `bookToProps` (order of a new note; optional fields only with a value) |
| `progress.ts` | `bookProgress` (`Progress`; `percentOf` from `shared/domain/progress.ts` makes the percent: 0 for an unknown total, capped at 100), `setPagesRead`, `setTotalPages` (both run the completion rule of `shared/domain/progress.ts`), `boundedPages` |
| `newBook.ts` | `BookDraft` (what the form edits), `blankDraft`, `newBook` (id `Books/<safeName>`) |
| `bookEdit.ts` | `draftOf`, `changedOnly` (only what the user changed since the form opened, via `shared/util/changedKeys.ts` `withChanged`), `applyEdit` |
| `totalsLock.ts` | when Hoard sets `Totals Locked` by itself: `draftDeviates` (adding below Open Library's page total), `editLowersTotal` (an edit lowers it) |
| `release.ts` | `withReleaseDate`: a future date sets `To be released`, nothing else touches the status |
| `history.ts` | `bookHistoryOf`: the history changes of an edit, counter `p` ([../note-format.md](../note-format.md)) |
| `sourceKey.ts` | `workIdOf` (the id property if it reads `OL…W`, else the work a link in `URL` points at), `bookSourceKey` (`openlibrary:<work id>`, null without), `bookCheckKey` (the source key, else `isbn:<isbn>`; the key of a book's retry state, null with neither) |
| `gaps.ts` | `bookGaps`: a book with a check key lacking a cover or a page total gets a `cover` / `totals` gap (no `totals` gap with `Totals Locked`); the reason from the cache's last check (`entryGaps` in `shared/domain/gaps.ts`); a miss is `id` (Open Library) without a work id, else `manual` |
| `bookLink.ts` | `parseBookLink`: work link, ISBN-10/13 with check digit, or an edition link (`/books/OL…M`, kind `edition`); pattern only, no request |
| `sourceLinks.ts` | `sourceLinks`: one link to `https://openlibrary.org/works/<id>`, built from the id |
| `sourceData.ts` / `sourceMerge.ts` | `BookSourceData` (authors, year, cover URL, pages, ISBNs, link; what the cache holds) / `adoptSource` (additive merge into the note; with `Totals Locked` the page total stays) |
| `hitDraft.ts` | `hitDraft` (add form from a hit and the answer; ISBN only when exactly one is known), `withoutSourceAuthor` |
| `library.ts` / `shown.ts` | `bookInLibrary` (source key, else the note's ISBN among the hit's, else exact normalised title) / `shownAuthor` (note's, else cache's) |
| `listConfig.ts`, `listSort.ts`, `listSearch.ts` | `BOOK_SHELVES` (strips incl. `recentlyRead`, `byStatus`, `byCategory`), `BOOK_LIST_STATE` (store key `booksList`, default sort `dateAdded` desc), `BOOK_SORT_KEYS` / `bookComparator` over `shared/listing/readingOrder.ts`, search fields of `authoredEntryFields` plus `pages` (a number; unknown matches no range); built on [shared-listing.md](shared-listing.md) |

`Platform` is read, written and edited like `Category` (`EntryBase.platform`); the form's chips come from the `readPlatforms` setting.

Progress in short: `applyCompletion` sets `Completed` (and `Date Finished` if `setFinishDateAutomatically`) when `autoCompleteOnLastEpisode` is on, the total is above 0 and pages read ≥ total, and reopens a `Completed` entry to `Reading` when read < total. `BookRules` are these two settings, shared with the watchlist and comics. Pages read are capped at a known total.

## Services (`services/`)

- **`BooksReader`** / **`BooksWriter`**: subclasses of `EntryReader` / `EntryWriter` ([shared-entries.md](shared-entries.md)). The writer's spec stamps `Date Modified` and `Last Read` (`stampProgress` of `shared/domain/progress.ts`, on a rise of pages), builds the history lines (`bookHistoryOf`) and rebases `History` onto the note.
- **`BookGateway`**: the one door to Open Library ([shared-api.md](shared-api.md)). `search` (throws when Open Library fails), `details(workId)`, `resolveIsbn`, `resolveLink` (work link → `details`, ISBN → `resolveIsbn`, edition link → `{ status: "edition" }`, anything else not found, no request). One pace, `OPEN_LIBRARY_GAP_MS` = 1000, built in `wireBookSources` on `obsidianHttp`.
- **`BookSourceCache`**: `DeviceSourceCache` under the device store key `bookSources`, fields `details`, `cover` and `totals` (the cover and the page total live in the note; only their checks are cached), keyed `openlibrary:<work id>`, or `isbn:<isbn>` for the checks of an ISBN-only book. No `okHolds`: a found answer is final.
- **`BookRefreshService`**: an `EntrySourceRefresh` ([../flows/source-refresh.md](../flows/source-refresh.md)). It supplies `keyOf` (`bookCheckKey`), `adoptKey`, `ask` (by work id, else by ISBN) and `settle` (`noteAfter` → quiet write → cache; the `totals` check is `ok` once the note has a page total). Its extra field is `totals`: `refreshEntry` asks for it unless the book has `Totals Locked` (`extrasOf`), opening the detail view only while `Total Pages` is 0 and the book is not locked (`missingExtras`). Its own `refreshCover` is the only call that replaces a set cover. A book with neither work id nor ISBN is `noid` and never requested.

The shared `EntrySourceRefresh` holds `adopt`, `queueCover`, `refreshDue`, `refreshEntry`, `stop` and the lookup bookkeeping; every write goes `writer.flush()` → `noteAfter` → `writer.saveQuiet`.

## UI (`ui/`)

Built on the design system's reading blocks; the files here hold what is the books' own.

- **`statuses.ts`**: `bookStatuses`, the `StatusVocabulary` (reuses the comic status labels, `labelFor("comicStatus", …)`).
- **`booksTab.ts`**: `booksTabSpec` fills `readingTabSpec` with cards (`cardModel.ts`), rows (`rowModel.ts` over `ReadingRows`), filters (`filterModel.ts`: Status, Rating, Category, Platform), sort keys, shelves, texts (`tabTexts.ts`); card menu = Edit, favourite, "Refresh cover". `booksBulk` is `statusBulk` with `bookStatuses`. Status colours are the comics' (`comicStatusColors`).
- **`BookDetailModal.ts`**: a `ReadingDetailModal`; its progress section is the design system's `Counter` (−1, +1, pages read field, total field; empty total = 0 = unknown), headed by the shared lock button of `Totals Locked`. Own parts: `detailStats.ts` (progress line, no bar while the total is unknown), `detailSources.ts` (the Open Library link over `renderDetailSources`), `refreshAction.ts` (`coverRefresh`, `sourcesRefresh`), `detailContext.ts`.
- **`BookEditModal.ts`** + **`BookForm.ts`**: the form (`mountBookForm` over `mountReadingForm`; own fields: pages read, total pages, ISBN, which must pass its check digit; Open Library ID only on edit; the shared lock row, switched on by `editLowersTotal`). The modal applies `changedOnly` → `applyEdit`.
- **`booksAddFinder.ts`** + **`booksAddCreator.ts`** + **`BookHitForm.ts`**: the books' `AddFinder` (kind `book`: `search`, `resolveUrl` for a work link or ISBN; an edition link answers the hint text, a link that fails or is unknown a message; a hit's payload is `BookPayload`: the hit and, for a resolved link, the source's answer) and `AddCreator` (`handForm` via `blankDraft`, `hitForm` via `mountBookHitForm`, which waits for `gateway.details` unless the payload brought the answer and, when the answer has a page total, hands the form `draftDeviates` as its lock rule). Saving: `readingAdd`'s `saver` (design system) runs `saveFetched` with `writer.create(newBook(draft))`, then `refresh.adopt`. Dialog flow: [../flows/add-title.md](../flows/add-title.md).

## Wiring (`src/app/wiring/`)

`books.ts`: `wireBooks` (reader + writer via `wireOwner`), `booksAddOwner`, `bookTabSources` / `bookDetailSources` (authors from the cache by `bookSourceKey`), `booksOpeners` (detail, edit, add over `detailOpeners`, which hands the detail view the books' `DetailGaps`), `booksViewTab` (tab id `books`, over `listViewTab` with the tab's `ListGaps`), `booksBulkOwner` (a book counts for a source with a work id or ISBN; `gaps()` is `bookGaps` with the cache's last checks, for "Fetch missing source data" and the tab's dialog; `prune` keeps each book's `bookCheckKey`). `bookSources.ts`: `wireBookSources` (cache, gateway, refresh service on a fresh `ApiCheckQueue`). `ownerViews.ts`: the openers, cached tab sources and list tab that comics and books share (`cachedTabSources`, `detailOpeners`, `listViewTab`; the last two take an optional gaps getter / `ListGaps`). `compose.ts` calls them (`booksView` wires the books' gaps with the totals text "pages" and changes from the reader and the cache only: Open Library needs no key); when the books cannot be wired it mounts an empty books tab and the other owners keep working ([../flows/startup.md](../flows/startup.md)).

## Where do I change X

| Change | File |
| --- | --- |
| A note property (name, default, order) | `domain/entryProps.ts` (+ `model.ts`, `newBook.ts`, `bookEdit.ts` `DRAFT_KEYS` if the form edits it) |
| Completion, reopen, `Last Read` | `domain/progress.ts`, `shared/domain/progress.ts` |
| What a refresh may write to the note | `domain/sourceMerge.ts`, `noteAfter` in `services/BookRefreshService.ts`; when Hoard locks the total: `domain/totalsLock.ts` |
| Link and ISBN patterns | `domain/bookLink.ts`, `resolveLink` in `services/BookGateway.ts` |
| What the client reads from Open Library | `src/shared/api/openLibraryApi.ts`, `bookTypes.ts` |
| Request spacing | `OPEN_LIBRARY_GAP_MS` in `services/BookGateway.ts` |
| Another source | `services/BookGateway.ts` (the one place), client in `shared/api` |
| "Already in library" | `domain/library.ts` |
| Form fields | `ui/BookForm.ts`; prefill from a hit: `domain/hitDraft.ts` |
| Shelves, sort keys, search fields | `domain/listConfig.ts`, `listSort.ts`, `listSearch.ts` (sort logic: `shared/listing/readingOrder.ts`) |
| Card / row content | `ui/cardModel.ts`, `ui/rowModel.ts` (columns and cells: `design-system/ReadingRows.ts`) |
| Texts | `src/shared/i18n/en/books.ts`, `de/books.ts` |

## Failure points

- `ReadingDetailModal.current()` throws when neither the reader nor the view holds an entry; `onOpen` closes at once if the id is unknown.
- `refreshEntry` / `refreshCover` return `failed` when the note cannot be saved (`unsaved` for a bulk run); a failed lookup only records the retry state.
- `saver` from `readingAdd` (used in `booksAddCreator.ts`): `writer.create` returning `null` leaves the dialog open; a failing `adopt` is only logged, the note stays.
- A search that fails always names Open Library (`outage`): any error that is not an `ApiError` becomes a `network` error of source `openlibrary`.
