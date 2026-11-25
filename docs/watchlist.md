# Watchlist

The `watchlist` module owns `Movie`, `Series` and `Anime`. This page holds the decisions that the code cannot explain.

## Careful writing

The note is the user's record (see `values.md`), so a write changes as little as possible: only what the edit changed. A view that shows an old state must not overwrite what changed elsewhere in the meantime, and whatever the plugin could not read survives a write. A write that fails is never silent.

## Status

- **Status is the user's.** Set by hand, it is independent of the episodes: completing an entry does not tick episodes. Completion driven by episodes is a setting and acts only when an episode changes.
- **"To be released" is set once**, when a future release date is entered. After that the plugin never re-evaluates it; the user changes status and date as they like, and the plugin does not interfere. There is no release tracking beyond this.
