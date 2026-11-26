import { ApiError } from './apiError';
import type { ComicDetails, ComicHit, SourceKind } from './comicTypes';
import { creditNames } from './fields';
import type { Http } from './http';
import { createThrottle, getJson } from './http';
import { httpsOrEmpty } from './httpsUrl';
import { at, readList, readOptionalNumber, readRecord, readString } from '../domain/read';

/*
 * Wikidata client for comic series, recorded against the live API (see fixtures/wikidata-*.json).
 *
 * Why this route: `action=query&list=search` with `haswbstatement:P31=Q…|P31=Q…` restricts by class inside the
 * search request itself and answers in well under a second, where SPARQL with the entity-search service is slow and
 * times out under load. The search answers ids only, so a search costs three requests (search, `wbgetentities` for
 * labels and claims, `wbgetentities` for the labels of the people) and a details lookup three as well (entity, labels
 * of people and publisher, the Wikipedia lead image). The last request of each is skipped when it has nothing to ask.
 *
 * Classes (P31 values; each verified by looking the item up):
 *   Q14406742 comic book series, Q3297186 limited series (a comic book series of predetermined length),
 *   Q2831984 comic book album  -> Comic        Q725377 graphic novel -> Graphic novel
 *   Q213369 webcomic -> Webcomic               Q838795 comic strip   -> Comic strip
 *   Q21198342 manga series -> Manga            Q74262765 manhwa series -> Manhwa
 * Wikidata has no manhua series class (Q754669 is the style, not a series class), so none is searched.
 *
 * Properties: P31 instance of; P50 author, P110 illustrator, P58 screenwriter, P170 creator (people, in that order);
 * P577 publication date, P571 inception, P580 start time (dates); P123 publisher; P5905 Comic Vine ID, whose value
 * carries the Comic Vine type prefix ("4050-4008" is volume 4008); P18 image is never read, it is often a photo.
 *
 * Cover: the lead image of the English Wikipedia article (`prop=pageimages`; `pilicense=any`, because a cover is a
 * non-free image that the default licence filter hides). A series without an article has no cover.
 *
 * Etiquette: Wikimedia asks for a descriptive User-Agent. Obsidian's `requestUrl` is not known to pass one on, and the
 * client name must not carry a person, so the generic name goes in `Api-User-Agent`, the header Wikimedia reads when a
 * browser-like caller cannot set the real one. The service answers 429 with `Retry-After` when a client is too fast
 * (seen after a handful of requests in a burst); it is honoured below.
 */

const WIKIDATA_API = 'https://www.wikidata.org/w/api.php';
const WIKIPEDIA_API = 'https://en.wikipedia.org/w/api.php';
const HEADERS = { 'Api-User-Agent': 'hoard-obsidian-plugin' };

const CLASS_KINDS: Readonly<Record<string, SourceKind>> = {
    Q14406742: 'Comic',
    Q3297186: 'Comic',
    Q2831984: 'Comic',
    Q725377: 'Graphic novel',
    Q213369: 'Webcomic',
    Q838795: 'Comic strip',
    Q21198342: 'Manga',
    Q74262765: 'Manhwa',
};

/** Role properties in the order their people are listed. */
const PEOPLE_PROPS = ['P50', 'P110', 'P58', 'P170'] as const;
/** Date properties in the order they decide. */
const DATE_PROPS = ['P577', 'P571', 'P580'] as const;

const SEARCH_LIMIT = 10;
const ENTITY_LIMIT = 50;
const PEOPLE_PER_ITEM = 10;
const QID = /^Q\d+$/;
const DEFAULT_WAIT_MS = 5000;
const MAX_WAIT_MS = 60_000;

type Raw = Record<string, unknown>;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => window.setTimeout(resolve, ms));

/** Per transport: until when Wikimedia asked us to hold back. */
const busyUntil = new WeakMap<Http, number>();

const isBusyStatus = (status: number): boolean => status === 429 || status === 503;

/** Seconds from `Retry-After` (a date form counts as absent), kept between one millisecond and a minute. */
function waitFrom(retryAfter: string | undefined): number {
    const seconds = Number(retryAfter);
    if (retryAfter === undefined || retryAfter.trim() === '' || !Number.isFinite(seconds)) return DEFAULT_WAIT_MS;
    return Math.min(Math.max(seconds * 1000, 1), MAX_WAIT_MS);
}

/** The transport as the shared `getJson` sees it, noting a busy answer for the next request. */
function noting(http: Http): Http {
    return async (req) => {
        const res = await http(req);
        if (isBusyStatus(res.status)) busyUntil.set(http, Date.now() + waitFrom(res.headers?.['retry-after']));
        return res;
    };
}

/** Rate-limited or overloaded: the service is busy, which a search reads as "no result". */
const isBusy = (err: unknown): boolean => err instanceof ApiError && (err.reason === 'rate-limited' || err.status === 503);

async function getWikimedia(http: Http, url: string): Promise<unknown> {
    const wait = (busyUntil.get(http) ?? 0) - Date.now();
    if (wait > 0) await sleep(wait);
    return getJson(noting(http), 'wikidata', url, { headers: HEADERS });
}

/** True while Wikimedia asked this transport to hold back (`Retry-After` of a busy answer not yet over). */
export function wikidataBusy(http: Http): boolean {
    return (busyUntil.get(http) ?? 0) > Date.now();
}

/** One GET of the client. */
type Get = (url: string) => Promise<unknown>;

/** How the requests of one call go out: through `queue` (one at a time, spaced), and only while `live` holds. */
export interface WikidataPace {
    queue?: <T>(task: () => Promise<T>) => Promise<T>;
    /** Asked right before each request: a search that is no longer wanted stops instead of asking on. */
    live?: () => boolean;
}

function getterOf(http: Http, pace: WikidataPace = {}): Get {
    const queue = pace.queue ?? (<T>(task: () => Promise<T>): Promise<T> => task());
    const live = pace.live ?? ((): boolean => true);
    return (url) => queue(() => (live() ? getWikimedia(http, url) : Promise.reject(new ApiError('wikidata', 'network', 'wikidata search superseded'))));
}

/**
 * Sends one task at a time, each starting at least `gapMs` after the one before started. A busy answer makes the next
 * request wait for its `Retry-After` (see `getWikimedia`).
 */
export function createWikidataQueue(gapMs = 0): <T>(task: () => Promise<T>) => Promise<T> {
    return createThrottle(gapMs);
}

const urlOf = (base: string, params: Record<string, string>): string =>
    `${base}?${Object.entries(params).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;

/** `wbgetentities` answers keyed by id; entries that are no record or are missing are left out. */
async function entitiesOf(get: Get, ids: readonly string[], props: string): Promise<Map<string, Raw>> {
    const found = new Map<string, Raw>();
    for (let from = 0; from < ids.length; from += ENTITY_LIMIT) {
        const params: Record<string, string> = { action: 'wbgetentities', ids: ids.slice(from, from + ENTITY_LIMIT).join('|'), props };
        if (props.includes('sitelinks')) params.sitefilter = 'enwiki';
        const json = await get(urlOf(WIKIDATA_API, { ...params, languages: 'en', format: 'json' }));
        for (const [id, entry] of Object.entries(readRecord(at(json, 'entities')))) {
            const item = readRecord(entry);
            if (QID.test(id) && item.missing === undefined && Object.keys(item).length > 0) found.set(id, item);
        }
    }
    return found;
}

/** The first label of an item or '' (English is asked for, so it is the one that comes back). */
function labelOf(item: Raw): string {
    const first = Object.values(readRecord(item.labels))[0];
    return readString(at(first, 'value')).trim();
}

/** Ids an item names under a property, without deprecated statements. */
function linkedIds(item: Raw, prop: string): string[] {
    return readList(at(item, 'claims', prop), (statement) => {
        if (at(statement, 'rank') === 'deprecated') return undefined;
        const id = at(statement, 'mainsnak', 'datavalue', 'value', 'id');
        return typeof id === 'string' && QID.test(id) ? id : undefined;
    });
}

const peopleIds = (item: Raw): string[] =>
    [...new Set(PEOPLE_PROPS.flatMap((prop) => linkedIds(item, prop)))].slice(0, PEOPLE_PER_ITEM);

/** Labels of the given items, in as many requests as the 50-per-request limit needs. */
async function labelsOf(get: Get, ids: readonly string[]): Promise<Map<string, string>> {
    const labels = new Map<string, string>();
    const items = ids.length > 0 ? await entitiesOf(get, [...new Set(ids)], 'labels') : new Map<string, Raw>();
    for (const [id, item] of items) labels.set(id, labelOf(item));
    return labels;
}

const namesOf = (ids: readonly string[], labels: ReadonlyMap<string, string>): string[] =>
    creditNames(ids.map((id) => labels.get(id) ?? ''));

/** The Comic Vine id out of "4050-4008" (or a bare number); 0 when it is none. */
function comicVineIdOf(item: Raw): number {
    for (const statement of readList(at(item, 'claims', 'P5905'), (s) => s)) {
        const match = /^(?:\d+-)?(\d+)$/.exec(readString(at(statement, 'mainsnak', 'datavalue', 'value')).trim());
        const id = Number(match?.[1]);
        if (Number.isSafeInteger(id) && id > 0) return id;
    }
    return 0;
}

function kindOf(item: Raw): SourceKind | '' {
    for (const cls of linkedIds(item, 'P31')) {
        const kind = CLASS_KINDS[cls];
        if (kind) return kind;
    }
    return '';
}

interface WikiDate { year: string; day: string }

/** A time value as a year, and as a full date when its precision is a day; undefined for coarser than a year. */
function wikiDate(statement: unknown): WikiDate | undefined {
    const value = at(statement, 'mainsnak', 'datavalue', 'value');
    const time = /^\+(\d{4})-(\d{2}-\d{2})T/.exec(readString(at(value, 'time')));
    const precision = readOptionalNumber(at(value, 'precision')) ?? 0;
    if (!time || precision < 9) return undefined;
    return { year: time[1] ?? '', day: precision >= 11 ? `${time[1]}-${time[2]}` : '' };
}

/** Year of the first date property that has one (its earliest value); the first exact day among the properties. */
function datesOf(item: Raw): { year: string; releaseDate: string } {
    let year = '';
    let day = '';
    for (const prop of DATE_PROPS) {
        const dates = readList(at(item, 'claims', prop), wikiDate).sort((a, b) => (a.year + a.day).localeCompare(b.year + b.day));
        if (year === '') year = dates[0]?.year ?? '';
        if (day === '') day = dates.find((d) => d.day !== '')?.day ?? '';
    }
    return { year, releaseDate: day || year };
}

function hitOf(id: string, item: Raw, labels: ReadonlyMap<string, string>): ComicHit | null {
    const title = labelOf(item);
    if (!title) return null;
    return {
        source: 'wikidata', malId: 0, comicVineId: comicVineIdOf(item), wikidataId: id, title,
        authors: namesOf(peopleIds(item), labels), year: datesOf(item).year, coverUrl: '', kind: kindOf(item),
    };
}

function searchUrl(text: string): string {
    const classes = Object.keys(CLASS_KINDS).map((cls) => `P31=${cls}`).join('|');
    return urlOf(WIKIDATA_API, {
        action: 'query', list: 'search', srsearch: `${text} haswbstatement:${classes}`, srlimit: String(SEARCH_LIMIT), format: 'json',
    });
}

/** Comic series, graphic novels, webcomics, comic strips and albums matching `query`; `[]` when the service is busy. */
export async function searchWikidata(http: Http, query: string, pace?: WikidataPace): Promise<ComicHit[]> {
    const text = query.trim();
    if (!text) return [];
    const get = getterOf(http, pace);
    try {
        const json = await get(searchUrl(text));
        const ids = readList(at(json, 'query', 'search'), (row) => {
            const id = at(row, 'title');
            return typeof id === 'string' && QID.test(id) ? id : undefined;
        });
        if (ids.length === 0) return [];
        const items = await entitiesOf(get, ids, 'labels|claims');
        const labels = await labelsOf(get, [...items.values()].flatMap(peopleIds));
        return ids.flatMap((id) => {
            const item = items.get(id);
            const hit = item ? hitOf(id, item, labels) : null;
            return hit ? [hit] : [];
        });
    } catch (err) {
        if (isBusy(err)) return [];
        throw err;
    }
}

const articleUrl = (title: string): string => `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;

/** The lead image of an English Wikipedia article, without the tracking query; '' when it has none or cannot be read. */
async function leadImage(get: Get, title: string): Promise<string> {
    try {
        const json = await get(urlOf(WIKIPEDIA_API, {
            action: 'query', prop: 'pageimages', piprop: 'thumbnail', pithumbsize: '600', pilicense: 'any', titles: title, redirects: '1', format: 'json',
        }));
        const page = Object.values(readRecord(at(json, 'query', 'pages')))[0];
        return httpsOrEmpty(readString(at(page, 'thumbnail', 'source')).split('?')[0]);
    } catch {
        return '';
    }
}

/** The full record of an item; null for an id that is none or unknown. A busy answer is an error. */
export async function wikidataDetails(http: Http, qid: string, pace?: Pick<WikidataPace, 'queue'>): Promise<ComicDetails | null> {
    if (!QID.test(qid)) return null;
    const get = getterOf(http, pace);
    const item = (await entitiesOf(get, [qid], 'labels|claims|sitelinks')).get(qid);
    const title = item ? labelOf(item) : '';
    if (!item || !title) return null;
    const publisherIds = linkedIds(item, 'P123');
    const people = peopleIds(item);
    const labels = await labelsOf(get, [...people, ...publisherIds]);
    const article = readString(at(item, 'sitelinks', 'enwiki', 'title'));
    const dates = datesOf(item);
    return {
        source: 'wikidata', malId: 0, comicVineId: comicVineIdOf(item), wikidataId: qid, title,
        authors: namesOf(people, labels), year: dates.year, releaseDate: dates.releaseDate,
        coverUrl: article ? await leadImage(get, article) : '', kind: kindOf(item),
        publisher: namesOf(publisherIds, labels)[0] ?? '', url: article ? articleUrl(article) : `https://www.wikidata.org/wiki/${qid}`,
        totalChapters: 0, totalVolumes: 0,
    };
}
