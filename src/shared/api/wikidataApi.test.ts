import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWikidataQueue, searchWikidata, wikidataBusy, wikidataDetails } from './wikidataApi';
import { fakeHttp, type FakeResponse } from './fixtures/fakeHttp';
import type { Http } from './http';
import busy from './fixtures/wikidata-busy.json';
import entity from './fixtures/wikidata-entity.json';
import labels from './fixtures/wikidata-labels.json';
import pageimage from './fixtures/wikidata-pageimage.json';
import search from './fixtures/wikidata-search.json';

/** The recorded answers: Hellblazer (with a Wikipedia article and a Comic Vine id), a series without one, a graphic novel. */
const HELLBLAZER = 'Q1035139';
const NO_ARTICLE = 'Q111601126';
const NOVEL = 'Q5706981';

type Route = [string, FakeResponse];
interface Item { claims: Record<string, unknown>; descriptions?: unknown }
const ENTITIES: Route = ['props=labels%7Cclaims', { body: entity }];
const LABELS: Route = ['props=labels&', { body: labels }];
const SEARCH: Route = ['list=search', { body: search }];
const PAGEIMAGE: Route = ['prop=pageimages', { body: pageimage }];

/** The recorded entity answer, with `change` applied to one item. */
function entitiesWith(id: string, change: (item: Item) => void): Route {
    const copy: { entities: Record<string, Item> } = structuredClone(entity);
    const item = copy.entities[id];
    if (item) change(item);
    return ['props=labels%7Cclaims', { body: copy }];
}

describe('searchWikidata', () => {
    it('finds comic series and carries the Comic Vine id and the kind of the class', async () => {
        const http = fakeHttp([SEARCH, ENTITIES, LABELS]);
        const hits = await searchWikidata(http, 'hellblazer');
        expect(hits.map((h) => h.wikidataId)).toEqual([HELLBLAZER, NO_ARTICLE, NOVEL]);
        expect(hits[0]).toEqual({
            source: 'wikidata', malId: 0, comicVineId: 4008, wikidataId: HELLBLAZER, title: 'Hellblazer',
            authors: ['Alan Moore', 'Jamie Delano', 'Garth Ennis', 'John Ridgway', 'Mark Buckingham', 'Will Simpson'],
            year: '1987', coverUrl: '', kind: 'Comic',
        });
        expect(hits[1]).toMatchObject({ comicVineId: 0, authors: ['James Tynion IV', 'Riley Rossmo'], year: '', kind: 'Comic' });
        expect(hits[2]).toMatchObject({ comicVineId: 0, authors: [], year: '2010', kind: 'Graphic novel' });
    });

    it('restricts by class in the search itself and spends three requests', async () => {
        const http = fakeHttp([SEARCH, ENTITIES, LABELS]);
        await searchWikidata(http, 'hell blazer');
        expect(http.calls).toHaveLength(3);
        const url = decodeURIComponent(http.calls[0]?.url ?? '');
        expect(url).toContain('srsearch=hell blazer haswbstatement:P31=Q14406742|P31=');
        for (const cls of ['Q3297186', 'Q725377', 'Q838795', 'Q2831984', 'Q213369', 'Q21198342', 'Q74262765']) expect(url).toContain(`P31=${cls}`);
    });

    it('sends a generic client name and no credential', async () => {
        const http = fakeHttp([SEARCH, ENTITIES, LABELS]);
        await searchWikidata(http, 'x');
        expect(http.calls.every((c) => c.headers?.['Api-User-Agent'] === 'hoard-obsidian-plugin')).toBe(true);
    });

    it.each([
        ['Q213369', 'Webcomic'], ['Q838795', 'Comic strip'], ['Q2831984', 'Comic'], ['Q3297186', 'Comic'],
        ['Q21198342', 'Manga'], ['Q74262765', 'Manhwa'], ['Q725377', 'Graphic novel'],
    ])('maps class %s to the kind %s', async (cls, kind) => {
        const klass = entitiesWith(HELLBLAZER, (item) => {
            item.claims = { ...item.claims, P31: [{ mainsnak: { snaktype: 'value', property: 'P31', datavalue: { value: { id: cls } } } }] };
        });
        const hits = await searchWikidata(fakeHttp([SEARCH, klass, LABELS]), 'x');
        expect(hits[0]?.kind).toBe(kind);
    });

    it('reads the Comic Vine id with or without its type prefix', async () => {
        const withId = (value: unknown) => entitiesWith(HELLBLAZER, (item) => {
            item.claims = { ...item.claims, P5905: [{ mainsnak: { snaktype: 'value', property: 'P5905', datavalue: { value } } }] };
        });
        expect((await searchWikidata(fakeHttp([SEARCH, withId('4050-99'), LABELS]), 'x'))[0]?.comicVineId).toBe(99);
        expect((await searchWikidata(fakeHttp([SEARCH, withId('99'), LABELS]), 'x'))[0]?.comicVineId).toBe(99);
        expect((await searchWikidata(fakeHttp([SEARCH, withId('abc'), LABELS]), 'x'))[0]?.comicVineId).toBe(0);
    });

    it('answers an empty query without a request and a search without hits with nothing', async () => {
        const none = fakeHttp([]);
        expect(await searchWikidata(none, '  ')).toEqual([]);
        expect(none.calls).toHaveLength(0);
        const empty = fakeHttp([['list=search', { body: { query: { search: [] } } }]]);
        expect(await searchWikidata(empty, 'zzzz')).toEqual([]);
        expect(empty.calls).toHaveLength(1);
    });

    it('treats a busy answer as no result', async () => {
        const http: Http = vi.fn().mockResolvedValue({ status: 429, text: JSON.stringify(busy), headers: { 'retry-after': '2' } });
        expect(await searchWikidata(http, 'saga')).toEqual([]);
        const overloaded: Http = vi.fn().mockResolvedValue({ status: 503, text: '' });
        expect(await searchWikidata(overloaded, 'saga')).toEqual([]);
    });

    it('lets other failures through', async () => {
        const down = fakeHttp([['list=search', { status: 500, text: '' }]]);
        await expect(searchWikidata(down, 'saga')).rejects.toMatchObject({ reason: 'server', source: 'wikidata' });
    });

    it('survives a malformed body', async () => {
        expect(await searchWikidata(fakeHttp([['list=search', { body: { unexpected: true } }]]), 'x')).toEqual([]);
        expect(await searchWikidata(fakeHttp([['list=search', { body: [1, 'two'] }]]), 'x')).toEqual([]);
        const html = fakeHttp([['list=search', { text: '<html>' }]]);
        await expect(searchWikidata(html, 'x')).rejects.toMatchObject({ reason: 'parse' });
        const broken = fakeHttp([SEARCH, ['props=labels%7Cclaims', { body: { entities: { [HELLBLAZER]: 'nope', [NOVEL]: { claims: [] } } } }], LABELS]);
        expect(await searchWikidata(broken, 'x')).toEqual([]);
    });
});

describe('wikidataDetails', () => {
    const routes: Route[] = [ENTITIES, LABELS, PAGEIMAGE];

    it('reads authors from the role properties, the dates from the date properties and the cover from the article', async () => {
        const http = fakeHttp(routes);
        const d = await wikidataDetails(http, HELLBLAZER);
        expect(d).toEqual({
            source: 'wikidata', malId: 0, comicVineId: 4008, wikidataId: HELLBLAZER, title: 'Hellblazer',
            authors: ['Alan Moore', 'Jamie Delano', 'Garth Ennis', 'John Ridgway', 'Mark Buckingham', 'Will Simpson'],
            year: '1987', releaseDate: '1987-09-22', coverUrl: 'https://upload.wikimedia.org/wikipedia/en/d/d0/Hellblazer_1.jpg',
            kind: 'Comic', publisher: 'DC Comics', url: 'https://en.wikipedia.org/wiki/Hellblazer', totalChapters: 0, totalVolumes: 0,
        });
        expect(http.calls).toHaveLength(3);
        expect(http.calls[0]?.url).toContain(`ids=${HELLBLAZER}&props=labels%7Cclaims%7Csitelinks`);
        expect(decodeURIComponent(http.calls[2]?.url ?? '')).toContain('titles=Hellblazer');
    });

    it('falls back to the item page and an empty cover without a Wikipedia article', async () => {
        const http = fakeHttp(routes);
        const d = await wikidataDetails(http, NO_ARTICLE);
        expect(d).toMatchObject({ coverUrl: '', url: `https://www.wikidata.org/wiki/${NO_ARTICLE}`, year: '', releaseDate: '' });
        expect(http.calls.some((c) => c.url.includes('pageimages'))).toBe(false);
    });

    it('never takes the cover from the item image property', async () => {
        const noLead = fakeHttp([ENTITIES, LABELS, ['prop=pageimages', { body: { query: { pages: { 1: { title: 'Hellblazer' } } } } }]]);
        const d = await wikidataDetails(noLead, HELLBLAZER);
        expect(entity.entities[HELLBLAZER]?.claims.P18).toBeDefined();
        expect(d?.coverUrl).toBe('');
        const onlyImage = fakeHttp([entitiesWith(NO_ARTICLE, (item) => {
            item.claims = { ...item.claims, P18: [{ mainsnak: { snaktype: 'value', property: 'P18', datavalue: { value: 'Photo.jpg' } } }] };
        }), LABELS]);
        expect((await wikidataDetails(onlyImage, NO_ARTICLE))?.coverUrl).toBe('');
    });

    it('keeps the details when the lead image cannot be read', async () => {
        const d = await wikidataDetails(fakeHttp([ENTITIES, LABELS, ['prop=pageimages', { status: 429, text: '' }]]), HELLBLAZER);
        expect(d).toMatchObject({ title: 'Hellblazer', coverUrl: '' });
    });

    it('takes the year from a date property, never from the description', async () => {
        const dated = fakeHttp([entitiesWith(NOVEL, (item) => { item.descriptions = { en: { value: '1999 graphic novel' } }; }), LABELS]);
        expect(await wikidataDetails(dated, NOVEL)).toMatchObject({ year: '2010', releaseDate: '2010', kind: 'Graphic novel' });
    });

    it('is null for an unknown id and for an id that is none, and sends no request for the latter', async () => {
        const missing = fakeHttp([['props=labels%7Cclaims', { body: { entities: { Q1: { id: 'Q1', missing: '' } } } }]]);
        expect(await wikidataDetails(missing, 'Q1')).toBeNull();
        const none = fakeHttp([]);
        expect(await wikidataDetails(none, 'not-an-id')).toBeNull();
        expect(none.calls).toHaveLength(0);
    });

    it('keeps an item of another class, without a kind', async () => {
        const other = fakeHttp([entitiesWith(HELLBLAZER, (item) => {
            item.claims = { P31: [{ mainsnak: { snaktype: 'value', property: 'P31', datavalue: { value: { id: 'Q5' } } } }] };
        }), LABELS]);
        expect(await wikidataDetails(other, HELLBLAZER)).toMatchObject({ title: 'Hellblazer', kind: '' });
    });

    it('survives a malformed body and reports a busy answer as an error', async () => {
        expect(await wikidataDetails(fakeHttp([['props=labels', { body: { entities: 5 } }]]), 'Q1')).toBeNull();
        expect(await wikidataDetails(fakeHttp([['props=labels', { body: [] }]]), 'Q1')).toBeNull();
        const http: Http = vi.fn().mockResolvedValue({ status: 429, text: '' });
        await expect(wikidataDetails(http, 'Q1')).rejects.toMatchObject({ reason: 'rate-limited', source: 'wikidata' });
    });
});

describe('createWikidataQueue', () => {
    afterEach(() => { vi.useRealTimers(); });

    it('runs one task at a time, in order', async () => {
        const queue = createWikidataQueue();
        const log: string[] = [];
        let release: () => void = () => undefined;
        const first = queue(async () => {
            log.push('a start');
            await new Promise<void>((resolve) => { release = resolve; });
            log.push('a end');
        });
        const second = queue(() => { log.push('b'); return Promise.resolve(); });
        await Promise.resolve();
        await Promise.resolve();
        expect(log).toEqual(['a start']);
        release();
        await Promise.all([first, second]);
        expect(log).toEqual(['a start', 'a end', 'b']);
    });

    it('keeps going after a task fails', async () => {
        const queue = createWikidataQueue();
        await expect(queue(() => Promise.reject(new Error('x')))).rejects.toThrow('x');
        expect(await queue(() => Promise.resolve(7))).toBe(7);
    });

    it('waits for Retry-After after a busy answer before the next request', async () => {
        vi.useFakeTimers();
        const queue = createWikidataQueue();
        const http: Http = vi.fn()
            .mockResolvedValueOnce({ status: 429, text: '', headers: { 'retry-after': '2' } })
            .mockResolvedValue({ status: 200, text: JSON.stringify({ query: { search: [] } }) });
        expect(await queue(() => searchWikidata(http, 'saga'))).toEqual([]);
        const next = queue(() => searchWikidata(http, 'saga'));
        await vi.advanceTimersByTimeAsync(1900);
        expect(http).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(200);
        await next;
        expect(http).toHaveBeenCalledTimes(2);
    });

    it('waits a default while for a busy answer without the header and caps a very long Retry-After', async () => {
        vi.useFakeTimers();
        const idle: Http = vi.fn()
            .mockResolvedValueOnce({ status: 503, text: '' })
            .mockResolvedValue({ status: 200, text: JSON.stringify({ query: { search: [] } }) });
        await searchWikidata(idle, 'a');
        const afterDefault = searchWikidata(idle, 'a');
        await vi.advanceTimersByTimeAsync(4900);
        expect(idle).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(200);
        await afterDefault;
        const long: Http = vi.fn()
            .mockResolvedValueOnce({ status: 429, text: '', headers: { 'retry-after': '86400' } })
            .mockResolvedValue({ status: 200, text: JSON.stringify({ query: { search: [] } }) });
        await searchWikidata(long, 'a');
        const afterCap = searchWikidata(long, 'a');
        await vi.advanceTimersByTimeAsync(61_000);
        await afterCap;
        expect(long).toHaveBeenCalledTimes(2);
    });

    it('spaces the tasks by the gap it is given', async () => {
        vi.useFakeTimers();
        const queue = createWikidataQueue(500);
        const starts: number[] = [];
        const task = (): Promise<void> => { starts.push(Date.now()); return Promise.resolve(); };
        const all = Promise.all([queue(task), queue(task), queue(task)]);
        await vi.advanceTimersByTimeAsync(2000);
        await all;
        expect(starts.slice(1).map((t, i) => t - (starts[i] ?? 0))).toEqual([500, 500]);
    });
});

describe('wikidata pace', () => {
    afterEach(() => { vi.useRealTimers(); });

    it('says while the transport is held back by a busy answer', async () => {
        vi.useFakeTimers();
        const http: Http = vi.fn().mockResolvedValue({ status: 429, text: '', headers: { 'retry-after': '2' } });
        expect(wikidataBusy(http)).toBe(false);
        await searchWikidata(http, 'saga');
        expect(wikidataBusy(http)).toBe(true);
        await vi.advanceTimersByTimeAsync(2100);
        expect(wikidataBusy(http)).toBe(false);
    });

    it('sends each request through the queue and stops a search that is no longer live', async () => {
        const http = fakeHttp([SEARCH, ENTITIES, LABELS]);
        let count = 0;
        const queued = <T,>(task: () => Promise<T>): Promise<T> => {
            count++;
            return task();
        };
        let live = true;
        const stopped = searchWikidata(http, 'hellblazer', { queue: queued, live: () => live });
        live = false;
        await expect(stopped).rejects.toMatchObject({ source: 'wikidata', reason: 'network' });
        expect(http.calls).toHaveLength(1);
        expect(count).toBe(2);
        await wikidataDetails(fakeHttp([ENTITIES, LABELS, PAGEIMAGE]), HELLBLAZER, { queue: queued });
        expect(count).toBeGreaterThan(2);
    });
});
