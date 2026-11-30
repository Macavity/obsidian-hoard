# Hoard

Track what you watch and read, on every device. Films, series, anime, manga, comics and books, by episode, chapter, volume or page, kept as plain notes in your vault.

![The same Watchlist on a desktop and on a phone](docs/images/hero.png)

- **Syncs with your vault.** Every title is a note and your settings live in the vault too, so whatever syncs your vault syncs your library. No account, no extra service.
- **Desktop and mobile.** The same view on your computer, tablet and phone.
- **Everything in one place.** Browse, add, edit and tick off episodes in the Hoard view; you never have to open a note. You still can: the properties are yours to read and edit.

**What you can do**

- **Add by search or by link.** Search, or paste an IMDb, TMDB, MyAnimeList, AniList, Comic Vine, Wikidata or Open Library link, or an ISBN; titles you already have are marked.
- **Track progress.** Episodes per season for series and anime, chapters or volumes for comics, pages for books.
- **Get the details filled in.** Cover, seasons, ratings, cast, studio and trailer; refresh one title or all.
- **Make it yours.** Your own types, statuses, priorities and colours.

## Get started

1. Install Hoard with [BRAT](https://github.com/TfTHacker/obsidian42-brat) (add `Macavity/obsidian-hoard`) and enable it. Hoard is not in the Community plugins directory yet.
2. Open it with the ribbon icon or the command "Open panel".
3. Press "+" and search for a title, or paste a link.

All of this works without a key: anime, manga, many comics and books, and films and series through Cinemeta. Free keys add more, see [Sources and keys](#sources-and-keys).

## Sources and keys

Hoard talks to the network only to fetch title data and images. No telemetry, no account. Requests happen when you search, add or refresh a title, and in two cases on their own, only for entries that already have a source id:

- when a card without a cover comes into view;
- when you open a detail view: details and seasons not fetched yet, and a rating older than 30 days.

Nothing is requested when Obsidian starts.

| Source | Used for | Key |
| --- | --- | --- |
| [TMDB](https://www.themoviedb.org/) | films, series: search, seasons, posters, credits, trailers, studios, collections | your own, free |
| [OMDb](https://www.omdbapi.com/) | IMDb rating with vote count, Rotten Tomatoes score | your own, free |
| [Cinemeta](https://v3-cinemeta.strem.io/) | films, series: search, details, seasons, IMDb rating, trailers | none |
| [Tenrai](https://tenrai.org/) (MyAnimeList data) | anime, manga, manhwa, manhua; MAL score | none |
| [AniList](https://anilist.co/) | turns a pasted AniList link into a MyAnimeList id | none |
| [Comic Vine](https://comicvine.gamespot.com/) | western comics: cover, issue count, publisher | your own, free |
| [Wikidata](https://www.wikidata.org/), [Wikipedia](https://www.wikipedia.org/) | comics: series, authors, start year, cover | none |
| [Open Library](https://openlibrary.org/) | books: search, author, year, cover, page count, ISBN | none |

Without a TMDB key, films and series have no studios, no collections, generic season names, and a pasted TMDB link is not resolved. Without an OMDb key there is no Rotten Tomatoes score and the IMDb rating shows without votes.

Covers and posters are not copied into your vault: the note keeps their address and they are loaded from the image servers of these sources when shown.

A key is stored in Obsidian's secret storage on this device and is sent only to the service it belongs to. Keys do not sync: enter them once per device. With your key you accept that service's terms (TMDB, OMDb and Comic Vine: non-commercial use). Sources without a key are unofficial and may be unavailable; the Tenrai endpoint can be changed in the settings.

- This product uses the TMDB API but is not endorsed or certified by TMDB. TMDB limits caching: Hoard keeps fetched data only as long as your notes and device cache hold it and has no expiry of its own.
- Comic data from Comic Vine; the detail view of a comic links back to its Comic Vine page.
- Book data and covers from Open Library; the detail view of a book links back to its Open Library page.
- Wikidata data is CC0. A cover from Wikipedia is the lead image of the series' English article and stays under the licence on its Wikipedia file page.

## Migrating from another plugin

Hoard ships a skill for coding agents that moves films, series, anime, comics and books from another plugin into Hoard notes. In the settings under Agents, "Install Hoard agent skills" writes the skill into a folder inside your vault: `.agents/skills`, `.claude/skills` or one you choose. Existing files of the skill are overwritten; nothing is written until you click.

Then start your coding agent in the vault and ask it to migrate your titles with the `hoard-migrate` skill. It proposes how your fields map and writes Hoard notes only after you agree. Your source notes are not modified.

## More

- [Note format](docs/note-format.md): the properties of an entry.
- [Settings](docs/settings.md) and [data sources](docs/data-sources.md): how they work and why.
- [Changelog](CHANGELOG.md), [Contributing](CONTRIBUTING.md)

MIT licence. Not affiliated with any of the sources.
