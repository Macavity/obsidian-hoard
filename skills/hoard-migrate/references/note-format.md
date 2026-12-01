# Hoard note format

How Hoard stores its entries. Read this before writing any note. Every rule here is what the plugin itself reads; a single value it cannot read costs only its own field (it falls back to the default of that field), but a wrong value shows up wrong in the user's vault, so follow the forms below exactly. Frontmatter that is not valid YAML costs the whole note: Hoard then does not see the entry at all, and shows no error.

## Folders and types

- Hoard keeps everything under one root folder in the vault. The default root is `Hoard`. The root is the folder that holds the base file (normally `Hoard.base`) whose `hoard:` block exists (see "Base file"). If the vault already has such a base, use its folder as root; otherwise use `Hoard` (or the vault root itself, only if the user asks for it).
- There are exactly five types and five folders directly below the root: `Movie`, `Series`, `Anime` (together the watchlist entries), `Comics` and `Books`. The folder name is the type, case-sensitive, and the folder alone decides it: a note in `Comics/` is a comic, a note in `Books/` is a book, a note in the other three is a watchlist entry. For `Movie`, `Series` and `Anime` the type comes from the folder, never from the `Type` property; still write `Type` with the same value. A comic note and a book note have no `Type` property.
- `Comics` holds manga, manhwa, manhua, western comics and webtoons alike: they are one type. What a work is (manga, manhwa, ...) is only its `Category`. The comic format is described in "Comic properties" and the sections after it; everything between "Properties" and "Comic properties" is for the watchlist entries.
- `Books` holds novels, non-fiction and every other book that is not a comic; a book counts pages. The book format is described in "Book properties" and the sections after it. A light novel is a book; its manga adaptation is a comic.
- One note per entry: `<root>/<Type>/<Name>.md`. Notes deeper than one level (`Movie/Sub/x.md`), notes outside the five folders and non-`.md` files are not entries and are ignored.
- The entry id is the note path below the root without `.md`, for example `Series/Dark`. Entries are identified by this path; renaming or moving a note changes its id.
- The file name is the `Name` with these characters replaced by `-`: `*` `"` `\` `/` `<` `>` `:` `|` `?`. Leading dots also become `-`. A name that is a Windows device name (`CON`, `PRN`, `AUX`, `NUL`, `COM1`-`COM9`, `LPT1`-`LPT9`, any case) gets a trailing `-`. If the file exists, the plugin appends ` 2`, ` 3`, and so on (`Dark 2.md`). Do the same; never overwrite an existing note without the user's say.
- If `Name` is missing the file name (without `.md`) is the name. A note without any frontmatter property is not an entry.
- A note has YAML frontmatter followed by a body. The body of a new note is a `## Notes` heading with free text below it; that text belongs to the user. Everything the plugin does not understand (other properties, other sections) is kept untouched, so extra properties from the source plugin may stay in the note.

## Properties

The frontmatter keys of a watchlist entry (`Movie`, `Series`, `Anime`); comics and books have their own tables under "Comic properties" and "Book properties". Names are case-sensitive and contain spaces exactly as shown. "Written by" says who normally writes the value: `user` (the entry's own data, the agent fills it from the source), `plugin` (the plugin writes it while the user works; the agent writes it only when the source has the data).

Types: text is a YAML string (a bare number is read as its text). Write every free text value in double quotes, with `\"` and `\\` escaped inside (`Name: "Star Wars: Episode IV"`), also inside lists and season names; this covers names, people, categories, links and anything else taken from the source. The fixed words (type, status), dates, timestamps and ids may stay bare as in the examples. Titles and names routinely hold `:`, `#`, quotes or a leading `[`, and one unquoted value of that kind breaks the frontmatter of the whole note. Date is the text `YYYY-MM-DD`. Timestamp is a UTC ISO text such as `2025-03-01T09:00:00.000Z`. Empty dates are written as an empty value (`Date Started:`) or left out; both read as none. A list is a YAML list of non-blank texts; a single text is read as a list of one.

| Name | Value | Written by |
|---|---|---|
| `Name` | Text. The title. Falls back to the file name. | user |
| `Type` | `Movie`, `Series` or `Anime`, equal to the folder. | user |
| `Status` | One of the five watchlist status values (see "Status values"). Missing reads as `Plan to watch`. | user |
| `Priority` | Text, normally `Low`, `Medium` or `High` (the user may define other names in settings). Leave out when there is none. Completed entries have no priority. | user |
| `Rating` | Number from 0 to 5 in the UI (0 = unrated); whole stars, halves only when the user enabled half stars. Written always, `0` when unrated. | user |
| `Favorite` | Boolean `true`. Written only when favourite; any other value reads as not favourite. | plugin |
| `Date Favorited` | Timestamp. Only together with `Favorite: true`. | plugin |
| `Runtime` | Number, minutes per episode (series, anime) or of the film. `0` when unknown. | user |
| `Date Started` | Date or empty. | user |
| `Date Finished` | Date or empty. | user |
| `Date Added` | Timestamp. When the entry was added; for a migration use the source's creation date if known, else now. | user |
| `Date Modified` | Timestamp. Set to now when you write the note. | user |
| `Last Watched` | Timestamp of the last episode ticked or film watched. Only when known. | plugin |
| `History` | List of text lines, one per day and action: `YYYY-MM-DD HH:mm · action · detail`. Written by the plugin for the user's own changes; do not write it in a migration. Existing lines are kept. | plugin |
| `Release Date` | Date of the first release. Leave out when unknown. A future date does not change the status by itself: set `Status` to `To be released` together with it (see "Status values"). | user |
| `URL` | Text. Link to the title's page (any site). | user |
| `Cover` | Text. Image URL of the poster. | user |
| `Category` | List of texts (genres or the user's own tags). No effect on the path. | user |
| `Platform` | List of texts: where the user watches it. The names should be among `watchPlatforms` of the base file; other values are kept and shown. Leave out when empty. No effect on the path. | user |
| `IMDb ID` | Text, like `tt0903747`. | user |
| `TMDB ID` | Whole number above 0, as a number or as digits. | user |
| `MAL ID` | Whole number above 0 (MyAnimeList id), as a number or as digits. | user |
| `Director` | List of texts. An override: replaces the directors the plugin fetches. Write only names the source gave and the user wants to pin. | user |
| `Cast` | List of texts. Override of the fetched cast; same rule. | user |
| `Studio` | List of texts. Override of the fetched studio. | user |
| `Trailer` | Text, a link. Override of the fetched trailer. | user |
| `Community Rating` | Number, 0 = none. Override of the fetched rating, shown as written. Leave it out in a migration: Hoard fetches community ratings itself, and a number on another scale would replace them. | user |
| `Added Director` | List of texts, names added by hand; shown after the fetched ones. | user |
| `Added Cast` | List of texts, names added by hand. | user |
| `Seasons` | List of season objects (see "Seasons"). Series and anime only; ignored for a movie. | user |
| `Seasons Locked` | `true` or left out. The user keeps the seasons as they are: no source refresh changes their list or episode counts. Series and anime only. Write it only when the user deliberately deviates from the source (merged or dropped seasons). | user |

Notes:

- For a note the plugin writes, the order is: `Name`, `Type`, `Status`, `Priority`, `Rating`, `Favorite`, `Date Favorited`, `Runtime`, `Date Started`, `Date Finished`, `Date Added`, `Date Modified`, `Last Watched`, `Release Date`, `Cover`, `URL`, `Category`, `Platform`, the ids, the overrides, `Seasons`, `Seasons Locked`, `History`. The order is cosmetic; follow it anyway. Optional values without data are left out, not written empty.
- `Name`, `Type`, `Status`, `Rating`, `Runtime`, `Date Added` and `Date Modified` are always present in a note the plugin writes.
- The user's own properties from the source plugin may stay as extra keys. The plugin keeps them.
- Anything with a lookup source (cover, cast, director, trailer, ratings) is fetched by the plugin from `IMDb ID`, `TMDB ID` or `MAL ID`; the overrides above only exist for values the user chose by hand. Do not copy fetched data into the override fields just because the source note has it, unless it clearly was hand-written.

## Seasons

Series and anime keep their episodes in the `Seasons` list; each element is an object. Seasons are 1-based, episode numbers are 1-based and internal to their season (never a running number across seasons).

| Field | Value |
|---|---|
| `Name` | Text, required. For example `Season 1`, `Specials`, `Part 2`. |
| `Episodes` | Whole number from 0, required. The count of episodes of the season. At most 10000. |
| `Watched` | Range text of watched episode numbers (grammar below). Leave out when none. |
| `Skipped` | Range text of episodes the user skips (fillers, not wanted). They are not counted for progress. Leave out when none. Must not name an episode above `Episodes`. |
| `Release Date` | Date. Leave out when released or unknown. A future date keeps the season out of every count (shows as upcoming). |
| `MAL ID` | Whole number above 0, anime only: the MyAnimeList id of the part this season is. Leave out when unknown. |

Rules:

- An element without `Name` or without a valid `Episodes` count is dropped on read. Seasons stay in the written order.
- A season with `Episodes` above 10000, or a `Skipped` number above its `Episodes`, makes the whole `Seasons` list unreadable (read as no seasons). Check this before writing.
- `Watched` numbers above `Episodes` are kept in the note but do not count. Do not write them on purpose.

Range text grammar:

- Entries are separated by commas, with optional spaces. Each entry is a number `n` or a range `a-b` with `a <= b`. Numbers are at least 1 and at most 10000.
- Examples: `1-6`, `1-4, 7`, `3`, `1-3, 5-8, 10`.
- The plugin writes it canonical: sorted, no duplicates, runs of consecutive numbers as `a-b`, entries joined with `, `. Write it the same way and always as a quoted YAML string (`Watched: "1-6"`).
- Strict reading: one unreadable entry (`1-x`), a backwards range (`5-3`) or a number above 10000 makes the whole text unreadable, and it then reads as no episodes. An empty text is no episodes.

Anime parts:

- One anime work is one note. Its parts (MyAnimeList entries of type TV or ONA, linked by sequel) are the seasons of that note, in chain order, named `Season 1` to `Season N`. The note's `MAL ID` is the first part's id; each season carries its own `MAL ID`.
- Films, OVAs and specials are not seasons; they stay their own notes.
- Hoard itself completes this: for a note whose MyAnimeList entry is the first TV or ONA part (it has no TV or ONA prequel), a refresh adds the later parts as seasons, matching existing seasons by their `MAL ID` first. Existing seasons and their `Watched` are never removed or lowered.

Fallback without a list: when the source has only an episode total and no season structure, write one season `Season 1` with `Episodes` set to that total, nothing watched. The user can split it into seasons later in the plugin. A series without a `Seasons` list has no seasons.

If the source only says "watched N episodes" without seasons and the episode total is known, write one season with `Episodes` from the total and `Watched: "1-N"`. If the total is unknown, write no season: a season of N episodes with all N watched reads as finished, and Hoard would then mark the entry `Completed`. Put the watched count before the user as an open point instead.

## Status values

For `Movie`, `Series` and `Anime`. Exactly five values, written as shown, case and spaces exact:

- `Watching`
- `Plan to watch`
- `Completed`
- `To be released`
- `Dropped`

Rules:

- Status is stored as written and is never re-evaluated on read. A text outside the five is read and kept as written but is not shown as a known status; map every source status to one of the five.
- `To be released` is only for entries whose `Release Date` is in the future. Never pick it for an entry whose date is past or unknown.
- `Completed` has no `Priority`; leave `Priority` out. A completed film has `Date Finished`; a completed series has every released, non-skipped episode in `Watched`.
- A future entry-level `Release Date` is what makes `To be released`; set both together.
- A film has no episodes. Its progress is 100 when `Completed`, else 0.

## Calculated values

Hoard stores no calculated values: progress and totals follow from `Seasons` (only released seasons count, a season with a future `Release Date` counts nowhere; `Skipped` episodes are not counted). Never write them.

- Which status follows from progress: the plugin sets `Completed` when the last counting episode is ticked (if the user enabled it) and reopens it to `Watching` when one is taken back. Write the status the user actually had.
- `Date Modified` is set by the plugin on its own edits; when you create or change a note, set it to now.
- Cached source data (posters fetched, cast and crew, ratings) is not in the notes. The plugin keeps it on the device, so nothing needs to be migrated for it.

## Comic properties

The frontmatter keys of a comic note in `Comics/`. The value forms and the quoting rules of "Properties" apply (text, date, timestamp, list). The same words "Written by" mean the same: `user`, `plugin`. A comic has no `Type`, no `Priority`, no `Seasons` and none of the watchlist-only fields; do not write them.

| Name | Value | Written by |
|---|---|---|
| `Name` | Text. The title. Falls back to the file name. | user |
| `Status` | One of the five comic status values (see "Comic status values"). Missing reads as `Plan to read`. | user |
| `Rating` | Number from 0 to 5 in the UI (0 = unrated); whole stars, halves only when the user enabled half stars. Written always, `0` when unrated. | user |
| `Favorite` | Boolean `true`. Written only when favourite; any other value reads as not favourite. | plugin |
| `Date Favorited` | Timestamp. Only together with `Favorite: true`. | plugin |
| `Chapters Read` | Whole number from 0, chapters read. The counter of the chapter mode. | user |
| `Total Chapters` | Whole number from 0; `0` or none = total unknown. | user |
| `Date Started` | Date or empty. | user |
| `Date Finished` | Date or empty. | user |
| `Date Added` | Timestamp. When the entry was added; for a migration use the source's creation date if known, else now. | user |
| `Date Modified` | Timestamp. Set to now when you write the note. | user |
| `Last Read` | Timestamp of the last chapter read, volume ticked or switch to `Completed`. Only when known. | plugin |
| `History` | List of text lines, one per day and action: `YYYY-MM-DD HH:mm · action · detail`. Written by the plugin for the user's own changes; do not write it in a migration. Existing lines are kept. | plugin |
| `Release Date` | Date of the first release. Leave out when unknown. A future date does not change the status by itself: set `Status` to `To be released` together with it. | user |
| `URL` | Text. Link to the comic's page (any site). | user |
| `Cover` | Text. Image URL of the cover. | user |
| `Category` | List of texts (what the work is, such as `Manga`, `Manhwa`, `Comic`, genres or the user's own tags). No effect on the path. | user |
| `Platform` | List of texts: where the user reads it. The names should be among `readPlatforms` of the base file; other values are kept and shown. Leave out when empty. No effect on the path. | user |
| `Author` | List of texts. Only names the user's own source data holds as the user's value; see the notes below. | user |
| `MAL ID` | Whole number above 0, the MyAnimeList id of the manga (not of an anime), as a number or as digits. | user |
| `Comic Vine ID` | Whole number above 0, as a number or as digits. Comic Vine shows its ids as `4050-12345`: write only the number after `4050-`, anything else is read as no id. | user |
| `Wikidata ID` | Text, a Wikidata item id like `Q1035139`. | user |
| `Volumes` | List of volume objects (see "Volumes"). Its presence switches the comic to volume mode. | user |
| `Totals Locked` | `true` or left out. The user keeps volumes and `Total Chapters` as they are: no source refresh changes them. Write it only when the user deliberately deviates from the source. | user |

Notes:

- For a note the plugin writes, the order is: `Name`, `Status`, `Rating`, `Favorite`, `Date Favorited`, the counters, `Date Started`, `Date Finished`, `Date Added`, `Date Modified`, `Last Read`, `Release Date`, `Cover`, `URL`, `Category`, `Platform`, `Author`, the ids, `Volumes`, `Totals Locked`, `History`. The order is cosmetic; follow it anyway. Optional values without data are left out, not written empty.
- `Name`, `Status`, `Rating`, the counters of the mode, `Date Added` and `Date Modified` are always present in a note the plugin writes.
- The mode is whether the note has `Volumes`; there is no property for it. Without `Volumes` the comic counts chapters (`Chapters Read` over `Total Chapters`). With at least one readable volume it counts volumes, and the volumes win: a chapter counter next to them stays in the note but is not counted. Nothing converts between the two. Pick the mode the source's data has, and never turn a chapter count into volumes or the other way round. Write `Volumes` when the source tracks single volumes, or when it only counts them ("5 of 12 volumes read") and the total is known: then write one volume per number, `Volume 1` to `Volume 12`, the first five with `Read: true`, and say in the mapping you propose that the read ones are taken to be the first. A volume count without a known total is not written; put it before the user as an open point.
- An unreadable `Volumes` value (not a list, or no element with a name) makes the comic read as chapter mode.
- Each source id names the work at one data source; a comic may have several. Write an id only when the source data holds it as an id of that kind (a MyAnimeList manga id, a Comic Vine volume id, a Wikidata item id); never guess an id from a title, and never put an anime id into `MAL ID` of a comic. The plugin also reads an id out of a MyAnimeList manga, Comic Vine or Wikidata link in `URL`, so an existing note may carry its id only there. The plugin fetches cover, total and the like from these ids.
- The author of a source is not written to the note: Hoard keeps it in its own cache and shows it from there. `Author` holds only what the user wrote themselves; write it only when the user's source data stores it as the user's own value on the entry, and leave it out otherwise.
- `Priority` does not exist for comics. A `Priority` already in a note is kept as a foreign property; do not write one.
- Extra properties from the source plugin may stay in the note, as for watchlist entries.

## Volumes

A comic in volume mode keeps its volumes in the `Volumes` list; each element is an object. Volumes stay in the written order.

| Field | Value |
|---|---|
| `Name` | Text, required. For example `Volume 1`, `Omnibus 2`. |
| `Read` | Boolean. Only `true` reads as read; anything else (including the text `"true"`) is unread. Write `true` or `false`. |
| `Release Date` | Date. Leave out when released or unknown. A future date keeps the volume out of every count and it cannot be read yet. |

Rules:

- An element without `Name` is dropped on read. The plugin names new volumes `Volume 1`, `Volume 2`, and so on; do the same when the source has no names.
- A volume has no chapters of its own and no number field; the order of the list is the order of the volumes.
- Write one object per volume of the source, also the unread ones. The total is the count of released volumes, so a missing unread volume makes the comic look more finished than it is.
- With no volume at all, write no `Volumes` key (an empty list is chapter mode, too).

## Comic status values

Exactly five values for a comic, written as shown, case and spaces exact. They differ from the watchlist ones in the first two:

- `Reading`
- `Plan to read`
- `Completed`
- `To be released`
- `Dropped`

Rules:

- Status is stored as written and never re-evaluated on read. A text outside the five is read and kept as written but is not shown as a known status; map every source status to one of the five. Do not use the watchlist words (`Watching`, `Plan to watch`) in a comic.
- `To be released` is only for comics whose `Release Date` is in the future; set both together. Never pick it for a date that is past or unknown.
- Hoard sets no `Reading` by itself and no start date: write the status and `Date Started` the user actually had.
- `Completed` needs no particular counters to be stored. Write the counters the source has and do not raise them to match the status. If the source says "completed" below its total, put that before the user as an open point: in Hoard such a comic reopens to `Reading` on its next tick change, and its `Date Finished` is emptied with it.
- An unknown total (`Total Chapters` 0 or none) shows no percentage and never completes by itself. If the source says "completed" without a total, write `Status: Completed` and the read count, and leave the total at `0`; do not invent a total.

## Comic calculated values

Hoard stores no calculated values: progress and totals follow from the chapters (`Chapters Read` over `Total Chapters`) or from the released volumes. Never write them.

- `Last Read` is written by the plugin when use changes the progress. In a migration write it only when the source has a real "last read" time.
- `Date Modified`: set to now when you create or change a note.
- Source data (cover, totals, authors fetched for the ids) is cached on the device, not in the notes.

## Book properties

The frontmatter keys of a book note in `Books/`. The value forms and the quoting rules of "Properties" apply (text, date, timestamp, list). The same words "Written by" mean the same: `user`, `plugin`. A book has no `Type`, no `Priority`, no `Runtime`, no `Seasons`, no `Volumes`, no chapter counters and none of the watchlist-only fields; do not write them.

| Name | Value | Written by |
|---|---|---|
| `Name` | Text. The title. Falls back to the file name. | user |
| `Status` | One of the five book status values (see "Book status values"). Missing reads as `Plan to read`. | user |
| `Rating` | Number from 0 to 5 in the UI (0 = unrated); whole stars, halves only when the user enabled half stars. Written always, `0` when unrated. | user |
| `Favorite` | Boolean `true`. Written only when favourite; any other value reads as not favourite. | plugin |
| `Date Favorited` | Timestamp. Only together with `Favorite: true`. | plugin |
| `Pages Read` | Whole number from 0, pages read. Written always. | user |
| `Total Pages` | Whole number from 0; `0` = total unknown. Written always. | user |
| `Date Started` | Date or empty. | user |
| `Date Finished` | Date or empty. | user |
| `Date Added` | Timestamp. When the entry was added; for a migration use the source's creation date if known, else now. | user |
| `Date Modified` | Timestamp. Set to now when you write the note. | user |
| `Last Read` | Timestamp of the last time the pages read rose or the book became `Completed`. Only when known. | plugin |
| `History` | List of text lines, one per day and action: `YYYY-MM-DD HH:mm · action · detail`. Written by the plugin for the user's own changes; do not write it in a migration. Existing lines are kept. | plugin |
| `Release Date` | Date of the first release, a full date only. Leave out when unknown (a year alone is not a date). A future date does not change the status by itself: set `Status` to `To be released` together with it. | user |
| `URL` | Text. Link to the book's page (any site). | user |
| `Cover` | Text. Image URL of the cover. | user |
| `Category` | List of texts (genres, what the work is, or the user's own tags). No effect on the path. | user |
| `Platform` | List of texts: where or in which format the user reads it (`Print`, `Kindle`, an ebook or audiobook app). The names should be among `readPlatforms` of the base file; other values are kept and shown. Leave out when empty. There is no separate format property. | user |
| `Author` | List of texts. Only names the user's own source data holds as the user's value; see the notes below. | user |
| `ISBN` | Text, an ISBN-10 or ISBN-13; see the notes below. | user |
| `Open Library ID` | Text, an Open Library work id like `OL45883W`; see the notes below. | user |
| `Totals Locked` | `true` or left out. The user keeps `Total Pages` as it is: no source refresh changes it, also while it is `0`. Write it only when the user deliberately deviates from the source. | user |

Notes:

- For a note the plugin writes, the order is: `Name`, `Status`, `Rating`, `Favorite`, `Date Favorited`, `Pages Read`, `Total Pages`, `Date Started`, `Date Finished`, `Date Added`, `Date Modified`, `Last Read`, `Release Date`, `Cover`, `URL`, `Category`, `Platform`, `Author`, `ISBN`, `Open Library ID`, `Totals Locked`, `History`. The order is cosmetic; follow it anyway. Optional values without data are left out, not written empty.
- `Name`, `Status`, `Rating`, `Pages Read`, `Total Pages`, `Date Added` and `Date Modified` are always present in a note the plugin writes.
- Progress is pages only: `Pages Read` over `Total Pages`. There is no chapter, word, percent or listening-time counter. A source that tracks a book in another unit gives no `Pages Read`; write `0` and put its progress before the user as an open point, never convert it with an assumed page size.
- `Pages Read` above a known `Total Pages` is cut down to the total the next time the user changes the pages in Hoard. Write the counters the source has; if they disagree, report it.
- `ISBN`: write the 10 or 13 characters only, as a quoted text (`ISBN: "9780441172719"`), without the word `ISBN`, hyphens or spaces. Hoard drops hyphens and spaces and turns a lowercase `x` into `X` when it reads the note, but nothing else: a prefix such as `ISBN ` stays, and a value that is not 10 or 13 such characters finds nothing. An ISBN-10 may end in `X`. An ISBN written as a bare YAML number reads as its digits, and a number with fewer than 10 digits gets back the leading zeros YAML dropped; quote it anyway. One ISBN per note, never a list (a list reads as no ISBN): an ISBN names one edition, so when the source lists several, take the one of the user's copy if the source says which, else the first, and say in the mapping which you take.
- `Open Library ID`: only a work id, exactly `OL`, digits and an uppercase `W` (`OL45883W`). Strip a path or link around it (`/works/OL45883W` becomes `OL45883W`). An edition id (`OL…M`), an author id (`OL…A`) or anything else is not a work id: Hoard keeps such a value but fetches nothing by it, so do not write it there. The plugin also reads a work id out of an Open Library work link in `URL` (`https://openlibrary.org/works/OL45883W`); an edition link (`/books/OL…M`) gives no id.
- A book without a work id but with an `ISBN` is resolved through the ISBN on the next refresh, and Hoard writes the work id and link it finds. So when the source has only an edition id and an ISBN, write the ISBN and leave `Open Library ID` out. Never guess an id from a title; ids of other sites (Google Books, Hardcover, Goodreads) have no property, at most a link in `URL`. A book with neither work id nor ISBN is tracked by hand.
- The author of a source is not written to the note: Hoard keeps it in its own cache and shows it from there. `Author` holds only what the user wrote themselves; write it only when the user's source data stores it as the user's own value on the entry, and leave it out otherwise.
- `Priority` does not exist for books. A `Priority` already in a note is kept as a foreign property; do not write one.
- Extra properties from the source plugin may stay in the note, as for watchlist entries.

## Book status values

Exactly five values for a book, the same as for a comic, written as shown, case and spaces exact:

- `Reading`
- `Plan to read`
- `Completed`
- `To be released`
- `Dropped`

Rules:

- Status is stored as written and never re-evaluated on read. A text outside the five is read and kept as written but is not shown as a known status; map every source status to one of the five. Do not use the watchlist words (`Watching`, `Plan to watch`) in a book. A source's "paused" or "on hold" has no counterpart: ask the user.
- `To be released` is only for books whose `Release Date` is in the future; set both together. Never pick it for a date that is past or unknown.
- Hoard sets no `Reading` by itself and no start date: write the status and `Date Started` the user actually had.
- `Completed` needs no particular counters to be stored. Write the counters the source has and do not raise them to match the status. If the source says "read" or "completed" below a known total, put that before the user as an open point: in Hoard such a book reopens to `Reading` on its next page change, and its `Date Finished` is emptied with it.
- An unknown total (`Total Pages: 0`) shows no percentage and never completes by itself. If the source says "completed" without a total, write `Status: Completed` and the pages read the source has, and leave the total at `0`; do not invent a total.

## Book calculated values

Hoard stores no calculated values: progress follows from `Pages Read` over `Total Pages`. Never write it.

- `Last Read` is written by the plugin when the pages read rise or the book becomes `Completed`. In a migration write it only when the source has a real "last read" time.
- `Date Modified`: set to now when you create or change a note.
- Source data (cover, page total, authors, first-publish year fetched from Open Library) is cached on the device, not in the notes. A refresh writes the work id and link when the note has none, a cover when it has none, and `Total Pages` only while it is `0` and `Totals Locked` is not set. Open Library's page total is the median over the work's editions, so it is an estimate; a page count of the user's own copy from the source is the better value.

## Base file

The plugin settings live in a Bases file in the root folder, normally named `Hoard.base`. The same file is the user's database view of the entries.

- The root is found as follows: the first `.base` file (sorted by path) that has a top-level `hoard:` key; its folder is the root. In that folder the plugin reads and writes `Hoard.base` if it has a `hoard:` key, otherwise the first such base there that is not a copy (`<name> 1.base`) of another; the user may have renamed it. Name a new base exactly `Hoard.base`.
- If a base with a `hoard:` block already exists, adopt it: use its folder as root and do not create another one. Inside its `hoard:` block you may only add what is missing and the migration needs (for example a priority name the source uses), after the user confirmed the change; never remove, rename or reorder what is there. Check the filter too: the line under `filters`, `and:` of the form `- file.inFolder("<root>")` must name the root folder (`/` means the whole vault). Do not edit the filter yourself, only report a mismatch.
- If there is no such base, create one (see "Minimal base").
- The `hoard:` block is a YAML map of the plugin's settings. The user normally changes them in the plugin. Missing keys fall back to their defaults field by field, so a block with only `version: 1` is complete. In a new base you may pre-fill keys from the table below when the source's own configuration gives you the value (priority names, rating labels, half stars, episode numbering, date format); leave out every key you have no evidence for. An unreadable block (invalid YAML) is never overwritten by the plugin, and you must not overwrite it either: tell the user.
- Everything else in a base (`filters`, `views`, `properties`, other top-level keys) belongs to Obsidian Bases and the user. Keep it as it is.

Keys of the `hoard:` block, with the form of the value and the default. Write a key only in the exact form given here: a value in another form falls back to the default without a warning. A `priorities` or `ratingTiers` list you write replaces the default list, so include the default entries you want to keep. For a name you add, pick a colour from the defaults shown or a neutral `#888780`.

| Key | Value | Default |
|---|---|---|
| `version` | Number, the block format. | `1` |
| `statusColors` | Map from each of the five statuses to a hex colour. | Watching `#1D9E75`, Plan to watch `#00A9A5`, Completed `#378ADD`, To be released `#E8873A`, Dropped `#E24B4A` |
| `comicStatusColors` | Map from each of the five comic statuses to a hex colour; books use the same colours. | Reading `#1D9E75`, Plan to read `#00A9A5`, Completed `#378ADD`, To be released `#E8873A`, Dropped `#E24B4A` |
| `typeColors` | Map from `Movie`, `Series`, `Anime`, `Comics`, `Books` to a hex colour. | `#378ADD`, `#BA7517`, `#1D9E75`, `#7F77DD`, `#8A8A7A` |
| `priorities` | List of `{name, color}`; the names are the values valid for `Priority`. | `Low` `#888780`, `Medium` `#3b82f6`, `High` `#E24B4A` |
| `ratingTiers` | List of exactly five `{label, color}`, one per star. | `Poor`, `Fair`, `Good`, `Great`, `Masterpiece` with colours |
| `seasonPalette` | List of hex colours. | eight colours |
| `watchPlatforms` | List of `{name, color}`: the platforms the user watches on (streaming services, physical media); offered for `Platform` of a watchlist note. | empty |
| `readPlatforms` | List of `{name, color}`: the platforms the user reads on (apps, print); offered for `Platform` of a comic or book note. | empty |
| `halfStarRatings` | Boolean. When true, `Rating` may be in half steps. | `false` |
| `episodeNumbering` | `absolute` or `per-season`. Display only; the notes always store per-season numbers. | `absolute` |
| `autoCompleteOnLastEpisode` | Boolean. | `true` |
| `setFinishDateAutomatically` | Boolean. | `false` |
| `dateFormat` | `european`, `american` or `iso`. Display and input only; notes always store ISO dates. | `european` |
| `cardSize` | Integer from -3 to 3. | `0` |
| `cardSizePhone` | Integer from -3 to 3. | `0` |
| `cardTextStyle` | `under` or `inside`. | `under` |
| `coloredTypeBadges` | Boolean. | `true` |
| `autoCreateFolders` | Boolean. | `false` |
| `tenraiEndpoint` | Text, https address of an anime data endpoint; empty = the default one. | empty |
| `sourceKindCategories` | Map from a source kind (`Manga`, `Manhwa`, `Manhua`, `One-shot`, `Doujinshi`, `Comic`, `Graphic novel`, `Webcomic`, `Comic strip`) to the text that becomes the `Category` of a comic the user adds from a source; an empty text = no category. Other names are dropped. Has no effect on existing notes: leave it out in a migration. | each kind maps to its own name |

Reading the block: colours are `#rgb`, `#rrggbb` or the same with alpha; anything else falls back. Check `priorities` before writing a `Priority`: the names there are what the user's plugin knows. A `Priority` that is not listed is shown as plain text without colour; it is not an error.

## Minimal base

The complete content of a new `Hoard.base` when the vault has none. Replace `Hoard` with the root folder; use `/` for the whole vault. With only `version` the settings stay at their defaults; add pre-filled keys below `version` as described under "Base file".

```yaml
filters:
  and:
    - file.inFolder("Hoard")
views:
  - type: table
    name: All
hoard:
  version: 1
```

Write it only if no base with a `hoard:` key exists. Create the root folder and the type folders that the migration needs (`Movie`, `Series`, `Anime`, `Comics`, `Books`) as needed before writing notes.

## Examples

A completed film:

```yaml
---
Name: "Alien"
Type: Movie
Status: Completed
Rating: 5
Runtime: 117
Date Started: 2026-02-01
Date Finished: 2026-02-01
Date Added: 2026-01-20T18:30:00.000Z
Date Modified: 2026-02-01T21:05:00.000Z
Release Date: 1979-05-25
IMDb ID: tt0078748
Category:
  - "Horror"
  - "Sci-Fi"
---
```

Stored as `Hoard/Movie/Alien.md`; the body is `## Notes` and the user's text below it.

A series in progress, two seasons, the second not released yet:

```yaml
---
Name: "Dark"
Type: Series
Status: Watching
Priority: "Medium"
Rating: 0
Runtime: 55
Date Started: 2026-03-02
Date Finished:
Date Added: 2026-03-02T20:00:00.000Z
Date Modified: 2026-03-20T19:45:00.000Z
IMDb ID: tt5753856
Seasons:
  - Name: "Season 1"
    Episodes: 10
    Watched: "1-6"
    Skipped: "8"
  - Name: "Season 2"
    Episodes: 8
    Release Date: 2099-06-27
---
```

Stored as `Hoard/Series/Dark.md`. Hoard computes progress when it shows the title (here 6 of 9 counting episodes in Season 1, Season 2 not counted).

## Comic examples

A comic in chapter mode, total known:

```yaml
---
Name: "Ember Road"
Status: Reading
Rating: 4
Chapters Read: 12
Total Chapters: 40
Date Started: 2026-11-10
Date Finished:
Date Added: 2026-11-10T09:00:00.000Z
Date Modified: 2026-11-20T20:00:00.000Z
Release Date: 2022-03-01
Category:
  - "Manga"
MAL ID: 1234
---
```

Stored as `Hoard/Comics/Ember Road.md`; the body is `## Notes` and the user's text below it. Hoard computes progress when it shows the title (12 of 40, 30 percent). `Author` is absent: the source's author is not written.

A comic in volume mode, the last volume not released yet:

```yaml
---
Name: "Paper Lanterns"
Status: Reading
Rating: 0
Date Started: 2026-09-15
Date Finished:
Date Added: 2026-09-15T09:00:00.000Z
Date Modified: 2026-11-19T20:00:00.000Z
Category:
  - "Comic"
Volumes:
  - Name: "Volume 1"
    Read: true
    Release Date: 2025-01-10
  - Name: "Volume 2"
    Read: true
    Release Date: 2025-06-10
  - Name: "Volume 3"
    Read: false
    Release Date: 2026-02-10
  - Name: "Volume 4"
    Read: false
    Release Date: 2099-01-01
---
```

Stored as `Hoard/Comics/Paper Lanterns.md`. Hoard computes progress when it shows the title (2 of 3 released volumes, Volume 4 counts nowhere).

## Book examples

A book in progress, total known:

```yaml
---
Name: "Salt and Signal"
Status: Reading
Rating: 0
Pages Read: 120
Total Pages: 380
Date Started: 2026-11-02
Date Finished:
Date Added: 2026-10-28T08:00:00.000Z
Date Modified: 2026-11-21T21:10:00.000Z
Category:
  - "Fantasy"
Platform:
  - "Print"
ISBN: "9780000000002"
Open Library ID: OL12345W
---
```

Stored as `Hoard/Books/Salt and Signal.md`; the body is `## Notes` and the user's text below it. Hoard computes progress when it shows the title (120 of 380, 32 percent). `Author` is absent: the source's author is not written.
