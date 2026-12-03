---
type: Decision
title: Books decisions
description: Why the books behave as they do: own owner, pages only, one keyless source, what a source may change, what was left out.
source:
  - src/modules/books/domain/model.ts
  - src/modules/books/domain/progress.ts
  - src/modules/books/domain/entryProps.ts
  - src/modules/books/domain/model.test.ts
  - src/modules/books/domain/sourceMerge.ts
  - src/modules/books/domain/totalsLock.ts
  - src/modules/books/domain/sourceKey.ts
  - src/modules/books/domain/bookLink.ts
  - src/modules/books/domain/library.ts
  - src/modules/books/domain/shown.ts
  - src/modules/books/domain/hitDraft.ts
  - src/modules/books/domain/release.ts
  - src/modules/books/domain/history.ts
  - src/modules/books/services/BookRefreshService.ts
  - src/modules/books/services/BookGateway.ts
  - src/modules/books/ui/statuses.ts
  - src/modules/books/ui/booksAddFinder.ts
  - src/modules/books/ui/booksAddCreator.ts
  - src/shared/api/openLibraryApi.ts
  - src/shared/api/bookTypes.ts
  - src/modules/add/domain/sectionOrder.ts
  - src/app/wiring/addDialog.ts
  - docs/values.md
source_commit: 1baa9b72a345569ddf7ca70d277741dd3b924ce2
---

# Books

The `books` module owns `Book`, stored in `Books/`. This page holds the decisions the code cannot explain; how the module is built is in [modules/books.md](modules/books.md). Writing, shelves and bulk runs use the shared machinery ([modules/shared-entries.md](modules/shared-entries.md), [modules/shared-listing.md](modules/shared-listing.md), [watchlist.md](watchlist.md)); the rules a book shares with a comic (status rules, unknown total, `To be released`, "only what the user changed") are written out in [comics.md](comics.md).

## Own owner

- **Books are an owner module, not part of comics.** Owners are cut by the form of progress ([module-cut.md](module-cut.md)). A comic counts chapters or volumes and is one Type that filters novels out; a book counts pages. Folding books into comics would put two progress forms and two source sets into one module.
- What both read-owners share (list tab, rows, detail view, form, counter, refresh machinery) lives in `shared` and `design-system`, handed each owner's statuses, colours and wording; no module imports the other.

## Progress

- **Pages only.** `Pages Read` and `Total Pages`. No percent or time progress (audiobooks). A second mode keyed by a property, like `Volumes` for comics, could come later; nothing in the model stands in the way.
- **An unknown total (0) shows no percentage and no bar and never completes** the book by itself (`percentOf`, `applyCompletion` needs a total above 0).
- **Pages read stay at or below a known total**; lowering the total cuts pages read down to it.
- **Statuses are the comics' statuses** (`Reading`, `Plan to read`, `Completed`, `To be released`, `Dropped`). The book reuses the labels and `comicStatusColors`, so the settings hold one colour set; a type test (`model.test.ts`) keeps the lists equal, as for the comics ([module-cut.md](module-cut.md)).
- **`To be released` is set by a future release date only**, never picked by hand; a date that passes or is cleared changes no status (`withReleaseDate`). Open Library knows only a year, so a source never sets a release date.
- **No automatic switch to `Reading`**, no automatic start date. A `Completed` book that falls below its total is `Reading` again with an empty finish date.

## Format and author

- **The format (paperback, ebook, audiobook, …) is `Platform`**, with the read platforms of the settings. No property of its own: it would duplicate `Platform`.
- **The source's author lives in the cache, the note holds only what the user wrote.** The shown author is the note's, else the cache's (`shownAuthor`). The add form shows the source's author but saves it only when the user changed the list (`withoutSourceAuthor`); no refresh writes an author, so a correction cannot be overwritten.

## Source: Open Library only

- **Open Library is the books' only source**, and it needs no key. A works search returns author, first-publish year, cover, the median page count and the ISBNs of all editions. Details come from the same route, `search.json?q=key:/works/<id>`; an ISBN is resolved with `search.json?isbn=<isbn>`.
- **Why not Google Books.** Its keyless quota is effectively 0: a request without a key answered HTTP 429 with limit 0 (checked 2026-11-29). It needs a key from a Google Cloud project, which is a lot to ask for a book list, and every search would go to Google, against the value "Privacy and Security first" ([values.md](values.md)). It can be added later in `BookGateway`, the one place that knows sources.
- **The cache key is `openlibrary:<work id>`**, in the books' own cache (`bookSources`).
- **A work, not an edition.** Open Library lists a work with many editions. The page count from the source is the median across the editions, so it is an estimate; the user can set the real count of the copy they read.

## What a source may change

- **Only additive.** A refresh writes the work id and link when the note has none, the cover when it has none, and `Total Pages` only while it is 0 (`adoptSource`). It never lowers or overwrites a page count, never touches the read progress, never writes an author.
- **A deliberate deviation is kept by `Totals Locked`**, the same lock and rules as the comics' ([comics.md](comics.md)). With the lock no source changes `Total Pages`, also while it is 0, and the page total is not asked for (no totals gap either); cover, id, link and details still come. Hoard sets it itself where the user visibly deviates: adding from a hit with a lower page total than Open Library's, lowering the page total in the edit form. The forms' toggle switches on live and can be switched off; the detail view has a lock button at the page counter. Without the lock a set total is never touched anyway, so the lock matters for a total the user keeps at 0 (unknown) or lowered to it. A deviation typed into the note by hand is not detected.
- **Adopting a total does not complete.** When a refresh fills a previously unknown `Total Pages`, the completion rule does not run (500 pages read, source median 400: the card shows 100 %, the status stays Reading). Deliberate, the user decides; same as comics.
- **A set cover is replaced only by the card's "Refresh cover"** (`refreshCover`). A background fetch for a missing cover writes only the cover and the work id.
- **Adding from a hit writes the note as the form saved it.** The form starts from the answer (authors, cover, link, pages); a lower total or an emptied field is the user's choice, and the answer goes to the cache only (`adopt`). The ISBN is prefilled only when exactly one is known: a work has many editions, and picking one would be a guess.
- **Totals update only on an explicit refresh or an opened detail view** that finds the check due; a found answer is final in the cache, a failed one is retried after an hour, a miss after seven days ([flows/source-refresh.md](flows/source-refresh.md)).
- **No title search for a book without an id.** Source data is fetched only with a work id, a link in `URL` that yields one, or an ISBN ("No guessing", [data-sources.md](data-sources.md)); other books are tracked by hand.
- **Missing data is shown, the same as for comics and the watchlist.** A book with a work id or an ISBN and without a cover or a page total shows a gap: ⚠ when asking again may help (never asked, or the last fetch failed), ⓘ when it needs something else: an Open Library work id for a book Open Library did not find by its ISBN, else the user's hand. Open Library needs no key, so no gap waits for one. Icons in the tab's count line and next to the detail view's title, the dialog as on the watchlist ([watchlist.md](watchlist.md)); "Fetch missing source data" and the dialog's "Fetch again" walk the fillable ones. The cache keeps a `cover` and a `totals` check per book (`bookGaps`); a found page total is final, a miss is asked again after seven days. A book with neither work id nor ISBN shows no gap: it is tracked by hand.
- **An ISBN-only book is resolved through its ISBN**, and the work id is written on that refresh (the link with it). Until then its retry state is cached under `isbn:<isbn>`; the cache has no work id to key by.

## Adding

- **One add dialog for all tabs** ([flows/add-title.md](flows/add-title.md)). Section order: anime, series, movie, comic, book; opened from the books tab, the book section is on top.
- **"Already in library"** is checked inside the books only, never fuzzy (a sequel is not its predecessor): by source key, else the note's ISBN contained in the hit's ISBN list, else exact normalised title (`bookInLibrary`).
- **A pasted work link or ISBN is resolved** (check digit verified). **A pasted edition link (`/books/OL…M`) is refused with a hint** to paste the work link: an edition names no work without a further request, and the work is what the books track.
- **Open Library without an answer is named:** a failed search shows Open Library as the reason; a book can always be added by hand.

## History

- **History is kept per book** in `History` with action `read` and counter `p` (`p: 121-180`: pages read), plus status and rating; format and merge in [note-format.md](note-format.md). "Recently read" comes from `Last Read`.

## Not built, on purpose

- Percent and audiobook progress, Google Books, grouping books into series, light novels through Tenrai (a light novel can be added by hand), priority, and a background title search for books without an id.
