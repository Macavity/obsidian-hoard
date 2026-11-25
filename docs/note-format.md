# Note format

Entries are stored in one folder per Type under the root folder (default `Hoard/`): `Movie/`, `Series/`, `Anime/` for the watchlist. The Type of an entry is its folder, not a property it is read from. A folder is created when the first entry of that Type is written, or at start when the setting "create folders automatically" is on. `Category` is a multi-value property and has no effect on the path.

`Seasons` and `Volumes` are lists of nested objects, each with its own progress and release date. Seasons of one series are often released years apart, and one release state per entry cannot express that. The cost: Obsidian's property editor shows them read-only.

## Watchlist properties

A new note gets its properties in this order (`entryToProps` in `src/modules/watchlist/domain/entryProps.ts`):

| Property | Present | Value |
|---|---|---|
| `Name` | always | display name; a missing one falls back to the file name |
| `Type` | always | `Movie`, `Series` or `Anime`; written for Bases, read from the folder |
| `Status` | always | English value; default `Plan to watch` |
| `Priority` | only with a value | one of the user's priorities |
| `Rating` | always | stars, `0` for none, halves when half stars are on |
| `Progress` | always | derived percent |
| `Total Episodes` | always for series and anime | derived |
| `Runtime` | always | minutes per film or per episode |
| `Date Started`, `Date Finished` | always | `YYYY-MM-DD`, empty as `null` |
| `Date Added`, `Date Modified` | always | `YYYY-MM-DD` |
| `Release Date` | only with a value | the entry's own release date |
| `Cover` | only with a value | image address; loaded only when it is `http(s)://` |
| `URL` | only with a value | shown as a link only when it is `http(s)://` (`isWebAddress`) |
| `Seasons` | only with a value, series and anime | list of season objects |

Dates in notes are always `YYYY-MM-DD`; the date format setting changes only display and input. Stored values (status, priority) are always the English or user-written text, never a translation; the UI translates the fixed vocabulary on display.

A season object holds `Name`, `Episodes`, then `Watched`, `Skipped` and `Release Date` only with a value. `Watched` and `Skipped` are range texts such as `"1-3, 7"`. No episode number or count above `MAX_EPISODE` (10 000) is read; the forms expand a typed range only up to that limit, and their number fields take no negative value. A season whose release date lies in the future does not count.

`Progress` and `Total Episodes` are derived from the seasons on every write and never read back as input. Counting episodes are those of released seasons minus the skipped ones; progress, statistics and auto-completion use that number. A series note without `Seasons` but with `Total Episodes` reads as one implied "Season 1".

## Reading rules

- Reading never throws and never writes. A missing or unreadable value costs only its own field, which gets its default. A note with invalid YAML gets no card.
- `Status` is read as stored, also a value outside the vocabulary; it is never re-evaluated on read (a passed release date leaves "To be released" in place).
- A season element without name or count is dropped. A count above the limit or a skip beyond its season makes the whole list unreadable; it is then left untouched on write until an edit of the seasons replaces it.
- Properties the plugin does not know stay in the note. Watched numbers beyond a season's episode count stay too; they just do not count.

A film's save never touches `Seasons`: a series turned into a film keeps them in the note, unread.
