/*
 * Open Library contract (checked live on 2026-11-29; https://openlibrary.org/dev/docs/api/search).
 *
 * - No key, no account. Every call is a GET to `search.json`; `fields` trims the payload to what is read here.
 * - Search: `search.json?q=<text>&limit=10&fields=key,title,author_name,first_publish_year,number_of_pages_median,cover_i,isbn`
 *   → `{ numFound, docs: [{ key: "/works/OL276211W", title, author_name: [..], first_publish_year: 2004,
 *   number_of_pages_median: 898, cover_i: 1011136, isbn: [..] }] }`. A doc leaves out every field it has no value for
 *   (a hit without `cover_i` or `number_of_pages_median` is normal). No match is `docs: []` with status 200.
 * - Work: the same route with `q=key:/works/OL…W` gives exactly one doc, or none for an unknown id.
 * - ISBN: `search.json?isbn=<isbn>` answers with the work the edition belongs to, in the same doc shape.
 * - Cover: `https://covers.openlibrary.org/b/id/<cover_i>-L.jpg`. Work page: `https://openlibrary.org/works/<id>`.
 * - Errors: any non-2xx goes through `httpError`; the service is keyless, so a 403 is an outage, not a bad credential.
 *   Timeout comes from `getJson`. Nothing that names a person is sent: no key, no custom headers.
 */
import type { BookDetails, BookHit } from './bookTypes';
import { positiveId } from './fields';
import type { Http } from './http';
import { getJson } from './http';
import { readList, readOptionalNumber, readRecord, readString, readStringList } from '../domain/read';

export const OPEN_LIBRARY_BASE = 'https://openlibrary.org';
const COVERS_BASE = 'https://covers.openlibrary.org';
const SEARCH_LIMIT = 10;
const DOC_FIELDS = 'key,title,author_name,first_publish_year,number_of_pages_median,cover_i,isbn';
const WORK_KEY = /^\/works\/(OL\d+W)$/;
const WORK_ID = /^OL\d+W$/;
const ISBN = /^(?:\d{9}[\dX]|\d{13})$/;

type Raw = Record<string, unknown>;

/** Cover image of a cover id; '' for anything that is no positive whole number. */
export function coverUrlOf(coverId: number): string {
    const id = positiveId(coverId);
    return id === 0 ? '' : `${COVERS_BASE}/b/id/${id}-L.jpg`;
}

async function searchDocs(http: Http, params: Record<string, string>): Promise<Raw[]> {
    const query = new URLSearchParams({ ...params, fields: DOC_FIELDS }).toString();
    const json = await getJson(http, 'openlibrary', `${OPEN_LIBRARY_BASE}/search.json?${query}`);
    return readList(readRecord(json).docs, (doc) => readRecord(doc));
}

const normalizedIsbn = (s: string): string => s.replace(/[\s-]/g, '').toUpperCase();

/** Digits only (ISBN-10 check digit X kept); entries that are no ISBN are dropped. */
function isbnsOf(v: unknown): string[] {
    return readStringList(v).map(normalizedIsbn).filter((s) => ISBN.test(s));
}

function hitOfDoc(doc: Raw): BookHit | undefined {
    const openLibraryId = WORK_KEY.exec(readString(doc.key))?.[1];
    const title = readString(doc.title).trim();
    if (!openLibraryId || title === '') return undefined;
    const year = positiveId(doc.first_publish_year);
    return {
        openLibraryId,
        title,
        authors: readStringList(doc.author_name).map((a) => a.trim()).filter((a) => a !== ''),
        year: year === 0 ? '' : String(year),
        coverUrl: coverUrlOf(positiveId(doc.cover_i)),
        isbns: isbnsOf(doc.isbn),
        pages: positiveId(readOptionalNumber(doc.number_of_pages_median)),
    };
}

function detailsOfDoc(doc: Raw | undefined): BookDetails | null {
    const hit = doc && hitOfDoc(doc);
    return hit ? { ...hit, url: `${OPEN_LIBRARY_BASE}/works/${hit.openLibraryId}` } : null;
}

/** Works matching free text, best first, at most ten; [] when there is none. */
export async function searchOpenLibrary(http: Http, query: string): Promise<BookHit[]> {
    const docs = await searchDocs(http, { q: query, limit: String(SEARCH_LIMIT) });
    return docs.flatMap((doc) => hitOfDoc(doc) ?? []);
}

/** The work with this id (`OL…W`); null for a malformed id (no request is sent) or an unknown work. */
export async function openLibraryWork(http: Http, workId: string): Promise<BookDetails | null> {
    if (!WORK_ID.test(workId)) return null;
    const docs = await searchDocs(http, { q: `key:/works/${workId}`, limit: '1' });
    return detailsOfDoc(docs[0]);
}

/** The work an ISBN-10 or ISBN-13 belongs to; null for a malformed ISBN (no request is sent) or an unknown one. */
export async function openLibraryByIsbn(http: Http, isbn: string): Promise<BookDetails | null> {
    const clean = normalizedIsbn(isbn);
    if (!ISBN.test(clean)) return null;
    const docs = await searchDocs(http, { isbn: clean, limit: '1' });
    return detailsOfDoc(docs[0]);
}
