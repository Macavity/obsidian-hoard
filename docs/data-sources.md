# Data sources

## Principle

Each entry uses the best sources available. Working without a key is a bonus, not a goal: a free key is a fair thing to ask of the user.

## Sources per Type, and per id for comics

| Type | Sources | Key |
|---|---|---|
| `Anime` | Tenrai (MyAnimeList data) | none |
| `Movie`, `Series` | TMDB, OMDb, Cinemeta | TMDB and OMDb need a key, Cinemeta none |
| `Comic` | Tenrai (MyAnimeList manga data), Comic Vine, Wikidata, by the ids of the entry | Comic Vine needs a key, the others none |

A comic's Type does not decide its source. Data is fetched for every source id the entry has (`MAL ID`, `Comic Vine ID`, `Wikidata ID`, or the one its link points at), and each field takes the first source of the ranking that delivers a value.

- The Tenrai endpoint is a synced setting with a default, so another mirror with the same schema can take over without a release. An optional key for it is a device secret, sent as a bearer token to a custom endpoint only, never to Tenrai.
- AniList is only a link resolver: a pasted AniList link is turned into a MyAnimeList id, and the data comes from Tenrai. It is never searched. An AniList entry without a MyAnimeList id cannot be added this way.
- Not used: Metron, Grand Comics Database, MangaDex, Kitsu, MangaUpdates, Google Books.

## Composed data

There is no "active source". Every available source contributes: the keyless ones always, a keyed one as soon as its key is set. Each field has a fixed ranking, and the first available source that delivers a value wins. The ranking is not a setting.

For `Movie` and `Series`:

| Field | Ranking |
|---|---|
| Search, seasons and episodes, poster, cast, director, trailer | TMDB, Cinemeta, OMDb |
| Collections, studios | TMDB only |
| IMDb rating | OMDb, Cinemeta |
| Rotten Tomatoes score | OMDb only |
| MAL score (`Anime`) | Tenrai |

The community rating is the IMDb rating, the Rotten Tomatoes score and the MAL score. There is no TMDB rating. Cinemeta gives no vote count, so a rating from it shows without votes.

For `Comic`:

| Field | Ranking |
|---|---|
| Cover, author, release date, link | Tenrai, Comic Vine, Wikidata |
| Total chapters | Tenrai, Comic Vine (issue count) |
| Number of volumes | Tenrai only |
| Source kind | Tenrai, Comic Vine (always "Comic"), Wikidata (class of the item) |
| Publisher | Tenrai (serialization), Comic Vine, Wikidata; kept in the cache and shown in the detail view under the author |

Wikidata was chosen over Open Library because it lists a comic as a series, with start year, authors and publisher of the series; Open Library lists single volumes and editions. What the Wikidata client does:

- Search by class (`P31`): comic book series, limited series, comic book album, graphic novel, webcomic, comic strip, manga series and manhwa series. There is no manhua class.
- Read authors from author, illustrator, screenwriter and creator (`P50`, `P110`, `P58`, `P170`); read the year from publication date, inception and start time (`P577`, `P571`, `P580`), not from the description text.
- Take the cover from the lead image of the English Wikipedia article. The image property of the item (`P18`) is often a photo, never a cover, and is not read. A series without an article has no cover.
- The Comic Vine id of an item (`P5905`, with the type prefix `4050-`) is read; it is the one join between Wikidata and Comic Vine.

**Comic Vine** calls a series a "volume". Base `https://comicvine.gamespot.com/api/`, every call with `api_key` and `format=json`; search is `search/?resources=volume`, detail is `volume/4050-<id>/`. A volume carries name, start year, issue count, publisher, image, link, first issue cover date and person credits. Status code 100 is an invalid key, 101 not found; HTTP 420 means velocity detection blocked the request. The contract and what could not be checked against the live API (no key was available) are in the header comment of `src/shared/api/comicVineApi.ts`.

**Tenrai** answers the manga search and detail in the Jikan v4 schema. Novels and light novels are filtered out of the hits. The detail is fetched after a hit is picked, because the search gives no totals for running titles.

The IMDb id joins the three film sources. The TMDB id is stored as well.

**No guessing.** Source data is fetched only for an entry that has a source id, as a property or derivable from its link. There is no background search by title.

The settings explain what each key adds; that explanation is this ranking.

## When a source fails

Fallback is the same rule. A source that is down, over its limit or has an invalid key is skipped for that request, and the next one in the ranking delivers. The user is told which source was missing.

- If no source delivers, the user gets the reason and can always add the entry by hand. Every Type can be tracked without a source, totals included.
- Without a Comic Vine key, Comic Vine delivers nothing; the comic search runs with the other two and says which source was missing.
- A refresh never empties a field: a field no source delivers right now keeps its value. It never lowers an episode count and never removes a season. Only an explicit refresh of one card replaces its cover.
- A feature whose only source is unavailable is shown disabled, with the reason. Without a TMDB key the collection button is shown on every film, disabled.
- A failed fetch is retried after a while: a network failure after 1 hour, a title not found after 7 days, a missing key only once a key changes, a rating after 30 days. A found value is final, except the rating. A network failure is never stored as "not found": when one source fails while another answers, a field the failed source delivers is retried after 1 hour, a held rating (votes, Rotten Tomatoes) is not replaced by a lesser one, and a note that has seasons keeps them untouched.
- Seasons match by name, else a generically named season of the note ("Season 2") matches the source's season number, so a source with its own season names adds no second copy.
- Pacing, in the code as constants: Tenrai requests 400 ms apart. Comic Vine requests one at a time, 1000 ms apart, because of its hourly limit and burst blocking. Wikidata requests one at a time, 500 ms apart: Wikimedia answered 429 after about five requests in a burst, and one search costs up to three. A `Retry-After` of a busy Wikidata (429 or 503, 5 s without the header, at most 60 s) holds back the next request. The add dialog debounces typing by 600 ms, and a Wikidata search that a newer one has replaced stops asking.
- A busy Wikidata is not waited for in a search: it is skipped and named, like a missing key.
- OMDb needs one request per season and allows 1000 requests a day, so it is asked for seasons only when neither TMDB nor Cinemeta has them.
- A write the sources make to a note first writes queued episode clicks, so no click is lost.
- On unload, background fetches that have not started are dropped and a running "Refresh all titles" stops after the title in flight.
- The OMDb key and the Comic Vine key are part of the request address by the providers' design. Hoard's own errors never carry them, but the developer console logs a failed request with its address.
- Totals of running series are often unknown at the source. A total may be unknown or set by hand.

## The comics search

The user often does not know which source lists a title. The add dialog searches all available comic sources at once. Hits are one section in the order Tenrai, Comic Vine, Wikidata; the meta line names author, year and source. The entry is a `Comic` whatever the source.

- Hits are not merged by title. The one exception: a Wikidata hit whose Comic Vine id equals the id of a Comic Vine hit of the same search is dropped.
- "Already in library" matches by source id, else by exact title, within the comics only. A MyAnimeList manga id is not an anime id; see `comics.md`.
- A pasted link may be MyAnimeList manga, AniList manga (resolved to the MyAnimeList id), a Comic Vine volume or a Wikidata item. An AniList manga without a MyAnimeList id cannot be added this way; a Comic Vine link without a key says so.

## What the sources write to a comic note

Only additive, without stamping `Date Modified`: the source ids, the cover when the note has none, `Total Chapters` raised and never lowered or emptied, and, only for a comic tracked by volumes, missing volumes added up to the source's count. Volumes are never removed and ticks never touched. Only the explicit "refresh cover" of a card replaces a set cover.

Everything else (the source's author, publisher, source kind, totals, cover address) lives in the device cache under `mal-manga:<id>`, `comicvine:<id>` or `wikidata:<id>`, not synchronised. The author of the source is never written to the note; see `comics.md`.

## Source kind and Category

A source reports a Source kind (see `context.md`). How fine the user wants to classify is the user's choice: the settings hold one Category per Source kind, used to prefill the Category when an entry is added.

- Default is fine-grained: each Source kind (Manga, Manhwa, Manhua, One-shot, Doujinshi, Comic, Graphic novel, Webcomic, Comic strip) maps to a Category of the same name.
- A user who sees no difference maps several Source kinds to one Category, or to none.
- The mapping only prefills, and the add dialog lets the user change it. Changing the mapping does not rewrite existing entries.
- No source knows the format "webtoon"; the user adds that Category himself.

## Attribution

The required notices of the sources are listed in the README and nowhere else. The key belongs to the user, who is the party using the API. Each entry keeps the URL of its source as a property.
