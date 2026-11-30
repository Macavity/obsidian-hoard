# Changelog

All notable changes to this plugin. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow the plugin's `manifest.json`.

The release workflow takes the section of the released version from this file as the GitHub release notes. Without a section the release only carries the compare link.

## [Unreleased]

## [0.7.0] - 2026-11-30

### Breaking

- CSS class names for theme snippets: `hoard-chapters*` is now `hoard-counter*` and `hoard-comic-sources*` is now `hoard-detail-sources*`; the progress counter and the sources section are shared by comics and books.

### Added

- Books tab: books from notes in `Books/`, tracked by pages, with a detail view, an edit form, adding by hand and the same list, search, filters, shelves and history as the comics (history action `read`, counter `p`). The Hoard view now has the tabs Watchlist, Comics and Books. A total of 0 pages means unknown: no percentage, no bar, no auto-complete.
- Books from Open Library, no key needed: one search, or paste a work link or an ISBN; author, cover, link and page count are filled in. The page count is the median over the editions, is only set while the total is 0 and is never lowered. A pasted edition link is refused with a hint. A book with an ISBN but no work id gets its work id on the next refresh. The format of a book is its `Platform`.
- Keep seasons or volumes as they are: the new note properties `Seasons Locked` (series, anime) and `Totals Locked` (comics, books) stop source refreshes from changing the season list, episode counts, volumes, chapter total or page total; empty release dates are still filled. Hoard sets the lock itself when you merge, drop or shorten seasons, add a title below the source's counts, lower a chapter or page total or remove a volume, and shows it: the form's toggle switches on before you save, and the detail view has a lock button.
- Missing source data at a glance: ⚠ and ⓘ icons with counts beside the gear in the Watchlist, Comics and Books tabs, and beside the title in the detail view. A click lists the gaps (cover, seasons or totals, season dates) by category, with "Fetch again" and "Open settings". ⚠ means fetching again may help, ⓘ means it needs another source, a key, an id or your hand.

### Changed

- "Fetch missing source data" reports each gap as filled, needs another source, or still open, instead of "done". Found seasons and totals are asked again after 30 days, when the detail view opens.
- Without the lock, opening the detail view updates seasons and volumes like an explicit refresh: a deleted season or volume comes back unless the entry is locked.

### Fixed

- Buttons on tablets keep their padding: the card menu button is round again and the rating stars in the detail view sit together.
- "Fetch missing source data" no longer reports the same entries again after a successful run.

## [0.6.0] - 2026-11-29

### Added

- History per entry: the `History` property logs your watched episodes, chapters or volumes read, status changes and ratings, one line per day and action, and the detail view shows it newest first.
- Anime: the note of the first part (a TV or ONA entry without a TV/ONA prequel on MyAnimeList) now shows all seasons of the series, found through the sequel chain (films and specials are passed over, at most 15 links). Seasons are named `Season N` and carry the new field `MAL ID`; "Refresh all titles" fills them in, and takes a little longer, as each part is one request. Notes of later parts stay as they are, and progress is not synced between a first-part note and a separate part note.
- The add dialog marks a title as already in the library when it is a season of an anime note.

### Fixed

- "Refresh all titles" and "Fetch missing source data" name the titles that failed and why; the result stays until dismissed.
- The rating stars no longer shift while the label under them changes on hover.

## [0.5.0] - 2026-11-29

### Added

- Watchlist tab: films, series and anime from your notes as a card grid, with a detail view, episode progress per season, an edit form and adding by hand.
- Settings that sync with the vault through the base file, in English and German.
- Add dialog (command "Add title" and "+"): search for films, series and anime, or paste an IMDb, TMDB, MyAnimeList or AniList link; titles already in the library are marked.
- Source data for entries with a source id: cover, seasons, community rating (IMDb, Rotten Tomatoes, MAL score), director, cast, studio and trailer, with refresh per title and for all titles. Seasons of a series or anime are fetched when its detail view opens; the Maintenance action "Fetch missing source data" fills titles that lack seasons or a chapter total in one run.
- Credits can be added and removed by hand; the trailer address can be set by hand.
- Collections: add the missing parts of a film's collection (needs a TMDB key).
- Category per entry, in the detail view, the form and the add dialog.
- Comics tab: manga, manhwa and western comics from notes in `Comics/`, tracked by chapters or by volumes, with a detail view, an edit form and adding by hand. The Hoard view now has the tabs Watchlist and Comics.
- Comics from Tenrai, Comic Vine (needs a key) and Wikidata: one search over all three, or paste a MyAnimeList, AniList, Comic Vine or Wikidata link; cover, totals and volumes are filled in, never lowered or removed. A category per source kind can be set in the settings.
- Sources settings page: TMDB, OMDb, Comic Vine and Tenrai keys with a test, and a custom Tenrai endpoint. Keys stay on the device.
- Agent skills: a button in the settings installs the `hoard-migrate` skill into your vault (`.agents/skills`, `.claude/skills` or a folder of your choice), so a coding agent can migrate movies, series, anime and comics from another plugin into Hoard notes.
- Platforms per title: where you watch or read it (streaming services, Kindle, Webtoon, print, your own), picked from lists in the settings, shown as coloured pills in the detail view, with a platform filter and search.
- Root folder setting: move the Movie, Series, Anime and Comics folders and Hoard.base to any folder of the vault, the vault root included. Hoard also follows when the folder is moved or renamed in the file explorer or by sync.
