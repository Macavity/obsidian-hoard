# Changelog

All notable changes to this plugin. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow the plugin's `manifest.json`.

The release workflow takes the section of the released version from this file as the GitHub release notes. Without a section the release only carries the compare link.

## [Unreleased]

### Added

- Watchlist tab: films, series and anime from your notes as a card grid, with a detail view, episode progress per season, an edit form and adding by hand.
- Settings that sync with the vault through the base file, in English and German.
- Add dialog (command "Add title" and "+"): search for films, series and anime, or paste an IMDb, TMDB, MyAnimeList or AniList link; titles already in the library are marked.
- Source data for entries with a source id: cover, seasons, community rating (IMDb, Rotten Tomatoes, MAL score), director, cast, studio and trailer, with refresh per title and for all titles.
- Credits can be added and removed by hand; the trailer address can be set by hand.
- Collections: add the missing parts of a film's collection (needs a TMDB key).
- Category per entry, in the detail view, the form and the add dialog.
- Comics tab: manga, manhwa and western comics from notes in `Comics/`, tracked by chapters or by volumes, with a detail view, an edit form and adding by hand. The Hoard view now has the tabs Watchlist and Comics.
- Comics from Tenrai, Comic Vine (needs a key) and Wikidata: one search over all three, or paste a MyAnimeList, AniList, Comic Vine or Wikidata link; cover, totals and volumes are filled in, never lowered or removed. A category per source kind can be set in the settings.
- Sources settings page: TMDB, OMDb, Comic Vine and Tenrai keys with a test, and a custom Tenrai endpoint. Keys stay on the device.
- Agent skills: a button in the settings installs the `hoard-migrate` skill into your vault (`.agents/skills`, `.claude/skills` or a folder of your choice), so a coding agent can migrate movies, series, anime and comics from another plugin into Hoard notes.

### Changed

- Hoard no longer requests anything from the sources when Obsidian starts; missing seasons are fetched when a title is opened, and "Fetch missing totals" under Maintenance fills series, anime and comics in one run.
- Notes no longer carry `Progress`, `Total Episodes`, `Volumes Read` and `Total Volumes`; Hoard computes them when it shows a title. "Rewrite all note properties" is removed.
