# Watchlist

The `watchlist` module owns `Movie`, `Series` and `Anime`. This page holds the decisions that the code cannot explain.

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
- A cover is filled when empty; "refresh all titles" fills empty covers only.
