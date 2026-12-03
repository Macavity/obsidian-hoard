---
type: Flow
title: Add a title
description: How the add dialog goes from a query or pasted link to a written note, and which part each owner's finder and creator play.
source:
  - src/modules/add/ui/AddWizardModal.ts
  - src/modules/add/domain/provider.ts
  - src/modules/add/domain/sectionOrder.ts
  - src/app/wiring/addDialog.ts
  - src/modules/watchlist/ui/watchlistAddFinder.ts
  - src/modules/watchlist/ui/watchlistAddCreator.ts
  - src/modules/watchlist/ui/AddHitForm.ts
  - src/modules/watchlist/ui/AddForm.ts
  - src/modules/comics/ui/comicsAddFinder.ts
  - src/modules/comics/ui/comicsAddCreator.ts
  - src/modules/comics/ui/ComicHitForm.ts
  - src/design-system/FetchedForm.ts
  - src/design-system/ReadingForm.ts
  - src/app/wiring/compose.ts
  - src/modules/books/ui/booksAddFinder.ts
  - src/modules/books/ui/booksAddCreator.ts
  - src/modules/books/ui/BookHitForm.ts
  - src/modules/books/domain/bookLink.ts
  - src/modules/books/domain/hitDraft.ts
  - src/modules/books/domain/library.ts
  - src/modules/books/domain/newBook.ts
source_commit: 1baa9b72a345569ddf7ca70d277741dd3b924ce2
---

# Add a title

One dialog for all owners. The `add` module (`src/modules/add/`) owns the dialog and knows no source and no note
format; each owner plugs in an `AddFinder` (the search side) and an `AddCreator` (the form side), which `addOwner` pairs into the
`AddOwner` the dialog uses. `exports.ts` re-exports only the types an owner needs (`AddCreator`, `AddDone`, `AddFinder`, `AddFormContext`,
`AddFormHandle`, `AddHit`, `AddKind`, `AddSearch`); `addOwner` and `AddOwner` are imported by `src/app/wiring` from `domain/provider.ts` directly.

## Parts

| File | Role |
|---|---|
| `add/domain/provider.ts` | The contract: `AddKind` (`anime`, `series`, `movie`, `comic`, `book`), `AddHit<P>` (card fields, `inLibrary`, and the owner's opaque `payload`; no id), `AddSearch<P>` (`hits`, optional `note`), `AddFormContext` (`kind`, `query`, `back`, `done`), `AddFinder<P>` (`kinds`, `search`, optional `resolveUrl`), `AddCreator<P>` (`hitForm(host, hit, ctx)`, `handForm(host, ctx)`), `AddWizardOptions` (`query`, `first`, `onAdded`). `addOwner(finder, creator)` returns an `AddOwner` (`kinds`, `search`, optional `resolveUrl`, `handForm`) whose hits are `ShownHit`s: the card fields plus `open(host, ctx)`, a closure over the hit's payload that calls `creator.hitForm`. |
| `add/domain/sectionOrder.ts` | `orderKinds`: sections in the order anime, series, movie, comic, book; `first` goes on top. |
| `add/ui/AddWizardModal.ts` | Step 1 (query field, one result section per kind, status line, "by hand" button per kind) and step 2 (Back button + the owner's form). It knows only `AddOwner`, never a payload, and keeps no per-hit state. |
| `app/wiring/addDialog.ts` | `addDialog(app, owners, detailOf, isPhone)` returns the opener `(first?) => void`; `kindOfTab` maps the open tab to `first` (`comics` → `comic`, `books` → `book`). |
| `watchlist/ui/watchlistAddFinder.ts`, `watchlistAddCreator.ts` | Kinds `anime`, `series`, `movie`; finder and form use `SourceGateway`. Payload `MediaPayload` (hit, optional details). Form: `AddHitForm.ts` → `AddForm.ts`; saves through `saveFetched` directly. |
| `comics/ui/comicsAddFinder.ts`, `comicsAddCreator.ts` | Kind `comic`; `ComicGateway`. Payload `ComicPayload` (hit, optional source data). Form: `ComicHitForm.ts` → `ComicForm.ts` (by hand: `ComicForm` directly). |
| `books/ui/booksAddFinder.ts`, `booksAddCreator.ts` | Kind `book`; `BookGateway`. Payload `BookPayload` (hit, optional source data). Form: `BookHitForm.ts` → `BookForm.ts` (by hand: `BookForm` directly). |
| `design-system/FetchedForm.ts` | `mountFetchedForm`: loading line until the one details request settles, then the owner's form; `saveFetched`: the save sequence. |
| `design-system/ReadingForm.ts` | `readingAdd(parts, kind, toEntry)`: `formStart` and `saver` for the comics' and books' creators (the save runs through `saveFetched`). |

Wiring (`src/app/wiring/compose.ts`): the owner list (`watchlistAddOwner`, `comicsAddOwner`, `booksAddOwner` of `wiring/*.ts`, each `addOwner(createXAddFinder(…), createXAddCreator(…))`) is the watchlist's plus the comics' and the books' when they are wired.
The opener is passed to the watchlist's "+" (`addTitle()`), the comics' "+" (`addTitle("comic")`), the books' "+" (`addTitle("book")`) and the command
"Add title" (`registerHoardView`, with `kindOfTab` of the open tab). The first owner that lists a kind owns it.

```mermaid
sequenceDiagram
    actor U as User
    participant W as AddWizardModal
    participant P as AddOwner (finder + creator)
    participant G as Gateway
    participant Wr as EntryWriter
    participant R as RefreshService
    U->>W: types (600 ms debounce) or Enter
    W->>P: resolveUrl(query) on every owner
    alt an owner owns the link
        P->>G: resolveLink(link)
        G-->>P: details
        P-->>W: ShownHit (details in its payload) or { message }
        W->>P: hit.open(host, ctx)
    else plain text
        P-->>W: null
        W->>P: search(kind, query) per kind
        P->>G: search
        G-->>P: hits, skipped
        P-->>W: ShownSearch (hits, note)
        U->>W: picks a hit, or "by hand"
        W->>P: hit.open(host, ctx) | handForm(host, ctx)
        P->>G: details(ids of the hit)
    end
    U->>P: submit (duplicate name asks once)
    P->>Wr: create(newEntry / newComic)
    Wr-->>P: id
    P->>R: adopt(id, fetched)
    P-->>W: done({ kind, id })
    W->>W: close, onAdded → detail view of the owner
```

## Step 1: query

- `runQuery` trims, bumps `generation` (every answer is dropped when its number is no longer current; `onClose`
  bumps it too) and, for a non-empty query, first asks every owner's `resolveUrl`. Typing is debounced by
  `DEBOUNCE_MS` = 600; Enter runs at once.
- **Link pasting.** `resolveUrl` must answer `null` without a request for text that is not its link. The watchlist
  reads IMDb links and bare `tt…` ids, TMDB, MyAnimeList anime and AniList anime links (`parseTitleLink`); the comics
  read MyAnimeList manga, AniList manga, Comic Vine volume (`4050-<id>`) and Wikidata links (`parseComicLink`).
  The books read an Open Library work link or an ISBN-10/13 with a valid check digit (`parseBookLink`); an edition link (`/books/OL…M`) answers `{ message }` with a hint to paste the work link. A resolved link opens step 2 directly. A link that cannot be resolved answers `{ message }` (no key, not found,
  failed, AniList manga without a MyAnimeList id), shown in the status line; such a link is never searched as text.
  A throwing resolver is shown through `apiErrorMessage`.
- **Search.** Each kind is searched by its owner in parallel; a section shows loading, its hits, or its own error.
  The watchlist asks the first source of the ranking that answers; the comics ask all sources at once (see
  [source refresh](source-refresh.md) and [data-sources.md](../data-sources.md)). `AddSearch.note` names skipped
  sources and goes to the status line; "No matches." appears once every section answered empty without an error.
- **Already in library.** The finder sets `AddHit.inLibrary`: by source id, else by exact normalised title
  (`isInLibrary`, `comicInLibrary`; for books `bookInLibrary`: source key, else the note's ISBN among the hit's, else title), each within its own owner. The card is marked; step 2 shows a hint. It does
  not block adding.

## Step 2: form

`openFormWith` hides the search step and mounts the owner's form with `ctx` (`kind`, `query`, `back`, `done`): `hit.open(host, ctx)` for a hit, `owner.handForm(host, ctx)` by hand.
Only one form at a time; opening one while a link lookup runs drops the lookup. The dialog keeps no state about a hit: whatever the form needs (the hit, a resolved link's answer) is in the payload the creator gets back.

- **Watchlist.** The payload is the `MediaHit` with its source ids, so `gateway.details(kind, ids)` needs
  no lookup table; a resolved link's payload carries the details it already fetched, so no second request. `mountHitForm` falls back to what the hit
  carries when details are not found or fail. `AddForm` prefills name, episode total, runtime, release date and
  `url`; ids, cover and seasons go into the draft unseen. The source's seasons are taken only while the episodes
  field still shows their total; otherwise a count above 0 becomes one "Season 1".
- **Comics.** The payload is the hit and, for a resolved link, the sources' answer. `hitDraft` builds the
  form's start values from the composed answer, else from the hit; the Category comes from the source kind through
  the setting `sourceKindCategories`. `withoutSourceAuthor` leaves the author out of the note while it still equals
  the source's. By hand: `blankDraft(query)`.
- **Books.** The payload is the hit and, for a resolved link, the answer it already fetched. The search asks Open Library only and shows a failure as Open Library's own. `hitDraft` builds the form's start values from the answer, else from the hit (authors, cover, link, page total; the ISBN only when exactly one is known); `withoutSourceAuthor` leaves the author out of the note while it still equals the source's. By hand: `blankDraft(query)`.
- **Duplicate guard.** `submitSection` (`design-system/FormShell.ts`) gives the form a `DuplicateGuard`: when
  `writer.nameTaken(name)` is true the first submit shows a warning with Continue/Cancel; a second submit or
  Continue goes through; a changed name withdraws it. The watchlist form also refuses a missing type or name.

## Write and after

`saver` in each creator (comics and books: `readingAdd`, the watchlist: its own) runs `saveFetched` over `writer.create(newEntry(draft, settings, now))`, `create(newComic(draft, now))` or `create(newBook(draft, now))`.
`EntryWriter.create` picks a free note path, registers the note in the reader's index before the file exists and
writes frontmatter plus an empty `## Notes` section; on failure it notifies and returns `null`, and the form stays
open. On success: notice "added", then `refresh.adopt(id, fetched)` puts the fetched answer into the device cache
(with seasons in it, the season checks count as done for 30 days) without another request (a failure there is only logged), then `ctx.done({ kind, id })` closes the dialog and
`onAdded` opens the detail view of the owner of that kind.

Defaults of a new entry are in `watchlist/domain/newEntry.ts` (`<Type>/<safe name>`, Plan to watch) and
`comics/domain/newComic.ts` (`Comics/<safe name>`) and `books/domain/newBook.ts` (`Books/<safe name>`, Plan to read). Note writing itself: [edit-and-write](edit-and-write.md),
[shared-entries](../modules/shared-entries.md); format: [note-format.md](../note-format.md).

The collection dialog of a film adds missing parts through `watchlist/ui/collectionAdd.ts`, not through this
dialog; it also ends in `refresh.adopt`.

## Where to change what

- A new kind or owner: add to `AddKind` and `ADD_KINDS`, write a finder (`kinds`, `search`, optional `resolveUrl`; its hits carry the payload the form needs) and a creator
  (`hitForm`, `handForm`) typed with the same payload `P`, build `addOwner(finder, creator)` in the owner's `src/app/wiring/<owner>.ts`, add it to `addOwners` in `compose.ts`,
  add the `add.wizard.kind.*` texts. An export change goes through the exports review (see `CLAUDE.md`).
- A new link pattern: `watchlist/domain/titleLink.ts`, `comics/domain/comicLink.ts` or `books/domain/bookLink.ts` plus `resolveLink` in the gateway.
- Form fields: the owner's form; see [watchlist](../modules/watchlist.md), [comics](../modules/comics.md), [books](../modules/books.md),
  [design system](../modules/design-system.md).
