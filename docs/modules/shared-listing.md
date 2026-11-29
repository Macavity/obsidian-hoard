---
type: Module
title: Shared listing
description: How search, filter, sort, shelves and the device-local list state work for every list tab, and what an owner supplies to plug in.
source:
  - src/shared/listing/search.ts
  - src/shared/listing/filterCriteria.ts
  - src/shared/listing/listFilter.ts
  - src/shared/listing/listOrder.ts
  - src/shared/listing/listState.ts
  - src/shared/listing/ListStateStore.ts
  - src/shared/listing/shelves.ts
  - src/shared/listing/shelfLayout.ts
  - src/modules/watchlist/domain/shelves.ts
  - src/modules/comics/domain/listConfig.ts
  - src/shared/listing/readingOrder.ts
  - src/modules/books/domain/listConfig.ts
  - src/modules/books/domain/listSort.ts
  - src/modules/books/domain/listSearch.ts
source_commit: 1baa9b72a345569ddf7ca70d277741dd3b924ce2
---

# Shared listing (`src/shared/listing/`)

Pure TypeScript, no DOM. Owner-neutral logic behind every list tab: one query language, one common filter, comparator
helpers, the card-view shelves and the stored list state. The UI that calls it is [design-system](design-system.md)
(`ListTab.render`); the owners that configure it are [watchlist](watchlist.md), [comics](comics.md) and [books](books.md).

## Pipeline (one `ListTab.render`)

1. `search(all, query)` → `Set<id> | null` (`null` = no search). Owner calls `searchItems`.
2. `visibleEntries(all, filters, matched, today)` (`listFilter.ts`) → entries passing search and filters, order kept.
3. `comparator(sort, today)` orders them (owner builds it from `listOrder.ts` helpers).
4. Cards view: `buildShelves(spec, all, visibleIds, layout, compare, today, narrowed)`; list view: sorted rows.

## Search (`search.ts`)

`searchItems(items, {id, fields}, query)`; fields are `SearchFieldSpec` (`name`, `weight`, `aliases`, `text()`, `number()`).
Index: Fuse.js over the text fields, `threshold 0.24`, `ignoreLocation`. Grammar:

| Query | Meaning |
|---|---|
| `word word` | bare words, fuzzy, ANDed (each must hit some field) |
| `"exact phrase"` | case-insensitive substring, never fuzzy; `\|` inside quotes is literal |
| `field:word`, `field:"phrase"` | scoped to one field; `aliases` also count (`dir:` = director) |
| `field:>n` `>=` `<` `<=` `=` (also `field:2020`) | numeric compare, only on a named field that has a `number()`; a missing number never matches |
| `a \| b` | alternatives; a bare `\|` ORs the next token into the previous one (leading `\|` ignored) |
| `-token` | exclusion; a query of only exclusions starts from all items |

Unknown prefix stays plain text (`Re:Zero`). Empty or token-less query returns `null`. Helpers `yearField(date)` (text and
number: bare `2020` is text, `year:>2020` compares), `ratingField()` (number only, unrated = none), `yearOf`.

## Filters (`listFilter.ts`, `filterCriteria.ts`)

`ListFilters` = three flags (`favoritesOnly`, `recentlyArrivedOnly`, `ratingEmptyOnly`) + six exclusion lists
(`typeExclude`, `statusExclude`, `ratingExclude`, `priorityExclude`, `categoryExclude`, `platformExclude`): the stored form lists what is
**left out**. `NO_FILTERS` is shared, copy before changing. Rules in `passesCommonFilters`:
- Recently arrived **replaces** the status filter (`isRecentlyReleased`: released 0..7 days before today).
- Rating labels are `4★`/`4½★` (`ratingOptions.ts`: 1-5 plus each half step an entry has); `ratingEmptyOnly` shows only rating 0.
- Category compares trimmed and lower-cased; no category is the value `NO_CATEGORY` (`""`) and excludable like any other.
- Platform has the semantics of Category for a list: an entry is hidden only when **all** its platforms are excluded; none is the value `NO_PLATFORM` (`""`), excludable like any other. Compared trimmed and lower-cased; `usedPlatforms` (`category.ts`) lists the names in use for the filter section.
- An owner without type/priority leaves them off its entries; they read as `""`.
- `hasActiveFilter`, `sameFilters` (order-insensitive) serve the toolbar.

## Order (`listOrder.ts`)

`SortChoice {key, dir, secondKey, secondDir}`. Comparator builders `byNumber`, `unsetLast` (0 = unset, last in both
directions), `byName`, `compareByOrder` (position in a list), `statusRank`; `choiceComparator(table, choice, ctx)` runs the
first key, the second only breaks ties, an unknown key orders nothing; `withTitleTie` adds title then id as a stable tail.

## Shelves (`shelves.ts`, `shelfLayout.ts`, `category.ts`)

`ShelfSpec<E>` = `registry` + `strips` (fixed lists from **all** entries, then narrowed to visible; ignore the sort) +
`groupings` (buckets from visible entries in list order). `buildShelves` returns `ShelfSection`s: `strip`, `buckets`, or the
flat `allTitles` grid. Rules:
- Layout order decides; only the first enabled grouping renders; with none on, the flat grid takes the first grouping's place (end if none named). The grid has a header only if another section renders.
- While `narrowed` (search or filter active) empty sections are dropped.
- `commonStrips(usedId, lastUsed, upcomingStatus)`: `favorites` (newest favourited), `recentlyAdded`, `<usedId>` (last use, falling back to `dateFinished`), `recentlyReleased` (release date <= today, not the upcoming status); the last three cap at 10.
- Groupings: `bucketsOf`, `byStatus(statuses)` (owner order, unknown statuses appended alphabetically), `byCategory()` (case-insensitive, no-category bucket last).
- `ShelfRegistry {ids, defaultOff, exclusive}`; `normalizeShelfLayout` repairs a stored layout (unknown ids dropped, duplicates dropped, missing appended off if default-off or if an exclusive sibling is present, at most one enabled per exclusive group); `toggleShelf` (turning one on turns exclusive siblings off), `moveShelf`.
- `usedCategories` / `usedNames`: distinct names, case-insensitive, first spelling wins; also feeds the add/edit forms.

## State (`listState.ts`, `ListStateStore.ts`)

`ListState` = `view` (`cards|list`), `query`, `filters`, `sort`, `layout`, `preset` (one saved `ListFilters`), plus session-only
`selecting`, `selected`, `toolbarExpanded`. `StoredListState` is the device part: view, filters, sort, layout, preset
(the search is never stored). `ListStateStore(store: LocalStore get/set, spec)`: `load()` reads tolerantly field by field
(bad view/filters fall back to defaults, unknown sort key → default, layout via `normalizeShelfLayout`), `save(part)` merges and
writes under `spec.storeKey`. Storage context: [storage](../architecture/storage.md).

## How an owner plugs in

| Piece | Watchlist | Comics | Books |
|---|---|---|---|
| Search fields | `watchlist/domain/listSearch.ts` `searchFields(credits)`: title, director (`dir`), studio, cast (`actor`), year, rating; `creditQuery` | `comics/domain/listSearch.ts` `comicSearchFields(authorOf)`: title, author, category, year, rating, chapters (number) | `books/domain/listSearch.ts` `bookSearchFields(authorOf)`: the fields of `authoredEntryFields` (`search.ts`) plus pages (`pages`, number; unknown matches no range) |
| Sort | `listSort.ts` `SORT_KEYS` + `entryComparator` | `listSort.ts` `COMIC_SORT_KEYS` + `comicComparator` | `listSort.ts` `BOOK_SORT_KEYS` + `bookComparator`, both over `readingOrder.ts` |
| Shelves | `shelves.ts` `WATCH_SHELVES`: strips + `byType`, `byStatus`, `byCategory` (exclusive; last two off by default) | `listConfig.ts` `COMIC_SHELVES`: strips (`recentlyRead`) + `byStatus`, `byCategory`; no By type | `listConfig.ts` `BOOK_SHELVES`: the same strips and groupings as the comics |
| State spec | `listState.ts` `WATCH_LIST_STATE`, key `list` | `listConfig.ts` `COMIC_LIST_STATE`, key `comicsList` | `BOOK_LIST_STATE`, key `booksList` |
| Default sort | `dateAdded` desc | `dateAdded` desc | `dateAdded` desc |

`shared/listing/readingOrder.ts` holds what comics and books share of sorting: `READING_SORT_KEYS` (dateAdded, title, author, rating, progress, status, started, finished) and `readingComparator(statuses, progress, choice, today, authorOf)`. The owner gives its status order and a `ReadingProgress` (`unknown`, `percent`); an entry with an unknown total sorts after all others by progress, in either direction, and one without an author after all others by author.

The owner's UI feeds these into a `ListTabSpec` (see [design-system](design-system.md#composing-a-tab)); `app/wiring/compose.ts`
creates the `ListStateStore` (device-local store; in-memory when startup failed).

## Change here

- New search field: add a `SearchFieldSpec` in the owner's `listSearch.ts` (and the help dialog lists it from the same function). New grammar: `search.ts`, tests in `search.test.ts`.
- New common filter dimension: `ListFilters` + `NO_FILTERS` + `readFilters` (ListStateStore) + `criteriaOf` + `filterCriteria.ts`.
- New shelf: registry id + `strips`/`groupings` entry in the owner's spec, plus label in the owner's tab texts.
