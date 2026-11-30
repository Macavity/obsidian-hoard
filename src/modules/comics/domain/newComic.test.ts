import { describe, expect, it } from "vitest";
import { blankDraft, type ComicDraft, newComic } from "./newComic";

const NOW = new Date(2026, 10, 26, 10, 0);

const DRAFT: ComicDraft = { ...blankDraft("Tower of God"), author: ["SIU"], category: ["Manhwa"], rating: 4, cover: "https://c", url: "https://u", dateStarted: "2026-11-01" };

describe("newComic", () => {
    it("starts as Plan to read with the id in Comics/ and the stamps of now", () => {
        const e = newComic(blankDraft("Tower"), NOW);
        expect(e).toMatchObject({
            id: "Comics/Tower",
            name: "Tower",
            status: "Plan to read",
            volumes: [],
            favorite: false,
            dateAdded: NOW.toISOString(),
            dateModified: NOW.toISOString(),
        });
    });

    it("takes the fields of the draft", () => {
        expect(newComic(DRAFT, NOW)).toMatchObject({ author: ["SIU"], category: ["Manhwa"], rating: 4, cover: "https://c", url: "https://u", dateStarted: "2026-11-01" });
    });

    it("makes the id safe for a file name", () => {
        expect(newComic(blankDraft("Who: Me?"), NOW).id).toBe("Comics/Who- Me-");
    });

    it("a future release date forces To be released on a new comic", () => {
        expect(newComic({ ...DRAFT, status: "Reading", releaseDate: "2027-01-01" }, NOW)).toMatchObject({ status: "To be released", releaseDate: "2027-01-01" });
    });

    it("a past release date leaves the chosen status", () => {
        expect(newComic({ ...DRAFT, status: "Reading", releaseDate: "2020-01-01" }, NOW).status).toBe("Reading");
    });

    it("chapter mode keeps the counters and creates no volumes", () => {
        expect(newComic({ ...DRAFT, chaptersRead: 5, totalChapters: 40, volumeCount: 9 }, NOW)).toMatchObject({ chaptersRead: 5, totalChapters: 40, volumes: [] });
    });

    it("volume mode creates named volumes", () => {
        expect(newComic({ ...DRAFT, mode: "volumes", volumeCount: 3 }, NOW).volumes.map((v) => v.name)).toEqual(["Volume 1", "Volume 2", "Volume 3"]);
    });

    it("keeps the source ids", () => {
        expect(newComic({ ...DRAFT, malId: 1, comicVineId: 2, wikidataId: "Q3" }, NOW)).toMatchObject({ malId: 1, comicVineId: 2, wikidataId: "Q3" });
    });
});

describe("newComic totals lock", () => {
    it("takes the lock of the draft", () => {
        expect(newComic({ ...blankDraft("Tower"), totalsLocked: true }, NOW).totalsLocked).toBe(true);
        expect(newComic(blankDraft("Tower"), NOW).totalsLocked).toBe(false);
    });
});
