import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../../../shared/api/apiError";
import type { BookDetails, BookHit } from "../../../shared/api/bookTypes";
import { FAILED, found, NOT_FOUND, type LookupResult } from "../../../shared/api/lookup";
import { apiErrorMessage } from "../../../shared/i18n/apiErrorText";
import { fakeBook } from "../domain/entryFakes";
import type { BookEntry } from "../domain/model";
import type { BookLinkResult } from "../services/BookGateway";
import { createBooksAddFinder, dataOf } from "./booksAddFinder";

const hit = (part: Partial<BookHit> = {}): BookHit => ({ openLibraryId: "OL1W", title: "Dune", authors: [], year: "", coverUrl: "", isbns: [], pages: 0, ...part });
const details = (part: Partial<BookDetails> = {}): BookDetails => ({ ...hit(), url: "https://openlibrary.org/works/OL1W", ...part });

interface Mount {
    library?: BookEntry[];
    hits?: BookHit[];
    searchError?: unknown;
    link?: BookLinkResult | LookupResult<BookDetails>;
}

function mountFinder(m: Mount = {}) {
    const gateway = {
        search: vi.fn(() => (m.searchError ? Promise.reject(m.searchError as Error) : Promise.resolve(m.hits ?? []))),
        resolveLink: vi.fn(() => Promise.resolve<BookLinkResult>(m.link ?? NOT_FOUND)),
    };
    return { finder: createBooksAddFinder({ entries: { list: () => m.library ?? [] }, gateway }), gateway };
}

describe("createBooksAddFinder", () => {
    it("offers the kind book", () => {
        expect(mountFinder().finder.kinds).toEqual(["book"]);
    });

    it("lists hits with author and year, and flags one whose ISBN is in the library", async () => {
        const first = hit({ title: "Dune", authors: ["Herbert", "B", "C"], year: "1965", coverUrl: "https://c/d.jpg", isbns: ["9780441172719"] });
        const second = hit({ openLibraryId: "OL2W", title: "Emma" });
        const { finder } = mountFinder({ library: [fakeBook({ name: "Other", isbn: "9780441172719" })], hits: [first, second] });
        const res = await finder.search("book", "dune");
        expect(res.hits).toEqual([
            { kind: "book", title: "Dune", meta: "Herbert, B · 1965", thumbUrl: "https://c/d.jpg", inLibrary: true, payload: { hit: first } },
            { kind: "book", title: "Emma", meta: "", inLibrary: false, payload: { hit: second } },
        ]);
    });

    it("reports an outage naming Open Library, whatever the error was", async () => {
        for (const searchError of [new Error("boom"), new ApiError("openlibrary", "server", "500", { status: 500 })]) {
            const { finder } = mountFinder({ searchError });
            const error = await finder.search("book", "dune").then(() => null, (e: unknown) => e);
            expect(error).toBeInstanceOf(ApiError);
            expect(apiErrorMessage(error)).toContain("Open Library");
        }
    });

    it("puts the resolved link's answer into the payload", async () => {
        const { finder } = mountFinder({ link: found(details()) });
        const resolved = await finder.resolveUrl?.("https://openlibrary.org/works/OL1W");
        if (!resolved || "message" in resolved) throw new Error("expected a hit");
        expect(resolved.payload).toEqual({ hit: details(), data: dataOf(details()) });
    });

    it("answers an edition link with the work-link message", async () => {
        const { finder } = mountFinder({ link: { status: "edition" } });
        expect(await finder.resolveUrl?.("https://openlibrary.org/books/OL1M")).toEqual({ message: "Paste the link of the work (…/works/…), not of an edition." });
    });

    it("names why a link cannot be resolved, and asks nothing for text that is no link or ISBN", async () => {
        const reasons: [BookLinkResult, RegExp][] = [
            [NOT_FOUND, /Nothing was found/],
            [FAILED, /could not be looked up/],
        ];
        for (const [link, message] of reasons) {
            const { finder } = mountFinder({ link });
            const result = await finder.resolveUrl?.("9780441172719");
            expect(result && "message" in result ? result.message : "").toMatch(message);
        }
        const { finder, gateway } = mountFinder();
        expect(await finder.resolveUrl?.("dune")).toBeNull();
        expect(await finder.resolveUrl?.("https://example.com/works/OL1W")).toBeNull();
        expect(gateway.resolveLink).not.toHaveBeenCalled();
    });
});
