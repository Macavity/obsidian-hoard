# Data sources

## Principle

Each Type uses the best source available. Working without a key is a bonus, not a goal: a free key is a fair thing to ask of the user.

## Sources per Type

| Type | Sources | Key |
|---|---|---|
| `Anime` | Tenrai (MyAnimeList data) | none |
| `Manga` | Tenrai (MyAnimeList data); covers manga, manhwa and manhua | none |
| `Comic` | Comic Vine, Wikidata | Comic Vine needs a key, Wikidata none |
| `Movie`, `Series` | TMDB, OMDb, Cinemeta | TMDB and OMDb need a key, Cinemeta none |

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

For `Comic`: Comic Vine, then Wikidata. Issue counts come from Comic Vine only.

Wikidata was chosen over Open Library because it lists a comic as a series, with start year, authors and publisher of the series; Open Library lists single volumes and editions. What the Wikidata client must do:

- Search by class: comic book series, limited series, graphic novel, comic strip, comic album and webcomic.
- Read authors from writer, illustrator, screenwriter and creator; read the year from the date properties, not from the description text.
- Take the cover from the lead image of the Wikipedia article. The image property of the item is often a photo, not a cover.
- Send requests one at a time, debounce the search, honour `Retry-After` on a 429 and treat a busy answer as "no result".

The IMDb id joins the three film sources. The TMDB id is stored as well.

**No guessing.** Source data is fetched only for an entry that has a source id, as a property or derivable from its link. There is no background search by title.

The settings explain what each key adds; that explanation is this ranking.

## When a source fails

Fallback is the same rule. A source that is down, over its limit or has an invalid key is skipped for that request, and the next one in the ranking delivers. The user is told which source was missing.

- If no source delivers, the user gets the reason and can always add the entry by hand. Every Type can be tracked without a source, totals included.
- A refresh never empties a field: a field no source delivers right now keeps its value. It never lowers an episode count and never removes a season. Only an explicit refresh of one card replaces its cover.
- A feature whose only source is unavailable is shown disabled, with the reason. Without a TMDB key the collection button is shown on every film, disabled.
- A failed fetch is retried after a while: a network failure after 1 hour, a title not found after 7 days, a missing key only once a key changes, a rating after 30 days. A found value is final, except the rating. A network failure is never stored as "not found": when one source fails while another answers, a field the failed source delivers is retried after 1 hour, a held rating (votes, Rotten Tomatoes) is not replaced by a lesser one, and a note that has seasons keeps them untouched.
- Seasons match by name, else a generically named season of the note ("Season 2") matches the source's season number, so a source with its own season names adds no second copy.
- OMDb needs one request per season and allows 1000 requests a day, so it is asked for seasons only when neither TMDB nor Cinemeta has them.
- A write the sources make to a note first writes queued episode clicks, so no click is lost.
- On unload, background fetches that have not started are dropped and a running "Refresh all titles" stops after the title in flight.
- The OMDb key is part of the request address by OMDb's design. Hoard's own errors never carry it, but the developer console logs a failed request with its address.
- Totals of running series are often unknown at the source. A total may be unknown or set by hand.

## The comics search

The user often does not know which source lists a title. The add dialog of the Comics tab searches all comic sources at once, and the Type follows from the hit: a hit from Tenrai is a `Manga`, a hit from Comic Vine or Wikidata is a `Comic`.

Novels and light novels are filtered out of the Tenrai hits.

## Source kind and Category

A source reports a Source kind (see `context.md`). How fine the user wants to classify is the user's choice: the settings hold one Category per Source kind, used to prefill the Category when an entry is added.

- Default is fine-grained: each Source kind maps to a Category of the same name.
- A user who sees no difference maps several Source kinds to one Category, or to none.
- The mapping only prefills, and the add dialog lets the user change it. Changing the mapping does not rewrite existing entries.
- No source knows the format "webtoon"; the user adds that Category himself.

## Attribution

The required notices of the sources are listed in the README and nowhere else. The key belongs to the user, who is the party using the API. Each entry keeps the URL of its source as a property.
