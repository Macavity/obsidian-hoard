import { describe, expect, it } from "vitest";
import { movie } from "./entryFakes";
import { shownCredits, shownRatings, shownTrailer } from "./shown";
import { emptySourceData } from "./sourceData";

describe("shownCredits", () => {
    it("lets the note win over the cache and keeps hand-added names", () => {
        const e = movie({ director: ["Lana Wachowski"], addedCast: ["Carrie-Anne Moss", "keanu reeves"] });
        const data = { ...emptySourceData(), director: ["From Api"], cast: ["Keanu Reeves"] };
        const shown = shownCredits(e, data);
        expect(shown.director).toEqual([{ name: "Lana Wachowski", manual: false }]);
        expect(shown.cast).toEqual([{ name: "Keanu Reeves", manual: false }, { name: "Carrie-Anne Moss", manual: true }]);
    });

    it("falls back to the cache, and to nothing without one", () => {
        const data = { ...emptySourceData(), studio: ["Warner", "warner", "Village"] };
        expect(shownCredits(movie(), data).studio).toEqual(["Warner", "Village"]);
        expect(shownCredits(movie({ addedDirector: ["A"] }))).toEqual({ director: [{ name: "A", manual: true }], cast: [], studio: [] });
    });

    it("prefers the note's studio and drops blank names", () => {
        const data = { ...emptySourceData(), studio: ["Api"] };
        expect(shownCredits(movie({ studio: ["Mine", " "] }), data).studio).toEqual(["Mine"]);
    });
});

describe("shownTrailer", () => {
    const data = { ...emptySourceData(), trailer: "https://youtube.com/watch?v=api" };

    it("takes the override, else the cache", () => {
        expect(shownTrailer(movie({ trailer: "https://example.org/t" }), data)).toBe("https://example.org/t");
        expect(shownTrailer(movie(), data)).toBe("https://youtube.com/watch?v=api");
        expect(shownTrailer(movie())).toBe("");
    });

    it("shows only https links", () => {
        expect(shownTrailer(movie({ trailer: "javascript:alert(1)" }), data)).toBe("");
        expect(shownTrailer(movie(), { ...data, trailer: "http://x.org" })).toBe("");
    });
});

describe("shownRatings", () => {
    const data = {
        ...emptySourceData(),
        ratings: [
            { kind: "rt" as const, value: 88, votes: 0 },
            { kind: "imdb" as const, value: 8.7, votes: 2000 },
            { kind: "mal" as const, value: 0, votes: 0 },
        ],
    };

    it("shows the cached ratings, imdb first, without empty ones", () => {
        expect(shownRatings(movie(), data)).toEqual([
            { label: "imdb", value: 8.7, votes: 2000 },
            { label: "rt", value: 88, votes: 0 },
        ]);
        expect(shownRatings(movie())).toEqual([]);
    });

    it("replaces all of them with the note's override", () => {
        expect(shownRatings(movie({ communityRating: 7.5 }), data)).toEqual([{ label: "note", value: 7.5, votes: 0 }]);
    });
});
