# Note format

Entries are stored in one folder per Type under the root folder (default `Hoard/`): `Movie/`, `Series/`, `Anime/` and `Comics/`. The Type of an entry is its folder, not a property it is read from. `Category` is a multi-value property and has no effect on the path.

`Seasons` and `Volumes` are lists of nested objects, each with its own progress and release date. Seasons of one series are often released years apart, and one release state per entry cannot express that. The cost: Obsidian's property editor shows them read-only.

## Note and cache

The note holds the user's values, the device cache holds API data (see `watchlist.md`). Besides the base properties, a note may carry `Category`, the source ids `IMDb ID`, `TMDB ID` and `MAL ID`, the overrides `Director`, `Cast`, `Studio`, `Trailer` and `Community Rating`, and the hand-added names `Added Director` and `Added Cast`.

Three more are written by use, not by the sources:

- `Favorite` (`true`, absent otherwise) and `Date Favorited` are written when the favourite is toggled and removed when it is taken off. Toggling does not stamp `Date Modified`.
- `Last Watched` is written when a tick is added, a film is marked watched or an entry becomes Completed. Taking a tick back does not touch it.

## Comics

A comic note is in `Comics/`, whatever its origin. Properties: the base ones (`Name`, `Status`, `Rating`, `Date Started`, `Date Finished`, `Date Added`, `Date Modified`, `Release Date`, `Cover`, `URL`, `Category`, `Favorite`, `Date Favorited`), plus:

- `Author`: a list, only what the user wrote. The author of a source stays in the device cache; a refresh never writes it to the note.
- `MAL ID`, `Comic Vine ID`, `Wikidata ID`: source ids.
- `Chapters Read`, `Total Chapters`: chapter counter; a total of 0 or none is unknown.
- `Volumes`: list of `{Name, Read, Release Date}`.
- `Last Read`: ISO timestamp, written when chapters read rise, a volume is newly ticked or the entry becomes Completed. Taking back does not touch it.
- No priority. A `Priority` already in the note stays as a foreign property.

**Chapters or volumes.** The mode is whether the note has `Volumes`; there is no property for it. When a note has `Volumes` and a chapter counter, the volumes win and the chapter counter stays untouched in the note. Status is stored as written (`Reading`, `Plan to read`, `Completed`, `To be released`, `Dropped`, or anything else the user typed).

## Principles

- **Notes hold plain, stable values.** Dates are always `YYYY-MM-DD`, and status and priority are stored as written, never translated. Display settings and the UI language change only what is shown.
- **Hoard stores no calculated values.** Progress and totals follow from the seasons, or from the chapters or volumes of a comic, and are computed when a title is shown. A stored copy goes stale (hand edits, migration, a release date that passes), the display computes anyway and Hoard's own base does not use them; a stale value is worse than none.
- **Reading is tolerant and never writes.** A missing or unreadable value costs only its own field. Nothing is re-evaluated or repaired on read.
- **What the plugin does not understand stays in the note.**
