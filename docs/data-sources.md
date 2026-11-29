---
type: Decision
title: Data sources
description: Which sources serve which Type, why each field has a fixed ranking, and the rules a fetch must keep when a source fails.
source:
  - src/modules/watchlist/domain/ranking.ts
  - src/modules/watchlist/services/SourceGateway.ts
  - src/modules/watchlist/services/SourceRefreshService.ts
  - src/modules/comics/services/ComicGateway.ts
  - src/modules/comics/services/ComicRefreshService.ts
  - src/modules/comics/domain/ranking.ts
  - src/shared/services/SourceCache.ts
  - src/shared/api/wikidataApi.ts
  - src/shared/api/comicVineApi.ts
  - src/shared/api/tenraiApi.ts
  - src/modules/books/services/BookGateway.ts
  - src/modules/books/services/BookRefreshService.ts
  - src/modules/books/domain/sourceMerge.ts
  - src/shared/api/openLibraryApi.ts
  - src/shared/api/bookTypes.ts
  - docs/values.md
source_commit: 1baa9b72a345569ddf7ca70d277741dd3b924ce2
---

# Data sources

This page holds the decisions. How the code carries them out: [shared-api](modules/shared-api.md) (clients, errors,
pacing), [source refresh](flows/source-refresh.md) (triggers, note versus cache, retry), [add a title](flows/add-title.md)
(search and links).

## Principle

Each entry uses the best sources available. Working without a key is a bonus, not a goal: a free key is a fair
thing to ask of the user.

## Sources per Type, and per id for comics

| Type | Sources | Key |
|---|---|---|
| `Anime` | Tenrai (MyAnimeList data) | none |
| `Movie`, `Series` | TMDB, Cinemeta, OMDb | TMDB and OMDb need a key, Cinemeta none |
| `Comic` | Tenrai (MyAnimeList manga data), Comic Vine, Wikidata, by the ids of the entry | Comic Vine needs a key, the others none |
| `Book` | Open Library, by work id or ISBN | none |

A comic's source is decided by its ids, not by a Type: data is fetched for every source id the entry has (the
properties `MAL ID`, `Comic Vine ID`, `Wikidata ID`, or the one its link points at).

- The Tenrai endpoint is a setting with a default (`tenraiEndpoint`, empty = `https://api.tenrai.org/v1`), so another
  service with the same Jikan v4 schema can take over without a release. Only an https address without query, hash
  or login is used. An optional key for it is a device secret, sent as a bearer token to a custom host only, never
  to Tenrai's.
- AniList is only a link resolver: a pasted AniList anime or manga link is turned into a MyAnimeList id, and the
  data comes from Tenrai. It is never searched. An AniList entry without a MyAnimeList id cannot be added this way.
- There is no client for Metron, Grand Comics Database, MangaDex, Kitsu, MangaUpdates or Google Books. Open Library serves the books only; the comics do not use it (see below).

## Composed data

There is no "active source". Every available source contributes: the keyless ones always, a keyed one as soon as
its key is set. Each field has a fixed ranking, and the first source that delivers a value wins. The ranking is
code (`watchlist/domain/ranking.ts`, `comics/domain/ranking.ts`), not a setting.

For `Movie` and `Series` (details are composed; a search shows the hits of the first source in this order that answers):

| Field | Ranking |
|---|---|
| Search, title, release date, poster, link, runtime, seasons and episodes, cast, director | TMDB, Cinemeta, OMDb |
| Trailer | TMDB, Cinemeta (OMDb has none) |
| Studios, collections | TMDB only |
| IMDb rating | OMDb, Cinemeta |
| Rotten Tomatoes score | OMDb only |

For `Anime` everything comes from Tenrai (`/anime/{id}/full`: details and relations in one request): studios,
trailer, MAL score, and the seasons. Tenrai delivers no director or cast, so an anime never asks for credits.

On MyAnimeList each season (often each cour) is its own entry. A **root** note (its entry is TV or ONA and has no
TV/ONA `Prequel`) follows the `Sequel` chain through any media type, at most 15 links, each request through the
400 ms Tenrai pacing. Every TV/ONA link with a known episode count becomes `Season N` (N = position among the TV/ONA
links; a skipped link without count still counts), with the link's start date. Cover, score, studio, trailer,
runtime and link come from the root entry only. A non-root note keeps one season. Not done: TMDB/Cinemeta-style
grouping, merging separate part notes, syncing progress between a root and a part note (progress may exist twice),
parts without a known episode count (added on a later refresh), branches (the first TV/ONA sequel wins, else the first of any type), the order of a part added later (it goes to
the end, like any added season).

The community rating is the IMDb rating, the Rotten Tomatoes score and the MAL score. No TMDB rating is read.
Cinemeta gives no vote count, so a rating from it has no votes.

The IMDb id joins the three film sources: TMDB is asked first (by its own id, else found through the IMDb id) and
its answer supplies the IMDb id for Cinemeta and OMDb when the entry has none. Missing ids are written to the note.

For `Comic`:

| Field | Ranking |
|---|---|
| Cover, author, release date, link | Tenrai, Comic Vine, Wikidata |
| Total chapters | Tenrai, Comic Vine (issue count) |
| Number of volumes | Tenrai only |
| Source kind | Tenrai (Manga, Manhwa, Manhua, One-shot, Doujinshi), Comic Vine (always "Comic"), Wikidata (class of the item) |
| Publisher | Tenrai (first serialization), Comic Vine, Wikidata; kept in the cache and shown in the detail view under the author |

**Wikidata** was chosen over Open Library for the comics because it lists a comic as a series, with start year, authors and
publisher of the series; Open Library lists works and editions, which is what a book is. What the client does (details and the
reason for the search route in the header comment of `src/shared/api/wikidataApi.ts`):

- Search by class (`P31`): comic book series, limited series, comic book album (→ Comic), graphic novel, webcomic,
  comic strip, manga series, manhwa series. Wikidata has no manhua series class, so none is searched.
- Authors from author, illustrator, screenwriter and creator (`P50`, `P110`, `P58`, `P170`), at most ten; the year
  from publication date, inception and start time (`P577`, `P571`, `P580`), not from the description text;
  the publisher from `P123`.
- The cover is the lead image of the English Wikipedia article, fetched with the details only (a search hit has
  none). The item's image (`P18`) is often a photo, never a cover, and is not read. A series without an article has
  no cover.
- The Comic Vine id of an item (`P5905`, value with the type prefix, e.g. `4050-4008`) is read; it is the one join
  between Wikidata and Comic Vine.

**Comic Vine** calls a series a "volume". Base `https://comicvine.gamespot.com/api/`, every call with `api_key` and
`format=json`; search is `search/?resources=volume` (10 hits), detail is `volume/4050-<id>/`. Read from a volume:
name, start year, issue count, publisher, image, link, first issue cover date, and person credits whose role is
writer, artist, penciler or creator. Status code 100 is an invalid key, 101 not found, 107 is assumed to be the rate
limit; HTTP 420 means velocity detection blocked the request. The contract and what could not be checked against
the live API are in the header comment of `src/shared/api/comicVineApi.ts`.

**Tenrai** answers manga search and detail in the Jikan v4 schema. Novels and light novels are filtered out. The
detail is fetched after a hit is picked, because search hits carry no totals.

**No guessing.** Source data is fetched only for an entry that has a source id, as a property or derivable from its
link. There is no background search by title.

For `Book` there is one source, so no ranking: **Open Library**, keyless, [decisions in books.md](books.md). A works search
(`search.json?q=<text>`, ten hits) returns per work the author, first publish year, cover, the median page count over
the editions and the ISBNs of the editions. A work's details are the same route with `q=key:/works/<id>`, an ISBN is
resolved with `search.json?isbn=<isbn>` to the work it belongs to. The cover is `covers.openlibrary.org/b/id/<cover id>-L.jpg`.
A doc leaves out every field it has no value for, so a hit without cover or page count is normal; no match is an empty list
with status 200. The contract is in the header comment of `src/shared/api/openLibraryApi.ts`.

**Why not Google Books.** Without a key its quota is effectively 0 (HTTP 429, limit 0, checked 2026-11-29): it needs a
key from a Google Cloud project, and every search would go to Google, against "Privacy and Security first"
([values.md](values.md)). It can be added later in `BookGateway`, the one place that knows the books' sources.

## When a source fails

Fallback is the same rule as the ranking: a source that fails is skipped for that request and the next one delivers.

- **Search.** Books: the one source fails, the section shows the reason (Open Library is named); a book can always be added by hand. Watchlist: failed sources are named under the results ("… did not answer"); a source without a key
  is passed over silently. Comics: every source that was not asked (no Comic Vine key, Wikidata busy) or failed is
  named. If every asked source fails, the section shows the reason. An entry can always be added by hand; every
  Type can be tracked without a source, totals included.
- **Rejected key.** In a details lookup a rejected key counts like a missing one (`nokey`), not like an outage.
- A refresh never empties a field: a field no source delivers right now keeps its value. It never lowers an
  episode count, a chapter total or removes a season or volume. Only an explicit refresh of one card replaces its cover.
- A feature whose only source is unavailable is shown disabled, with the reason: without a TMDB key every film
  shows the collection button disabled, and a click says why.
- **Retry.** A network failure is due again after 1 hour, a title or value not found after 7 days, a missing key
  only once a key changes, a rating, the seasons with their dates (watchlist) and a comic's details and totals 30 days after the found
  answer, so opening the detail view picks up new seasons or totals. Any other found value is final for background
  fetches; a refresh the user asks for always fetches.
- A network failure is never stored as "not found": when one source fails while another answers, a field the failed
  source could deliver is retried after 1 hour, a held rating (votes, Rotten Tomatoes) is not replaced by a lesser
  one, and a note that has seasons keeps them untouched.
- Seasons match by `MAL ID` (anime), else by name, else a generically named season of the note ("Season 2") matches
  the source's season number, so a source with its own season names adds no second copy.
- A failed link of the anime chain (network): the links before it are merged anyway and the seasons check is
  `transient`: opening the note asks the seasons again after 1 hour, although it has some. A link "not found" ends
  the chain; the result counts as found.
- **Pacing**, as constants in the code: Tenrai requests 400 ms apart (one pace for watchlist and comics). Comic
  Vine one at a time, 1000 ms apart, because of its hourly limit per resource and burst blocking. Open Library one at a time, 1000 ms apart (it asks clients without a key to stay at about one request per
  second). Wikidata one at
  a time, 500 ms apart: Wikimedia answered 429 after about five requests in a burst, and one search costs up to
  three. A `Retry-After` of a busy Wikidata (429 or 503; 5 s without the header, at most 60 s) holds back the next
  request. The add dialog debounces typing by 600 ms, and a Wikidata search that a newer one has replaced stops asking.
- A busy Wikidata is not waited for by the gateway: a search skips and names it, a details lookup counts it as failed.
- OMDb needs one request per season (at most 40), so it is asked for seasons only when neither TMDB nor Cinemeta has them.
- A write the sources make to a note first writes queued episode or chapter clicks, so no click is lost.
- On unload, background fetches that have not started are dropped and a running "Refresh all titles" or "Fetch
  missing source data" (or a tab's "Fetch again") stops after the title in flight.
- The OMDb key and the Comic Vine key are part of the request address by the providers' design; the TMDB key goes
  in a header. Hoard's own errors never carry the address or the transport's message.
- Totals of running titles are often unknown at the source (read as 0). A total may stay unknown or be set by hand.

## The comics search

The user often does not know which source lists a title, so the add dialog searches all available comic sources at
once. Hits are one section in the order Tenrai, Comic Vine, Wikidata; the meta line names up to two authors, the
year and the source (Tenrai is shown as "MyAnimeList"). The entry is a comic whatever the source.

- Hits are not merged by title. The one exception: a Wikidata hit whose Comic Vine id equals the id of a Comic Vine
  hit of the same search is dropped.
- "Already in library" matches by source id, else by exact normalised title, within the comics only. A MyAnimeList
  manga id is not an anime id (cache key `mal-manga:` versus `mal:`); see [comics.md](comics.md).
- A pasted link may be MyAnimeList manga, AniList manga (resolved to the MyAnimeList id), a Comic Vine volume or a
  Wikidata item. An AniList manga without a MyAnimeList id cannot be added this way; a Comic Vine link without a
  key says so.

## What the sources write to a comic note

Only additive, without stamping `Date Modified`: missing source ids, the cover when the note has none,
`Total Chapters` raised and never lowered or emptied, and, only for a comic tracked by volumes, missing volumes
added up to the source's count. Volumes are never removed and ticks never touched. Only the explicit "Refresh
cover" of a card replaces a set cover. Adding a comic writes what the form holds; the sources' answer then goes to
the cache only.

Everything else (the source's author, publisher, source kind, totals, cover address, release date, link) lives in
the device cache, not synchronised, under the comic's first key in ranking order: `mal-manga:<id>`, else
`comicvine:<id>`, else `wikidata:<id>`. The author of the source is never written to the note unless the user
changed it in the form; see [comics.md](comics.md).

## What the source writes to a book note

Only additive, without stamping `Date Modified`: the work id and link when the note has none, the cover when it has
none, and `Total Pages` only while it is 0, never lowered or overwritten; the page count is the median over the editions,
an estimate. Pages read are never touched. Only the explicit "Refresh cover" of a card replaces a set cover. Everything
else (the source's author, year, ISBNs, cover address) lives in the device cache under `openlibrary:<work id>`. A book
known only by its ISBN is resolved through it, gets the work id written, and keeps its retry state under `isbn:<isbn>`
until then. Details: [books.md](books.md).

## Source kind and Category

A source reports a Source kind (see [context.md](context.md)). How fine the user wants to classify is the user's
choice: the settings hold one Category per Source kind (`sourceKindCategories`), used to prefill the Category when a
comic is added from a hit.

- Default is fine-grained: each Source kind (Manga, Manhwa, Manhua, One-shot, Doujinshi, Comic, Graphic novel,
  Webcomic, Comic strip) maps to a Category of the same name.
- A user who sees no difference maps several Source kinds to one Category, or to none (an empty mapping).
- The mapping only prefills, and the add form lets the user change it. Changing the mapping does not rewrite
  existing entries.
- No source reports the format "webtoon"; the user adds that Category himself.

## Attribution

The required notices of the sources are in the [README](../README.md) ("Sources and keys"). The key belongs to the
user, who is the party using the API. The add form prefills an entry's `url` with the page of its source.
