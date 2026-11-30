import { describe, expect, it, vi } from 'vitest';
import { coverUrlOf, openLibraryByIsbn, openLibraryWork, searchOpenLibrary } from './openLibraryApi';
import { fakeHttp } from './fixtures/fakeHttp';
import type { Http } from './http';
import empty from './fixtures/openlibrary-empty.json';
import isbn from './fixtures/openlibrary-isbn.json';
import search from './fixtures/openlibrary-search.json';
import work from './fixtures/openlibrary-work.json';

const SCHWARM = 'OL276211W';

describe('searchOpenLibrary', () => {
    it('encodes the query and asks for ten hits and the trimmed fields', async () => {
        const http = fakeHttp([['search.json', { body: search }]]);
        await searchOpenLibrary(http, 'der schwarm & schätzing');
        const url = new URL(http.calls[0]?.url ?? '');
        expect(url.origin + url.pathname).toBe('https://openlibrary.org/search.json');
        expect(url.searchParams.get('q')).toBe('der schwarm & schätzing');
        expect(url.searchParams.get('limit')).toBe('10');
        expect(url.searchParams.get('fields')).toContain('number_of_pages_median');
        expect(http.calls[0]?.url).not.toContain(' ');
    });

    it('maps author, year as text, cover, ISBNs and pages', async () => {
        const hits = await searchOpenLibrary(fakeHttp([['search.json', { body: search }]]), 'der schwarm');
        expect(hits).toHaveLength(6);
        expect(hits[0]).toMatchObject({
            openLibraryId: SCHWARM, title: 'Der Schwarm', authors: ['Frank Schätzing'], year: '2004', pages: 898,
            coverUrl: 'https://covers.openlibrary.org/b/id/1011136-L.jpg',
        });
        expect(hits[0]?.isbns).toContain('9783596164530');
        expect(hits[0]?.isbns).toContain('986680707X');
    });

    it('degrades missing fields to empty values', async () => {
        const hits = await searchOpenLibrary(fakeHttp([['search.json', { body: search }]]), 'x');
        expect(hits[2]).toMatchObject({ coverUrl: '', pages: 0, year: '2017' });
        const bare = { docs: [{ key: '/works/OL1W', title: 'Bare' }] };
        expect(await searchOpenLibrary(fakeHttp([['search.json', { body: bare }]]), 'x')).toEqual([
            { openLibraryId: 'OL1W', title: 'Bare', authors: [], year: '', coverUrl: '', isbns: [], pages: 0 },
        ]);
    });

    it('survives unreadable fields and drops rows without a work id or title', async () => {
        const body = { docs: [
            { key: '/works/OL2W', title: 'Odd', author_name: 'nobody', first_publish_year: 'soon', number_of_pages_median: -4,
                cover_i: 'x', isbn: ['12', 3, '978-3-596-16453-0'] },
            { key: '/books/OL3M', title: 'Edition' },
            { key: '/works/OL4W', title: '  ' },
            'junk',
        ] };
        expect(await searchOpenLibrary(fakeHttp([['search.json', { body }]]), 'x')).toEqual([
            { openLibraryId: 'OL2W', title: 'Odd', authors: [], year: '', coverUrl: '', isbns: ['9783596164530'], pages: 0 },
        ]);
    });

    it('returns [] for no match or an unexpected body', async () => {
        expect(await searchOpenLibrary(fakeHttp([['search.json', { body: empty }]]), 'zzz')).toEqual([]);
        expect(await searchOpenLibrary(fakeHttp([['search.json', { body: [] }]]), 'zzz')).toEqual([]);
    });

    it('classifies a 503 as a server error of open library', async () => {
        const down: Http = vi.fn().mockResolvedValue({ status: 503, text: '' });
        await expect(searchOpenLibrary(down, 'x')).rejects.toMatchObject({ reason: 'server', source: 'openlibrary', status: 503 });
    });

    it('classifies a refused request as a network error and a 403 as an outage', async () => {
        const gone: Http = vi.fn().mockRejectedValue(new Error('offline'));
        await expect(searchOpenLibrary(gone, 'x')).rejects.toMatchObject({ reason: 'network', source: 'openlibrary' });
        const denied: Http = vi.fn().mockResolvedValue({ status: 403, text: '' });
        await expect(searchOpenLibrary(denied, 'x')).rejects.toMatchObject({ reason: 'server' });
    });

    it('sends no header that identifies a person', async () => {
        const http = fakeHttp([['search.json', { body: empty }]]);
        await searchOpenLibrary(http, 'x');
        expect(http.calls[0]?.headers).toEqual({});
    });
});

describe('openLibraryWork', () => {
    it('reads one work and links it', async () => {
        const http = fakeHttp([['search.json', { body: work }]]);
        const details = await openLibraryWork(http, SCHWARM);
        expect(details).toMatchObject({ openLibraryId: SCHWARM, title: 'Der Schwarm', pages: 898, url: `https://openlibrary.org/works/${SCHWARM}` });
        expect(new URL(http.calls[0]?.url ?? '').searchParams.get('q')).toBe(`key:/works/${SCHWARM}`);
    });

    it('is null for a work Open Library does not have', async () => {
        expect(await openLibraryWork(fakeHttp([['search.json', { body: empty }]]), 'OL9W')).toBeNull();
    });

    it.each(['OL1W/../x', 'foo', '', 'OL1M', 'ol1w', 'OL1W\n'])('rejects %j without a request', async (id) => {
        const http = fakeHttp([]);
        expect(await openLibraryWork(http, id)).toBeNull();
        expect(http.calls).toHaveLength(0);
    });
});

describe('openLibraryByIsbn', () => {
    it('finds the work of an edition', async () => {
        const http = fakeHttp([['search.json', { body: isbn }]]);
        const details = await openLibraryByIsbn(http, '978-3-596-16453-0');
        expect(details).toMatchObject({ openLibraryId: SCHWARM, url: `https://openlibrary.org/works/${SCHWARM}` });
        expect(new URL(http.calls[0]?.url ?? '').searchParams.get('isbn')).toBe('9783596164530');
    });

    it('accepts an ISBN-10 with an X check digit', async () => {
        const http = fakeHttp([['search.json', { body: empty }]]);
        expect(await openLibraryByIsbn(http, '986680707x')).toBeNull();
        expect(new URL(http.calls[0]?.url ?? '').searchParams.get('isbn')).toBe('986680707X');
    });

    it.each(['123', 'abcdefghij', '97835961645', '9783596164530/x', '12345678X0'])('rejects %j without a request', async (value) => {
        const http = fakeHttp([]);
        expect(await openLibraryByIsbn(http, value)).toBeNull();
        expect(http.calls).toHaveLength(0);
    });
});

describe('coverUrlOf', () => {
    it('builds the large cover address and is empty for no id', () => {
        expect(coverUrlOf(1011136)).toBe('https://covers.openlibrary.org/b/id/1011136-L.jpg');
        for (const bad of [0, -1, 1.5, Number.NaN]) expect(coverUrlOf(bad)).toBe('');
    });
});
