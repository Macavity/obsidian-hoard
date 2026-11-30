import { describe, expect, it } from "vitest";
import { BookSourceCache } from "./BookSourceCache";

/** A device store that already holds `bookSources`, as a reload finds it. */
const storeWith = (bookSources: unknown) => ({
    get: <T,>(key: string, read: (v: unknown) => T): T | undefined => (key === "bookSources" ? read(bookSources) : undefined),
    set: () => Promise.resolve(),
});

describe("BookSourceCache", () => {
    it("reads what the device store holds and drops what is malformed", () => {
        const cache = new BookSourceCache(
            storeWith({
                "openlibrary:OL1W": { data: { authors: ["Herbert", 3], year: "1965", coverUrl: "https://c.jpg", pages: 412, isbns: ["9780441013593"], url: "https://u" }, checks: {} },
                "openlibrary:OL2W": { data: { pages: -4, authors: "x" }, checks: {} },
                "openlibrary:OL3W": { data: { pages: 1.5 }, checks: {} },
            }),
            () => 0,
        );
        expect(cache.get("openlibrary:OL1W")?.authors).toEqual(["Herbert"]);
        expect(cache.get("openlibrary:OL1W")).toMatchObject({ year: "1965", coverUrl: "https://c.jpg", pages: 412, isbns: ["9780441013593"], url: "https://u" });
        expect(cache.get("openlibrary:OL2W")).toMatchObject({ pages: 0, authors: [] });
        expect(cache.get("openlibrary:OL3W")?.pages).toBe(0);
    });

    it("keeps the checks of the cover and the page total; a found page total is final", async () => {
        const cache = new BookSourceCache(storeWith({}), () => 0);
        await cache.recordCheck("openlibrary:OL1W", "totals", "ok");
        await cache.recordCheck("openlibrary:OL1W", "cover", "notfound");
        expect(cache.lastResult("openlibrary:OL1W", "totals")).toBe("ok");
        expect(cache.lastResult("openlibrary:OL1W", "cover")).toBe("notfound");
        expect(cache.due("openlibrary:OL1W", "totals")).toBe(false);
        expect(cache.lastResult("openlibrary:OL2W", "totals")).toBeUndefined();
    });
});
