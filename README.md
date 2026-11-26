# Hoard

Track what you watch, read and play, without leaving your vault.

## Installation

Download `main.js`, `manifest.json` and `styles.css` from the latest [GitHub release](https://github.com/Macavity/obsidian-hoard/releases) into `<vault>/.obsidian/plugins/hoard/`, or install the latest release with [BRAT](https://github.com/TfTHacker/obsidian42-brat) using `Macavity/obsidian-hoard`.

## Data sources

Hoard fetches title data from these sources. A key is always your own: the plugin ships none, and with your key you accept the terms of the source. Hoard is free and open source. Keys stay on your device.

- [TMDB](https://www.themoviedb.org/): search, seasons, posters, credits, trailers, studios and collections for films and series. Needs a key; non-commercial use. TMDB limits caching: Hoard keeps fetched data only as long as your notes and device cache hold it and has no expiry of its own.
- [OMDb](https://www.omdbapi.com/): IMDb rating and Rotten Tomatoes score. Needs a key; non-commercial use.
- [Cinemeta](https://v3-cinemeta.strem.io/): search, details, IMDb rating and trailers for films and series. No key; unofficial, no promise of availability.
- [Tenrai](https://tenrai.org/) (MyAnimeList data): anime data and MAL score. No key; unofficial, no promise of availability. The endpoint can be changed in the settings.
- [AniList](https://anilist.co/): only resolves a pasted AniList link to a MyAnimeList id. No key; unofficial.
