# Hoard note format

How Hoard stores its entries. Read this before writing any note. Every rule here is what the plugin itself reads; a single value it cannot read costs only its own field (it falls back to the default of that field), but a wrong value shows up wrong in the user's vault, so follow the forms below exactly. Frontmatter that is not valid YAML costs the whole note: Hoard then does not see the entry at all, and shows no error.

## Folders and types

- Hoard keeps everything under one root folder in the vault. The default root is `Hoard`. The root is the folder that holds the `Hoard.base` file whose `hoard:` block exists (see "Base file"). If the vault already has such a base, use its folder as root; otherwise use `Hoard` (or the vault root itself, only if the user asks for it).
- There are exactly three types and three folders directly below the root: `Movie`, `Series`, `Anime`. The folder name is the type, case-sensitive. The type comes from the folder, never from the `Type` property; still write `Type` with the same value.
- One note per entry: `<root>/<Type>/<Name>.md`. Notes deeper than one level (`Movie/Sub/x.md`), notes outside the three folders and non-`.md` files are not entries and are ignored.
- The entry id is the note path below the root without `.md`, for example `Series/Dark`. Entries are identified by this path; renaming or moving a note changes its id.
- The file name is the `Name` with these characters replaced by `-`: `*` `"` `\` `/` `<` `>` `:` `|` `?`. Leading dots also become `-`. A name that is a Windows device name (`CON`, `PRN`, `AUX`, `NUL`, `COM1`-`COM9`, `LPT1`-`LPT9`, any case) gets a trailing `-`. If the file exists, the plugin appends ` 2`, ` 3`, and so on (`Dark 2.md`). Do the same; never overwrite an existing note without the user's say.
- If `Name` is missing the file name (without `.md`) is the name. A note without any frontmatter property is not an entry.
- A note has YAML frontmatter followed by a body. The body of a new note is a `## Notes` heading with free text below it; that text belongs to the user. Everything the plugin does not understand (other properties, other sections) is kept untouched, so extra properties from the source plugin may stay in the note.

## Properties

The frontmatter keys of an entry. Names are case-sensitive and contain spaces exactly as shown. "Written by" says who normally writes the value: `user` (the entry's own data, the agent fills it from the source), `plugin` (the plugin writes it while the user works; the agent writes it only when the source has the data), `derived` (computed by the plugin from other values; the agent never writes it, see "Derived values").

Types: text is a YAML string (a bare number is read as its text). Write every free text value in double quotes, with `\"` and `\\` escaped inside (`Name: "Star Wars: Episode IV"`), also inside lists and season names; this covers names, people, categories, links and anything else taken from the source. The fixed words (type, status), dates, timestamps and ids may stay bare as in the examples. Titles and names routinely hold `:`, `#`, quotes or a leading `[`, and one unquoted value of that kind breaks the frontmatter of the whole note. Date is the text `YYYY-MM-DD`. Timestamp is a UTC ISO text such as `2025-03-01T09:00:00.000Z`. Empty dates are written as an empty value (`Date Started:`) or left out; both read as none. A list is a YAML list of non-blank texts; a single text is read as a list of one.

| Name | Value | Written by |
|---|---|---|
| `Name` | Text. The title. Falls back to the file name. | user |
| `Type` | `Movie`, `Series` or `Anime`, equal to the folder. | user |
| `Status` | One of the five status values (see "Status values"). Missing reads as `Plan to watch`. | user |
| `Priority` | Text, normally `Low`, `Medium` or `High` (the user may define other names in settings). Leave out when there is none. Completed entries have no priority. | user |
| `Rating` | Number from 0 to 5 in the UI (0 = unrated); whole stars, halves only when the user enabled half stars. Written always, `0` when unrated. | user |
| `Favorite` | Boolean `true`. Written only when favourite; any other value reads as not favourite. | plugin |
| `Date Favorited` | Timestamp. Only together with `Favorite: true`. | plugin |
| `Progress` | Integer 0-100, percent watched. | derived |
| `Total Episodes` | Integer of episodes in all released seasons (series and anime only). Derived from `Seasons`; but see the fallback in "Seasons". | derived |
| `Runtime` | Number, minutes per episode (series, anime) or of the film. `0` when unknown. | user |
| `Date Started` | Date or empty. | user |
| `Date Finished` | Date or empty. | user |
| `Date Added` | Timestamp. When the entry was added; for a migration use the source's creation date if known, else now. | user |
| `Date Modified` | Timestamp. Set to now when you write the note. | user |
| `Last Watched` | Timestamp of the last episode ticked or film watched. Only when known. | plugin |
| `Release Date` | Date of the first release. Leave out when unknown. A future date does not change the status by itself: set `Status` to `To be released` together with it (see "Status values"). | user |
| `URL` | Text. Link to the title's page (any site). | user |
| `Cover` | Text. Image URL of the poster. | user |
| `Category` | List of texts (genres or the user's own tags). No effect on the path. | user |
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

Notes:

- For a note the plugin writes, the order is: `Name`, `Type`, `Status`, `Priority`, `Rating`, `Favorite`, `Date Favorited`, `Progress`, `Total Episodes`, `Runtime`, `Date Started`, `Date Finished`, `Date Added`, `Date Modified`, `Last Watched`, `Release Date`, `Cover`, `URL`, `Category`, the ids, the overrides, `Seasons`. The order is cosmetic; follow it anyway. Optional values without data are left out, not written empty.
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

Rules:

- An element without `Name` or without a valid `Episodes` count is dropped on read. Seasons stay in the written order.
- A season with `Episodes` above 10000, or a `Skipped` number above its `Episodes`, makes the whole `Seasons` list unreadable (read as no seasons). Check this before writing.
- `Watched` numbers above `Episodes` are kept in the note but do not count. Do not write them on purpose.

Range text grammar:

- Entries are separated by commas, with optional spaces. Each entry is a number `n` or a range `a-b` with `a <= b`. Numbers are at least 1 and at most 10000.
- Examples: `1-6`, `1-4, 7`, `3`, `1-3, 5-8, 10`.
- The plugin writes it canonical: sorted, no duplicates, runs of consecutive numbers as `a-b`, entries joined with `, `. Write it the same way and always as a quoted YAML string (`Watched: "1-6"`).
- Strict reading: one unreadable entry (`1-x`), a backwards range (`5-3`) or a number above 10000 makes the whole text unreadable, and it then reads as no episodes. An empty text is no episodes.

Fallback without a list: when `Seasons` is missing or empty, `Total Episodes` (a whole number from 1 to 10000) is read as one implicit season named `Season 1` with that many episodes, nothing watched. Use this only when the source has no season structure and only an episode total; then `Total Episodes` is the one place the agent writes that field, and the user can split it into seasons later in the plugin. When you write `Seasons`, omit `Total Episodes` and let the plugin derive it.

If the source only says "watched N episodes" without seasons and the episode total is known, write one season with `Episodes` from the total and `Watched: "1-N"`. If the total is unknown, write no season: a season of N episodes with all N watched reads as finished, and Hoard would then mark the entry `Completed`. Put the watched count before the user as an open point instead.

## Status values

Exactly five values, written as shown, case and spaces exact:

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

## Derived values

The agent never writes these; the plugin computes and writes them on its next write of the note (the user can run "Rewrite all note properties" in the plugin to do it for every note at once, without changing anything else). Leaving them out costs nothing but an empty column in the base until then.

- `Progress`: percent of watched episodes over counting episodes, capped at 100. Counting episodes are those of released seasons minus `Skipped`.
- `Total Episodes`: the sum of `Episodes` over seasons whose `Release Date` is not in the future (with the one fallback described under "Seasons").
- Which seasons count: only released ones; a season with a future `Release Date` counts nowhere.
- Which status follows from progress: the plugin sets `Completed` when the last counting episode is ticked (if the user enabled it) and reopens it to `Watching` when one is taken back. Write the status the user actually had.
- `Date Modified` is set by the plugin on its own edits; when you create or change a note, set it to now.
- Cached source data (posters fetched, cast and crew, ratings) is not in the notes. The plugin keeps it on the device, so nothing needs to be migrated for it.

## Base file

The plugin settings live in a Bases file named `Hoard.base`, in the root folder. The same file is the user's database view of the entries.

- The root is found as follows: the first `.base` file (sorted by path) that has a top-level `hoard:` key; its folder is the root. The plugin then reads and writes `<root>/Hoard.base`. Name the file exactly `Hoard.base`.
- If a base with a `hoard:` block already exists, adopt it: use its folder as root and do not create another one. Inside its `hoard:` block you may only add what is missing and the migration needs (for example a priority name the source uses), after the user confirmed the change; never remove, rename or reorder what is there. Check the filter too: the line under `filters`, `and:` of the form `- file.inFolder("<root>")` must name the root folder (`/` means the whole vault). Do not edit the filter yourself, only report a mismatch.
- If there is no such base, create one (see "Minimal base").
- The `hoard:` block is a YAML map of the plugin's settings. The user normally changes them in the plugin. Missing keys fall back to their defaults field by field, so a block with only `version: 1` is complete. In a new base you may pre-fill keys from the table below when the source's own configuration gives you the value (priority names, rating labels, half stars, episode numbering, date format); leave out every key you have no evidence for. An unreadable block (invalid YAML) is never overwritten by the plugin, and you must not overwrite it either: tell the user.
- Everything else in a base (`filters`, `views`, `properties`, other top-level keys) belongs to Obsidian Bases and the user. Keep it as it is.

Keys of the `hoard:` block, with the form of the value and the default. Write a key only in the exact form given here: a value in another form falls back to the default without a warning. A `priorities` or `ratingTiers` list you write replaces the default list, so include the default entries you want to keep. For a name you add, pick a colour from the defaults shown or a neutral `#888780`.

| Key | Value | Default |
|---|---|---|
| `version` | Number, the block format. | `1` |
| `statusColors` | Map from each of the five statuses to a hex colour. | Watching `#1D9E75`, Plan to watch `#00A9A5`, Completed `#378ADD`, To be released `#E8873A`, Dropped `#E24B4A` |
| `typeColors` | Map from `Movie`, `Series`, `Anime` to a hex colour. | `#378ADD`, `#BA7517`, `#1D9E75` |
| `priorities` | List of `{name, color}`; the names are the values valid for `Priority`. | `Low` `#888780`, `Medium` `#3b82f6`, `High` `#E24B4A` |
| `ratingTiers` | List of exactly five `{label, color}`, one per star. | `Poor`, `Fair`, `Good`, `Great`, `Masterpiece` with colours |
| `seasonPalette` | List of hex colours. | eight colours |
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

Write it only if no base with a `hoard:` key exists. Create the root folder and the three type folders (`Movie`, `Series`, `Anime`) as needed before writing notes.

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

Stored as `Hoard/Series/Dark.md`. `Progress` and `Total Episodes` are left out; the plugin derives them (here 6 of 9 counting episodes in Season 1, Season 2 not counted).
