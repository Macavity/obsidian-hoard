# Hoard

Track what you watch and read, without leaving your vault: films, series, anime and comics (manga, manhwa, western comics), by episode, chapter or volume.

## Installation

Download `main.js`, `manifest.json` and `styles.css` from the latest [GitHub release](https://github.com/Macavity/obsidian-hoard/releases) into `<vault>/.obsidian/plugins/hoard/`, or install the latest release with [BRAT](https://github.com/TfTHacker/obsidian42-brat) using `Macavity/obsidian-hoard`.

## Migrating from another plugin

Hoard can hand the move to your coding agent. In the settings, under Agents, click "Install Hoard agent skills" and pick where the skill goes (`.agents/skills` by default). Then start your coding agent in the vault and ask it to migrate your titles with the `hoard-migrate` skill. It looks at what your vault holds, proposes how your fields map, and writes new Hoard notes only after you agree.

Only movies, series, anime and comics (manga, manhwa, webtoons) are migrated, since Hoard holds nothing else. Your source notes are not modified.

## Data sources

Hoard fetches title data from these sources. A key is always your own: the plugin ships none, and with your key you accept the terms of the source. Hoard is free and open source. Keys stay on your device.

- [TMDB](https://www.themoviedb.org/): search, seasons, posters, credits, trailers, studios and collections for films and series. Needs a key; non-commercial use. TMDB limits caching: Hoard keeps fetched data only as long as your notes and device cache hold it and has no expiry of its own.
- [OMDb](https://www.omdbapi.com/): IMDb rating and Rotten Tomatoes score. Needs a key; non-commercial use.
- [Cinemeta](https://v3-cinemeta.strem.io/): search, details, IMDb rating and trailers for films and series. No key; unofficial, no promise of availability.
- [Tenrai](https://tenrai.org/) (MyAnimeList data): anime data and MAL score, and manga, manhwa and manhua for comics. No key; unofficial, no promise of availability. The endpoint can be changed in the settings.
- [AniList](https://anilist.co/): only resolves a pasted AniList link to a MyAnimeList id. No key; unofficial.
- [Comic Vine](https://comicvine.gamespot.com/): western comic series with cover, issue count and publisher. Needs a key; non-commercial use only. Data from Comic Vine; the detail view of a comic links back to its Comic Vine page.
- [Wikidata](https://www.wikidata.org/) and [Wikipedia](https://www.wikipedia.org/): comic series, authors and start year from Wikidata (CC0); the cover is the lead image of the series' English Wikipedia article, which stays under the licence on its Wikipedia file page. No key; unofficial, requests are spaced out and a busy service is skipped.
