---
type: Decision
title: Comics decisions
description: Why the comics behave as they do: one type, chapters or volumes, what a source may change, what was left out.
source:
  - src/modules/comics/domain/progress.ts
  - src/modules/comics/domain/comicEdit.ts
  - src/modules/comics/domain/volumes.ts
  - src/modules/comics/domain/sourceMerge.ts
  - src/modules/comics/domain/sourceKey.ts
  - src/modules/comics/domain/hitDraft.ts
  - src/modules/comics/services/ComicGateway.ts
  - src/modules/comics/services/ComicRefreshService.ts
  - src/modules/comics/ui/comicsAddFinder.ts
  - src/modules/comics/ui/comicsAddCreator.ts
  - src/app/wiring/addDialog.ts
source_commit: f99f1aa6787879068fcb2cfd8d61796ffed30287
---

# Comics

The `comics` module owns `Comic`, stored in `Comics/`. This page holds the decisions the code cannot explain; how the module is built is in [modules/comics.md](modules/comics.md). Writing, shelves and bulk runs use the same shared machinery as the watchlist ([modules/shared-entries.md](modules/shared-entries.md), [modules/shared-listing.md](modules/shared-listing.md), [watchlist.md](watchlist.md)).

## One Type, the source follows the id

- **Manga, manhwa, manhua, western comics and webtoons are one Type, `Comic`**, in one folder. What a work is called is the Category, freely set. The source of its data is decided by the ids the entry has (`MAL ID`, `Comic Vine ID`, `Wikidata ID`, or an id its `URL` points at); an entry may have several, and every one is asked (`ComicGateway.details`).
- **No automatic Category beyond the add dialog.** The source kind prefills the Category of a new comic through the settings' mapping (`categoryForKind`); no refresh touches the Category later.

## Chapters or volumes

- **Per entry, one of the two.** Online readers only know chapters, so chapters are the default (`blankDraft`, also for a hit); nothing converts between the two, because there is no honest conversion.
- **The mode is whether the note has `Volumes`** (`trackingMode`). A property of its own could contradict the list.
- **Volumes win.** A note with volumes and a chapter counter counts its volumes; the chapter counter stays in the note, untouched.
- **Switching to volumes** (edit form) creates `Volume 1…N`, at least one, and keeps the chapter counter. **Switching to chapters asks first** and removes the volumes with their read marks; a no changes nothing.
- **Removing the last volume switches back to chapters**, with the chapter counter as it was left; the detail view swaps the grid for the counter.
- **A volume with a future release date counts neither towards the total nor the progress**; its cell cannot be ticked, and "all" skips it.
- **Structural volume edits do not trigger completion.** Adding, removing, renaming or re-dating a volume (`volumes.ts`) changes no status; only a tick, "all" or "none" runs the same rule as a chapter click.
- **The edit form applies only the fields the user changed** since it opened (`changedOnly`), so a source refresh or a sync that lands meanwhile is kept.
- **An unknown total (0) shows no percentage and no bar and never completes** the comic by itself.
- **No automatic switch to `Reading`**, no automatic start date. A comic that is `Completed` and falls below its total becomes `Reading` again with an empty finish date, also with auto-complete switched off.
- **`To be released` is set by a future release date only**, never picked by hand; a date that passes or is cleared changes no status (`withReleaseDate`). In an edit it applies only when the release date itself changed.

## Sources

- **Totals of running series update on an explicit refresh or when opening the detail view after 30 days.** A found `details` answer holds 30 days in the device cache (`okHolds`); opening the detail view fetches only what is due: never asked, a failed or partial answer after an hour, a miss after seven days, a found answer after 30 days. A refresh (opening the detail view or explicit) only raises `Total Chapters` and, in volume mode, adds volumes up to the source's count, a deleted `Volume n` back in its place first, the rest numbered after the note's highest; it never lowers, empties or removes (`adoptSource`). A set cover is replaced only by the card's "Refresh cover".
- **A deliberate deviation is kept by `Totals Locked`.** With the lock no source changes the volumes or `Total Chapters`, also when empty, and the totals are not asked for (no totals gap either); cover and details still come. Hoard sets it itself where the user visibly deviates: adding from a hit with fewer volumes or a lower chapter total than the sources' answer, lowering the chapter total in the edit form, removing a volume while at least one stays (removing the last switches to chapters and locks nothing; a notice says the volumes are now kept). The forms' toggle switches on live and can be switched off; the detail view has a lock button at the volumes or the chapter counter. A deviation typed into the note by hand is not detected.
- **Missing totals are shown, and asked again after 30 days.** A comic with a source id and neither volumes nor a chapter total (`hasTotals`) or without a cover shows a gap: ⚠ when asking again may help, ⓘ when it needs another source (a Comic Vine key or id, or the user's hand; a running series often has no total at the source, which stays "unknown" until set by hand). Icons and dialog as on the watchlist ([watchlist.md](watchlist.md)); "Fetch missing source data" and the dialog's "Fetch again" walk the fillable ones. The `details` answer and the `totals` check hold 30 days (`okHolds`), then opening the detail view asks again.
- **A background fetch for a missing cover leaves totals and volumes alone**: it writes the cover, and source ids derived from the `URL` as properties.
- **Adding from a hit writes the note as the form saved it.** The form starts from the sources' answer; a lower total, another volume count or an emptied field is the user's choice, and the answer goes to the cache only (`ComicRefreshService.adopt`).
- **The source's author lives in the cache, the note holds only what the user wrote.** The shown author is the note's, else the cache's (`shownAuthor`). The add form shows the source's author but saves it only when the user changed the list (`withoutSourceAuthor`); no refresh writes an author, so a correction cannot be overwritten.
- **The cache key of a manga is `mal-manga:<id>`, never `mal:`.** MyAnimeList numbers manga and anime separately, so the same number is a different work. The comics have their own cache (`comicSources`), keyed by the entry's first key in ranking order.
- **"Already in library" is checked inside the comics only**: by source key, else by exact normalised title, never fuzzy, so a sequel is not taken for its predecessor.
- **Hits are not merged by title.** Two sources may list the same series, and titles do not identify one. The one rule: a Wikidata hit whose Comic Vine id is that of a Comic Vine hit of the same search is dropped.
- **No title search for an entry without an id.** Source data is fetched only with a source id or a link that yields one ("No guessing", [data-sources.md](data-sources.md)); such a comic is tracked by hand.

Sequence and retry states: [flows/source-refresh.md](flows/source-refresh.md); clients and pacing: [modules/shared-api.md](modules/shared-api.md).

## Adding

- **One add dialog for both tabs** ([flows/add-title.md](flows/add-title.md)). Opened from the comics tab, the comic section is on top; otherwise the order is anime, series, movie, comic. After adding, the detail view of the new entry opens.
- **Comic Vine without a key is named, not hidden:** the search runs with the other sources and says which gave no results; a pasted Comic Vine link says a key is needed.
- **An AniList link is resolved to its MyAnimeList id**; an AniList manga without one cannot be added from the link and says so.

## Platform

- **`Platform` is a list per comic**, picked from the **read platforms** of the settings (Kindle, Webtoon, Print, own ones); a value outside them stays and shows neutral. Filter, search, detail pills and the rules are those of the watchlist: [watchlist.md](watchlist.md#platform), storage in [note-format.md](note-format.md).

## History

- **History is kept per comic** in `History` (chapters or volumes read, status, rating), shown newest first in the detail view; format and merge in [note-format.md](note-format.md). "Recently read" still comes from `Last Read`.

## Not built, on purpose

- Priority (a foreign `Priority` in a note is kept), chapters per volume, a "Recommended" shelf, and the hint banner with its switch.
