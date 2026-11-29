import { describe, expect, it } from "vitest";
import { fakeComic } from "./entryFakes";
import { COMIC_PROPS, comicFromProps, comicToProps } from "./entryProps";

describe("comicToProps / comicFromProps", () => {
    it("writes no Progress and no volume counts, in either mode", () => {
        const byVolumes = comicToProps(fakeComic({ volumes: [{ name: "1", read: true, releaseDate: "" }] }));
        const byChapters = comicToProps(fakeComic({ chaptersRead: 3, totalChapters: 10 }));
        for (const props of [byVolumes, byChapters]) {
            expect(props).not.toHaveProperty("Progress");
            expect(props).not.toHaveProperty("Volumes Read");
            expect(props).not.toHaveProperty("Total Volumes");
        }
        expect(byChapters).toMatchObject({ "Chapters Read": 3, "Total Chapters": 10 });
    });

    it("reads a comic the same with and without the former derived keys", () => {
        const base = { Name: "Berserk", Status: "Reading", Volumes: [{ Name: "1", Read: true }] };
        expect(comicFromProps("Comics/Berserk", { ...base, Progress: 5, "Volumes Read": 9, "Total Volumes": 9 })).toEqual(
            comicFromProps("Comics/Berserk", base),
        );
    });

    it("round-trips every field", () => {
        const e = fakeComic({
            name: "Berserk",
            status: "Reading",
            rating: 4.5,
            favorite: true,
            dateFavorited: "2026-01-01T00:00:00.000Z",
            dateStarted: "2025-01-01",
            dateFinished: "2025-02-01",
            dateAdded: "2024-12-01T00:00:00.000Z",
            dateModified: "2025-02-01T00:00:00.000Z",
            lastRead: "2025-02-01T00:00:00.000Z",
            releaseDate: "1989-08-25",
            cover: "https://x/c.jpg",
            url: "https://x",
            category: ["Seinen"],
            platform: ["Tapas", "Paperback"],
            author: ["Kentaro Miura"],
            malId: 2,
            comicVineId: 12345,
            wikidataId: "Q123",
            chaptersRead: 40,
            totalChapters: 380,
        });
        expect(comicFromProps(e.id, comicToProps(e))).toEqual(e);
    });

    it("writes the chapter counters in chapter mode, and no volume counts", () => {
        const props = comicToProps(fakeComic({ chaptersRead: 1, totalChapters: 4 }));
        expect(props).toMatchObject({ "Chapters Read": 1, "Total Chapters": 4 });
        expect(props).not.toHaveProperty(COMIC_PROPS.volumes);
        expect(props).not.toHaveProperty("Progress");
    });

    it("keeps a chapter counter next to the volumes, and leaves out a zero one", () => {
        const vols = [{ name: "Volume 1", read: false, releaseDate: "2027-01-01" }];
        expect(comicToProps(fakeComic({ chaptersRead: 12, volumes: vols }))).toMatchObject({ "Chapters Read": 12 });
        expect(comicToProps(fakeComic({ volumes: vols }))).not.toHaveProperty(COMIC_PROPS.chaptersRead);
        expect(comicToProps(fakeComic({ volumes: vols }))[COMIC_PROPS.volumes]).toEqual([
            { "Name": "Volume 1", "Read": false, "Release Date": "2027-01-01" },
        ]);
    });

    it("reads and writes Platform as a list, right after Category", () => {
        expect(comicFromProps("Comics/X", { Name: "X", Platform: "Tapas" }).platform).toEqual(["Tapas"]);
        const props = comicToProps(fakeComic({ category: ["Drama"], platform: ["Tapas", "Paperback"] }));
        expect(props.Platform).toEqual(["Tapas", "Paperback"]);
        expect(Object.keys(props).indexOf("Platform")).toBe(Object.keys(props).indexOf("Category") + 1);
        expect("Platform" in comicToProps(fakeComic())).toBe(false);
    });

    it("writes no Type and empty dates as null", () => {
        const props = comicToProps(fakeComic());
        expect(props).not.toHaveProperty("Type");
        expect(props).toMatchObject({ "Date Started": null, "Date Finished": null });
    });

    it("costs only its own field when a value is unreadable", () => {
        const e = comicFromProps("Comics/X", { Name: "X", Rating: "abc", "Chapters Read": 4, Status: "Weird" });
        expect(e).toMatchObject({ rating: 0, chaptersRead: 4, status: "Weird" });
    });

    it("falls back to the file name and Plan to read", () => {
        expect(comicFromProps("Comics/Solo", null)).toMatchObject({ name: "Solo", status: "Plan to read", volumes: [], author: [] });
    });

    it("reads ids written as digits and drops broken volumes and counters", () => {
        const e = comicFromProps("Comics/X", {
            "MAL ID": "13",
            "Comic Vine ID": -4,
            "Total Chapters": 2.5,
            "Author": "Oda",
            "Volumes": [{ Name: "Volume 1", Read: true }, { Read: true }, "x", { Name: "Volume 2", Read: "yes" }],
        });
        expect(e).toMatchObject({ malId: 13, comicVineId: 0, totalChapters: 0, author: ["Oda"] });
        expect(e.volumes).toEqual([
            { name: "Volume 1", read: true, releaseDate: "" },
            { name: "Volume 2", read: false, releaseDate: "" },
        ]);
    });

    it("reads History tolerantly and writes it back only when present", () => {
        const line = "2026-11-29 19:04 · rating · 8";
        const e = comicFromProps("Comics/X", { Name: "X", History: [line, 5, "junk"] });
        expect(e.history).toEqual([{ at: "2026-11-29 19:04", action: "rating", detail: "8" }]);
        expect(comicToProps(e).History).toEqual([line]);
        expect("History" in comicToProps({ ...e, history: [] })).toBe(false);
    });
});

describe("totals locked", () => {
    it("reads only true", () => {
        expect(comicFromProps("Comics/Berserk", { "Totals Locked": true }).totalsLocked).toBe(true);
        expect(comicFromProps("Comics/Berserk", { "Totals Locked": "yes" }).totalsLocked).toBe(false);
        expect(comicFromProps("Comics/Berserk", {}).totalsLocked).toBe(false);
    });

    it("writes it only when set", () => {
        expect(comicToProps(fakeComic({ totalsLocked: true }))[COMIC_PROPS.totalsLocked]).toBe(true);
        expect(comicToProps(fakeComic())).not.toHaveProperty("Totals Locked");
    });
});
