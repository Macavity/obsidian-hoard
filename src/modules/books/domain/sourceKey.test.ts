import { describe, expect, it } from "vitest";
import { bookSourceKey } from "./sourceKey";

describe("bookSourceKey", () => {
    it("prefers the id property, else a work link, else null", () => {
        expect(bookSourceKey({ openLibraryId: "OL1W", url: "https://openlibrary.org/works/OL2W" })).toBe("openlibrary:OL1W");
        expect(bookSourceKey({ openLibraryId: "", url: "https://openlibrary.org/works/OL2W/x" })).toBe("openlibrary:OL2W");
        expect(bookSourceKey({ openLibraryId: "", url: "https://openlibrary.org/books/OL2M" })).toBeNull();
        expect(bookSourceKey({ openLibraryId: "", url: "https://evil.example/works/OL2W" })).toBeNull();
        expect(bookSourceKey({ openLibraryId: "", url: "" })).toBeNull();
    });

    it("ignores a malformed id property and falls back to the link", () => {
        expect(bookSourceKey({ openLibraryId: "OL1W/../x", url: "" })).toBeNull();
        expect(bookSourceKey({ openLibraryId: "foo", url: "https://openlibrary.org/works/OL2W" })).toBe("openlibrary:OL2W");
    });
});
