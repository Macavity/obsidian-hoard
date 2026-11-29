import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../../shared/api/apiError";
import type { BookDetails } from "../../../shared/api/bookTypes";
import type { Http, HttpRequest } from "../../../shared/api/http";
import { found, NOT_FOUND } from "../../../shared/api/lookup";
import { openLibraryByIsbn, openLibraryWork, searchOpenLibrary } from "../../../shared/api/openLibraryApi";
import { BookGateway, OPEN_LIBRARY_GAP_MS } from "./BookGateway";

vi.mock("../../../shared/api/openLibraryApi", () => ({ searchOpenLibrary: vi.fn(), openLibraryWork: vi.fn(), openLibraryByIsbn: vi.fn() }));

const now = <T,>(task: () => Promise<T>): Promise<T> => task();
const http: Http = () => Promise.reject(new Error("no request in this test"));
const gateway = (): BookGateway => new BookGateway(http, now);

const DUNE: BookDetails = { openLibraryId: "OL1W", title: "Dune", authors: ["Herbert"], year: "1965", coverUrl: "", isbns: [], pages: 600, url: "https://openlibrary.org/works/OL1W" };

afterEach(() => {
    vi.clearAllMocks();
});

describe("BookGateway.search", () => {
    it("lists the hits and throws when Open Library fails", async () => {
        vi.mocked(searchOpenLibrary).mockResolvedValueOnce([DUNE]);
        expect(await gateway().search("dune")).toEqual([DUNE]);
        vi.mocked(searchOpenLibrary).mockRejectedValueOnce(new ApiError("openlibrary", "server", "openlibrary returned 503"));
        await expect(gateway().search("dune")).rejects.toBeInstanceOf(ApiError);
    });
});

describe("BookGateway.details and resolveIsbn", () => {
    it("finds a work, misses an unknown one and fails on an outage", async () => {
        vi.mocked(openLibraryWork).mockResolvedValueOnce(DUNE).mockResolvedValueOnce(null).mockRejectedValueOnce(new ApiError("openlibrary", "network", "down"));
        expect(await gateway().details("OL1W")).toEqual(found(DUNE));
        expect(await gateway().details("OL2W")).toEqual(NOT_FOUND);
        expect((await gateway().details("OL3W")).status).toBe("failed");
    });

    it("resolves an ISBN to its work", async () => {
        vi.mocked(openLibraryByIsbn).mockResolvedValueOnce(DUNE);
        expect(await gateway().resolveIsbn("9780441013593")).toEqual(found(DUNE));
        expect(openLibraryByIsbn).toHaveBeenCalledWith(http, "9780441013593");
    });
});

describe("BookGateway.resolveLink", () => {
    it("follows a work link and an ISBN, names an edition and misses anything else without a request", async () => {
        vi.mocked(openLibraryWork).mockResolvedValue(DUNE);
        vi.mocked(openLibraryByIsbn).mockResolvedValue(DUNE);
        expect(await gateway().resolveLink("https://openlibrary.org/works/OL1W/Dune")).toEqual(found(DUNE));
        expect(openLibraryWork).toHaveBeenCalledWith(http, "OL1W");
        expect(await gateway().resolveLink("978-0-441-01359-3")).toEqual(found(DUNE));
        expect(await gateway().resolveLink("https://openlibrary.org/books/OL7M")).toEqual({ status: "edition" });
        expect(await gateway().resolveLink("https://example.com/dune")).toEqual(NOT_FOUND);
        expect(openLibraryWork).toHaveBeenCalledTimes(1);
        expect(openLibraryByIsbn).toHaveBeenCalledTimes(1);
    });
});

describe("BookGateway pacing", () => {
    it("spaces the requests by the gap by default", async () => {
        vi.useFakeTimers();
        try {
            const sent: number[] = [];
            vi.mocked(searchOpenLibrary).mockImplementation(() => {
                sent.push(Date.now());
                return Promise.resolve([]);
            });
            const gw = new BookGateway((_req: HttpRequest) => Promise.reject(new Error("unused")));
            const all = Promise.all([gw.search("a"), gw.search("b"), gw.search("c")]);
            await vi.advanceTimersByTimeAsync(5 * OPEN_LIBRARY_GAP_MS);
            await all;
            expect(sent).toHaveLength(3);
            for (let i = 1; i < sent.length; i++) expect((sent[i] ?? 0) - (sent[i - 1] ?? 0)).toBeGreaterThanOrEqual(OPEN_LIBRARY_GAP_MS);
        } finally {
            vi.useRealTimers();
        }
    });
});
