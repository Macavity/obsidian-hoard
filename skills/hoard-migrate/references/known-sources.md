# Known sources

Hints only. Where a plugin keeps its data and how to recognise it, as found in its public source on 2026-11-26. Plugins change: verify every hint against the real vault before relying on it, and trust the vault over this file. `.obsidian` below stands for the vault's config folder, which a user may have renamed. This file holds no property mappings; derive those from the notes you actually find. `Format unknown` means it was not verified.

## Media DB

- Plugin id: `obsidian-media-db-plugin` (repository: https://github.com/mProjectsCode/obsidian-media-db-plugin)
- Data lives in: Markdown notes, one per entry, with the entry's properties in frontmatter. Default folders are per type: `Media DB/movies`, `Media DB/series` (seasons too), `Media DB/comics`, `Media DB/games`, `Media DB/music`, `Media DB/wiki`, plus book and board game folders. Folders, file name templates and body templates are user settings in `.obsidian/plugins/obsidian-media-db-plugin/data.json`; that file holds settings, not entries. Format of `data.json` beyond that: unknown.
- Recognise it by: a `type` property (`movie`, `series`, `season`, `comicManga`, `game`, `musicRelease`, `wiki`, `boardgame`, `book`) next to `dataSource` and `id`; a `tags` property holding `mediaDB/...` (default tags are `mediaDB/tv/series` style); personal data (`watched`, `lastWatched`, `personalRating`) as plain top-level properties. Property names can be remapped, removed or turned into wikilinks by the user's property-mapping settings, so check what the notes actually use.
- Checked: 2026-11-26, release 0.9.1 (commit 81ff855); frontmatter inferred from the model classes and default settings, not from a real vault.
- Watch out: the plugin imports many media types Hoard does not hold (games, music, wiki, books, board games); its comics and manga are held by Hoard as comics. Movie notes and series notes carry a title, year and `dataSource` + `id` pair that can help identify the entry; a season is a separate note type.

## Library

- Plugin id: `library` (repository: https://github.com/venvk/obsidian-library-plugin)
- Data lives in: Markdown notes, one per title, all data in frontmatter. Default folders are `Library/Movies`, `Library/Series`, `Library/Anime`, `Library/Books`, `Library/Comics`, `Library/Games`, `Library/Music` and `Library/Video`; the library folder and each category folder are user settings (`.obsidian/plugins/library/data.json`, which holds settings, not entries). A note belongs to a category by its `Type` property, wherever the file sits.
- Recognise it by: Title Case properties `Type` (`Movie`, `Series`, `Anime`, `Book`, `Comic`, `Game`, `Music`, ...), `Name`, `Year`, `Genre` and `Creator`/`Cast` as lists of wikilinks like `[[Drama.canvas|Drama]]`, `Cover`, `URL`, `Source` + `Source ID`, `My Rating` (1 to 10 scale, written in half-star steps), `Progress` as `done/total` text (not carried over; Hoard computes progress), `Complete`, `Log`, `Date` as `dd.mm.yyyy`. Series and anime keep seasons and per-episode `watched`/`my_rating` as a nested `Seasons` list inside the note. Notes below a folder called `Templates` or starting with `_` are not entries.
- Checked: 2026-11-26, version 2.7.5 (commit d8d16d6); frontmatter taken from the plugin's own frontmatter reference page.
- Watch out: the user can rename categories and skip properties, so a vault may deviate from the defaults. A manual category has user-defined fields: Format unknown. Each AniList or MyAnimeList entry is its own note, so the parts of one anime are separate notes, each with its own "Season 1"; see "Anime parts as separate notes" in pitfalls.

## WatchLog

- Plugin id: `watchlog` (repository: https://github.com/shynkro/watchlog-obsidian-plugin)
- Data lives in: `.obsidian/plugins/watchlog/data.json`, which holds the entries (`titles`, plus `groups`, `settings`, and keys for reading and games data). Each title is additionally mirrored into a note at `<rootFolder>/<type>/<title>.md` (default root `WatchLog`) with camelCase frontmatter and a `## Notes` body. The notes are a projection: episode-level data is not in them.
- Recognise it by: a `data.json` with a top-level `titles` array; notes with `title`, `type`, `status`, `priority`, `rating`, `progress` as a percent string, `totalEpisodes`, `episodeDuration`, `dateAdded`, `dateModified`, optional `malId`, `anilistId`, `director`, `cast`, `studio`, `poster`, `externalLink`. In `data.json` each title has `seasons` (`name`, `episodes`, `offset`, `skippedEpisodes`) and `watchedEpisodes` as a flat list of numbers. Types and statuses (defaults `Anime`, `Movie`, `TV Show`, `Korean TV Show`, `Animation`; `Watching`, `Plan to watch`, `Completed`, `To be released`, `Dropped`) are user-editable. Inline code blocks named `wl-todo`, `wl-stat`, `wl-upcoming`, `wl-nowwatching`, `wl-now-next` may appear in other notes.
- Checked: 2026-11-26, version 3.1.2 (commit 01df417). Ratings run 0 to 5 (half stars optional) per the source; how `watchedEpisodes` numbers relate to the season `offset` was read only from code comments and one lookup: verify against the real `data.json`.
- Watch out: the plugin also keeps books and games, which have no counterpart for Hoard; its manga is held by Hoard as comics. Forks of this plugin may write other formats: Format unknown. Anime parts are separate titles, each with its own `malId`; use those to find the parts of one anime.

## Lorebase

- Plugin id: `lorebase` (repository: https://github.com/murchi1k/obsidian-lorebase-plugin)
- Data lives in: Markdown notes with YAML properties, one per item, in one folder per library: `LOREBASE/Games`, `LOREBASE/Anime`, `LOREBASE/Movies`, `LOREBASE/Series`, `LOREBASE/Books`, `LOREBASE/Manga`, `LOREBASE/Music` by default (folders configurable). Settings and credentials are in `.obsidian/plugins/lorebase/data.json`; whether entries are ever stored there: Format unknown.
- Recognise it by: snake_case properties and a `type` of `anime`, `movie`, `series`, `game`, `book`, `manga` or `music`; `work_type`, `poster`, `status` (`watching`, `completed`, `playing`, ...), `rating`, `favorite`, `started`/`finished`, `repeat_count`. Series and anime carry part lists (`series_parts`, `anime_parts`, `movie_parts`) with per-part `episode_current`, `episode_total` and, for anime, `watched_episodes`. Games use `name` and `userRating`; community scores are `communityRating` on a 0 to 100 scale.
- Checked: 2026-11-26, version 4.0.1 (commit 7ed3daf); read from the README's data format examples, not from the writer code or a real vault.
- Watch out: the personal rating scale is user-configurable (maximum 2 to 10, steps 1, 0.5 or 0.1), and every YAML property name can be renamed in the plugin's template settings. Do not assume the default names. Anime parts are already grouped in one note through `anime_parts`; map each part to a season.

## MediaVault

- Plugin id: `mediavault` (repository: https://github.com/ruveydayilmaz/obsidian-mediavault-plugin)
- Data lives in: JSON files under `.obsidian/plugins/mediavault/storage/` (split by group, for example `media.json`, `watch-history.json`, `episodes.json`, `lists.json`; field layout: Format unknown). Per-title notes are generated into `<mediaFolderPath>/Movies` and `<mediaFolderPath>/TV` (default `MediaVault`) and regenerated by the plugin; they hold only a summary.
- Recognise it by: the storage folder above; notes with `mediavault_id`, `mediavault_updated_at`, `type` (`movie` or `tv`), `title`, `year`, `tmdb_id`, and optionally `status`, `rating_avg`, `watch_count`, `genres`, `poster`, `tmdb_url`, `comfort_score`.
- Checked: 2026-11-26, version 1.0.10 (commit f639528); note frontmatter read from the generator code, storage layer only skimmed.
- Watch out: individual watches, reviews, rewatches and episode progress live in the JSON storage, not in the notes; the note's `rating_avg` is an average over those watches. Rating scale choice (5-star, 10-point, 100-point) is a plugin setting.
