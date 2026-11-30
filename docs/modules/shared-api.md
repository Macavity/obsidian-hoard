---
type: Module
title: Shared API clients
description: Which client in src/shared/api talks to which service, how a failure is classified, how requests are paced, and how to add a source.
source:
  - src/shared/api/http.ts
  - src/shared/api/apiError.ts
  - src/shared/api/lookup.ts
  - src/shared/api/apiCheckQueue.ts
  - src/shared/api/tmdbApi.ts
  - src/shared/api/omdbApi.ts
  - src/shared/api/cinemetaApi.ts
  - src/shared/api/tenraiApi.ts
  - src/shared/api/comicVineApi.ts
  - src/shared/api/wikidataApi.ts
  - src/shared/api/openLibraryApi.ts
  - src/shared/api/bookTypes.ts
  - src/modules/books/services/BookGateway.ts
  - src/app/wiring/bookSources.ts
source_commit: 1baa9b72a345569ddf7ca70d277741dd3b924ce2
---

# Shared API clients (`src/shared/api/`)

Pure functions, one file per service. A client takes the transport (`Http`) and its key as arguments, maps the raw
answer to a shared record type and throws an `ApiError`. It knows no ranking, no cache and no Obsidian: the
gateways (`SourceGateway`, `ComicGateway`, `BookGateway`, see [source refresh](../flows/source-refresh.md)) are the only callers
besides the key tests in `src/app/wiring/sources.ts`. Why these sources and this ranking:
[data-sources.md](../data-sources.md).

## Transport and helpers

| File | What it holds |
|---|---|
| `http.ts` | `Http` type (resolves for every status, rejects only without an answer). `getJson` / `postJson`: 8 s timeout (`API_TIMEOUT_MS`), non-2xx → `httpError`, broken JSON → `parse`. `missingAsNull` turns a `not-found` error into `null`. `createThrottle(gapMs)`: one task at a time, starts at least `gapMs` apart. |
| `apiError.ts` | `ApiError` (`source`, `reason`, `status`, `providerMessage`), `httpError` (status + body → reason), `lookupOfError` (reason → lookup outcome), `isKeylessSource`. |
| `lookup.ts` | `LookupResult<T>` = `found` / `notfound` / `failed` / `nokey`; `attempt` (call → result), `firstFound`, `checkResultOf` (result → `ApiCheckResult` `ok` / `notfound` / `transient` / `nokey` for the cache). |
| `apiCheckQueue.ts` | `ApiCheckQueue`: background tasks, at most 2 at once, starts 250 ms apart (constructor defaults); `stop()` drops waiting tasks. |
| `fields.ts` | Field helpers shared by the clients: `SEARCH_LIMIT` (27), `youtubeUrl`, `datePart`, `startYear`, `creditNames` (trimmed, unique, max 10), `isImdbId`, `imdbUrl`, `positiveId`, `hitOf`, `detailsOf`. |
| `httpsUrl.ts` | `httpsOrEmpty`: a URL from an answer is kept only when it is `https:`. |
| `mediaTypes.ts` | `MediaKind` (`movie` / `series` / `anime`), `MediaHit`, `MediaDetails` (with optional `failed` sources), `SourceSeason`, `SourceRating` (`imdb` / `rt` / `mal`). |
| `comicTypes.ts` | `ComicSource` (`tenrai` / `comicvine` / `wikidata`), `SOURCE_KINDS`, `ComicHit`, `ComicDetails`. |
| `bookTypes.ts` | `BookHit` (work id, title, authors, year, cover, ISBNs, median page count), `BookDetails` (plus the work's link). |
| `fixtures/` | Recorded answers per service (`*.json`) and `fakeHttp.ts`: routes matched by URL substring, unmatched → 404, `calls` records the requests. |

The real transport is `obsidianHttp` in `src/app/wiring/sources.ts` (Obsidian's `requestUrl` with `throw: false`,
header names lower-cased). Clients never import it.

## Clients

| File | Service, key | Exports |
|---|---|---|
| `tmdbApi.ts` | TMDB v3; key as bearer header, never in the address; no key → `no-key` without a request | `searchTmdb` (pages until 27 hits), `tmdbDetails` (one request with `append_to_response=videos,credits,external_ids`), `tmdbFindByImdb`, `tmdbCollectionOf`, `tmdbCollection`, `testTmdbKey` |
| `omdbApi.ts` | OMDb; key in the query (`apikey`) | `searchOmdb`, `omdbDetails(http, key, imdbId, needSeasons)` (one extra request per season, at most 40, only when `needSeasons()` says so), `testOmdbKey` |
| `cinemetaApi.ts` | Cinemeta (`v3-cinemeta.strem.io`), keyless | `searchCinemeta`, `cinemetaDetails` (a record without top-level `year` is treated as "not ours": Cinemeta answers an id asked under the wrong kind with an unrelated title) |
| `tenraiApi.ts` | Tenrai, Jikan v4 schema, keyless | `resolveTenraiEndpoint(custom, key)`, `searchTenrai`, `tenraiDetails` (anime), `searchTenraiManga`, `tenraiMangaDetails` (novels dropped), `testTenrai`, `TENRAI_BASE`, `TENRAI_GAP_MS` (400) |
| `comicVineApi.ts` | Comic Vine; key in the query (`api_key`); without a key no request is sent (search → `[]`, details → `null`) | `searchComicVine`, `comicVineDetails`, `pingComicVine` |
| `wikidataApi.ts` | Wikidata + English Wikipedia (cover), keyless, header `Api-User-Agent` | `searchWikidata(http, query, pace?)`, `wikidataDetails`, `wikidataBusy`, `createWikidataQueue`, `WikidataPace` |
| `openLibraryApi.ts` | Open Library, keyless; every call is a GET of `search.json` with `fields` trimming the answer; nothing that names a person is sent | `searchOpenLibrary` (works, at most 10), `openLibraryWork` (`q=key:/works/<id>`; a malformed id sends no request), `openLibraryByIsbn` (`isbn=`; a malformed ISBN sends no request), `coverUrlOf` |
| `anilistLink.ts` | AniList GraphQL, keyless; link resolver only | `malIdOfAniList` (anime, 0 = none), `anilistMangaToMal` (manga, `null` = none) |

`resolveTenraiEndpoint` accepts only an https base without query, hash or login; anything else falls back to the
default (`valid: false`). The optional key becomes a bearer header only for a custom host, never for Tenrai's own.
The API contracts are in the header comments of `comicVineApi.ts`, `wikidataApi.ts` and `openLibraryApi.ts`. A non-2xx answer of Open Library goes through `httpError` like any other; the service has no key, so a 403 is an outage, not a bad credential (`openlibrary` is in `KEYLESS_SOURCES`).

## Error classification

`httpError` walks `HTTP_RULES` in `apiError.ts`; the first matching rule decides, no match is `http`:

1. 401/403 from a keyless source (`tenrai`, `anilist`, `cinemeta`, `wikidata`) without a credential sent → `server`.
2. 401/403 from OMDb with "limit" in the body → `rate-limited`.
3. 401/403 → `auth`. 429 → `rate-limited`. 404 → `not-found`. ≥ 500 → `server`.

Other reasons are set by the callers: `network` (timeout, no answer; `http.ts`), `parse`, `no-key` (TMDB and OMDb
clients). Three services report failures in a 200 body, which the client reads itself: OMDb (`Response: "False"`:
"limit" → `rate-limited`, "key" → `auth`, anything else is a miss → `null`), Comic Vine (`status_code` 100 → `auth`,
101 → `not-found`, 107 → `rate-limited`, other → `http`; HTTP 420 → `rate-limited`), AniList (`errors[0].message`
→ `rate-limited` or `http`).

`lookupOfError` maps a reason for the gateways: `no-key` and `auth` → `nokey`; `not-found` → `notfound`; everything
else → `failed`. Errors never carry the request address or the transport's message, because either may hold a key.
User text comes from the reason (`src/shared/i18n/apiErrorText.ts`), `providerMessage` is the service's own wording.

## Pacing

Two independent mechanisms:

- **Per service**, `createThrottle`: Tenrai 400 ms (`TENRAI_GAP_MS`; one throttle shared by watchlist and comics,
  built in `wireSources` as `tenraiPace`), Comic Vine 1000 ms and Wikidata 500 ms (`COMIC_VINE_GAP_MS`,
  `WIKIDATA_GAP_MS` in `ComicGateway.ts`), Open Library 1000 ms (`OPEN_LIBRARY_GAP_MS` in `BookGateway.ts`; its own throttle, built in `wireBookSources`). The timeout of every request is 8 s (`API_TIMEOUT_MS`). TMDB, OMDb, Cinemeta and AniList are not throttled.
- **Background work**, `ApiCheckQueue`: the refresh services run cover and due-field fetches through it.

Wikidata additionally honours `Retry-After`: a 429 or 503 sets `busyUntil` for that transport (5 s without the
header, 1 ms to 60 s with it); the next request waits, and `wikidataBusy(http)` lets the gateway skip the source
instead. `WikidataPace.live` is asked before each request, so a superseded search stops (rejects with `network`).
`searchWikidata` answers `[]` when busy; `wikidataDetails` throws.

## Adding a source

1. Add its name to `ApiSource` in `apiError.ts` (and to `KEYLESS_SOURCES` when it takes no key); add a special
   status rule to `HTTP_RULES` above the general one for that status.
2. Write `<name>Api.ts`: `getJson`/`postJson` only, map with `hitOf`/`detailsOf` (or the comic types), `null` for an
   unknown id via `missingAsNull`, URLs through `httpsOrEmpty`. Record fixtures and test with `fakeHttp`.
3. Wire it into the gateway and the ranking of its owner: `SEARCH_ORDER`, `compose` and `couldDeliver` in
   `src/modules/watchlist/domain/ranking.ts`, or `ComicSource`, `ORDER` and `RANK` for comics; the books have one source and no ranking, a second one would be added in `BookGateway`. A throttle, if the
   service needs one, goes into the gateway.
4. A keyed source also needs a secret and a settings row: see [settings module](settings.md) and
   [storage](../architecture/storage.md). Record the decision in [data-sources.md](../data-sources.md).
