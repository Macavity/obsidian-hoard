# Welcome

This vault is the test vault for the Hoard plugin. It holds the fixtures used in development, smoke tests and screenshots; it is not a personal vault.

## Fixtures

`Hoard/Hoard.base` carries the synced settings in its `hoard:` block, next to foreign keys and a hand-added key (smoke spec `settingsToggle`).

Watchlist notes under `Hoard/`:

- `Movie/Heat`, `Series/Severance`, `Anime/Frieren`: one complete note per type.
- `Movie/Unseen`: a film not seen yet.
- `Series/Minimal Entry`: a single property; everything else reads as default.
- `Movie/Unreadable Value`: `Rating` holds text; only that field falls back.
- `Movie/Broken Properties`: invalid YAML; skipped without a notice.
- `Series/Two Seasons`: skipped episodes and an unreleased season.
- `Series/Almost Done`: one episode left.

Comics notes under `Hoard/Comics/`:

- `Ember Road`: chapter mode with a total (12 of 40), a manga by an author.
- `Endless Tide`: chapter mode with an unknown total (57 chapters read, no total), a manhwa.
- `Paper Lanterns`: volume mode, two of three released volumes read; Volume 4 releases in the future and counts nowhere.
- `Finished Saga`: completed, with a finish date and `Last Read`.
- `Coming Soon`: `To be released`, with a future release date.
- `Hand Tracked`: no source id and no category.
- `Linked Manga`, `Linked Vine`, `Linked Wiki`: one source id each (`MAL ID`, `Comic Vine ID`, `Wikidata ID`) and a cover.
- `Odd Properties`: `Rating` holds text, a stray `Priority` and a foreign `Mood` stay as written.
- `Favourite Comic`: a favourite with two categories.

Book notes under `Hoard/Books/`:

- `Der Schwarm`: page counter with a known total, linked to Open Library by work id and ISBN.
- `Ungelesen`: no source id and no author; tracked by hand, never looked up.
- `No Page Total`: an Open Library work id and a cover, no page total; missing data in the Books tab (smoke spec `gaps`).
