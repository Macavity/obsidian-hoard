# Note format

Entries are stored in one folder per Type under the root folder (default `Hoard/`). The Type of an entry is its folder, not a property it is read from. `Category` is a multi-value property and has no effect on the path.

`Seasons` and `Volumes` are lists of nested objects, each with its own progress and release date. Seasons of one series are often released years apart, and one release state per entry cannot express that. The cost: Obsidian's property editor shows them read-only.

## Note and cache

The note holds the user's values, the device cache holds API data (see `watchlist.md`). Besides the base properties, a note may carry `Category`, the source ids `IMDb ID`, `TMDB ID` and `MAL ID`, the overrides `Director`, `Cast`, `Studio`, `Trailer` and `Community Rating`, and the hand-added names `Added Director` and `Added Cast`.

Three more are written by use, not by the sources:

- `Favorite` (`true`, absent otherwise) and `Date Favorited` are written when the favourite is toggled and removed when it is taken off. Toggling does not stamp `Date Modified`.
- `Last Watched` is written when a tick is added, a film is marked watched or an entry becomes Completed. Taking a tick back does not touch it.

## Principles

- **Notes hold plain, stable values.** Dates are always `YYYY-MM-DD`, and status and priority are stored as written, never translated. Display settings and the UI language change only what is shown.
- **Derived values are written for Bases, never read back.** Progress and totals follow from the seasons.
- **Reading is tolerant and never writes.** A missing or unreadable value costs only its own field. Nothing is re-evaluated or repaired on read.
- **What the plugin does not understand stays in the note.**
