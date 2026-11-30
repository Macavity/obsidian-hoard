import { describe, expect, it } from "vitest";
import { parseBookLink } from "./bookLink";

describe("parseBookLink", () => {
    it("parses work links and ISBNs, rejects other hosts", () => {
        expect(parseBookLink("https://openlibrary.org/works/OL276211W/Der_Schwarm")).toEqual({ kind: "work", id: "OL276211W" });
        expect(parseBookLink("978-3-596-16453-0")).toEqual({ kind: "isbn", isbn: "9783596164530" });
        expect(parseBookLink("https://openlibrary.org/books/OL7353617M")).toEqual({ kind: "edition" });
        expect(parseBookLink("https://evil.example/works/OL1W")).toBeNull();
        expect(parseBookLink("9783596164531")).toBeNull();
    });

    it("accepts slug, query, www, http and a missing scheme", () => {
        const work = { kind: "work", id: "OL1W" };
        expect(parseBookLink("https://openlibrary.org/works/OL1W?edition=x")).toEqual(work);
        expect(parseBookLink("http://www.openlibrary.org/works/OL1W")).toEqual(work);
        expect(parseBookLink("  openlibrary.org/works/ol1w/Slug ")).toEqual(work);
    });

    it("validates ISBN-10 including X and spaces", () => {
        expect(parseBookLink("3462033743")).toEqual({ kind: "isbn", isbn: "3462033743" });
        expect(parseBookLink("0-8044-2957-X")).toEqual({ kind: "isbn", isbn: "080442957X" });
        expect(parseBookLink("0 8044 2957 x")).toEqual({ kind: "isbn", isbn: "080442957X" });
        expect(parseBookLink("ISBN 978-3-596-16453-0")).toEqual({ kind: "isbn", isbn: "9783596164530" });
        expect(parseBookLink("3462033744")).toBeNull();
    });

    it("rejects hostile and malformed input", () => {
        for (const text of [
            "https://openlibrary.org.evil.com/works/OL1W",
            "https://evilopenlibrary.org/works/OL1W",
            "https://openlibrary.org@evil.com/works/OL1W",
            "https://user:pw@openlibrary.org/works/OL1W",
            "https://openlibrary.org:8443/works/OL1W",
            "https://evil.com/?u=openlibrary.org/works/OL1W",
            "javascript:alert(1)//openlibrary.org/works/OL1W",
            "ftp://openlibrary.org/works/OL1W",
            "https://openlibrary.org/authors/OL1A",
            "https://openlibrary.org/works/OL1WX",
            "https://openlibrary.org/works/OL1W".padEnd(5000, "a"),
            "9".repeat(5000),
            "",
            "   ",
        ]) {
            expect(parseBookLink(text), text.slice(0, 60)).toBeNull();
        }
    });
});
