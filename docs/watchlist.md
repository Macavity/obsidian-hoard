# Watchlist

The `watchlist` module owns `Movie`, `Series` and `Anime`. This page holds the decisions that the code cannot explain. The Hoard view has two tabs, Watchlist and Comics; the list machinery both use is shared (see `module-cut.md`), and the decisions below on library, bulk runs and careful writing hold for both. Comic-specific ones are in `comics.md`.

## Careful writing

The note is the user's record (see `values.md`), so a write changes as little as possible: only what the edit changed. A view that shows an old state must not overwrite what changed elsewhere in the meantime, and whatever the plugin could not read survives a write. A write that fails is never silent.

## Status

- **Status is the user's.** Set by hand, it is independent of the episodes: completing an entry does not tick episodes. Completion driven by episodes is a setting and acts only when an episode changes.
- **"To be released" is set once**, when a future release date is entered. After that the plugin never re-evaluates it; the user changes status and date as they like, and the plugin does not interfere. There is no release tracking beyond this.

## Source data

- **The note holds the user's values, the device cache holds API data.** Director, cast, studio, ratings and trailer live in the cache, keyed by the source id (`mal:`, `imdb:` or `tmdb:`), not by the note path, so renaming a note needs no bookkeeping. The cache is not synced.
- **Shown value:** the override from the note, else the cache; the hand-added names come after, without duplicates. A refresh never overwrites what the user wrote in the note.
- **What the sources write to the note:** cover, source ids and seasons, because progress and cards hang on them. They are written without stamping `Date Modified`, as they are not the user's edit. Everything else from the sources stays in the cache.
- **Seasons are merged additively:** missing seasons are added, counts only raised, empty release dates filled; watched and skipped episodes are never touched.
- **Missing seasons are fetched on open:** nothing is requested when the plugin starts. A series or anime with a source id and no seasons gets them when its detail view opens, like the other details that are due. Many titles at once are filled by "Fetch missing totals" (settings, Maintenance), which also covers comics without a chapter total and volumes, or by "Refresh all titles" (settings, Sources).
- A cover is filled when empty; "refresh all titles" fills empty covers only.

## Library

- **There is no watch history.** "Recently watched" comes from `Last Watched`, falling back to `Date Finished`; an entry with neither is not on it.
- **The "Recently …" strips take the ten newest of the whole library first**, and search and filter narrow them afterwards. A search therefore never pulls older titles into a strip.
- **By type, By status and By Category exclude each other.** With all three off there is one flat grid of all titles.
- **UI state stays on the device:** view, filters, sorting, shelf layout and the one saved filter preset. The search is never stored.
- **A click on a credit searches that field** (director, cast or studio) with the exact name.
- **A list row opens the detail view.** There is no inline editing in the list.
- **Bulk status goes through the same rules as a single change**, including completion and `Last Watched`.
- **The selection survives search and filter.** A warning line over the view counts the selected titles they hide, and the delete question names them too.
- **A bulk run reports once.** Bulk status, bulk delete and "Rewrite all note properties" (which, like "Refresh all titles", runs over the watchlist and the comics together) show no notice per failed note; the result notice counts the failures and names the first five notes.
- **"Rewrite all note properties"** keeps what it could not read, foreign properties and the body, and does not stamp `Date Modified`.
