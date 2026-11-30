import { describe, expect, it } from "vitest";
import { fakeComic } from "./entryFakes";
import { emptyComicSourceData } from "./sourceData";
import { adoptSource } from "./sourceMerge";

describe("adoptSource", () => {
    it("adopts additively", () => {
        const e = fakeComic({ cover: "mine.jpg", totalChapters: 100 });
        expect(adoptSource(e, { ...emptyComicSourceData(), coverUrl: "https://x/y.jpg", totalChapters: 80, totalVolumes: 9 }))
            .toMatchObject({ cover: "mine.jpg", totalChapters: 100, volumes: [] });
        const vols = fakeComic({ volumes: [{ name: "Volume 1", read: true, releaseDate: "" }] });
        const grown = adoptSource(vols, { ...emptyComicSourceData(), totalVolumes: 3 });
        expect(grown.volumes.map((v) => [v.name, v.read])).toEqual([["Volume 1", true], ["Volume 2", false], ["Volume 3", false]]);
    });

    it("fills an empty cover and raises the chapter total", () => {
        expect(adoptSource(fakeComic({ totalChapters: 10 }), { ...emptyComicSourceData(), coverUrl: "https://x/y.jpg", totalChapters: 12 }))
            .toMatchObject({ cover: "https://x/y.jpg", totalChapters: 12 });
    });

    it("never lowers, empties or removes", () => {
        const volumes = [
            { name: "Book A", read: true, releaseDate: "2020-01-01" },
            { name: "Book B", read: false, releaseDate: "" },
            { name: "Book C", read: true, releaseDate: "" },
        ];
        const e = fakeComic({ cover: "c.jpg", totalChapters: 30, volumes });
        expect(adoptSource(e, { ...emptyComicSourceData(), totalVolumes: 2 })).toEqual(e);
        expect(adoptSource(e, emptyComicSourceData())).toEqual(e);
    });

    it("names added volumes by their number and leaves the entry's fields otherwise alone", () => {
        const e = fakeComic({ chaptersRead: 4, volumes: [{ name: "First", read: true, releaseDate: "" }] });
        const after = adoptSource(e, { ...emptyComicSourceData(), totalVolumes: 2, author: ["A"], publisher: "P", kind: "Manga", url: "https://x" });
        expect(after).toEqual({ ...e, volumes: [...e.volumes, { name: "Volume 2", read: false, releaseDate: "" }] });
        expect(e.volumes).toHaveLength(1);
    });
});

describe("adoptSource with a lock", () => {
    it("leaves totals and volumes alone, also when empty, and still fills the cover", () => {
        const e = fakeComic({ totalsLocked: true, totalChapters: 0, volumes: [{ name: "Volume 1", read: true, releaseDate: "" }] });
        expect(adoptSource(e, { ...emptyComicSourceData(), coverUrl: "c.jpg", totalChapters: 50, totalVolumes: 5 }))
            .toMatchObject({ cover: "c.jpg", totalChapters: 0, volumes: e.volumes });
    });

    it("without a lock brings a deleted volume back in its place, then numbers the rest after the highest one", () => {
        const v = (n: number) => ({ name: `Volume ${n}`, read: false, releaseDate: "" });
        const names = (vols: ReturnType<typeof v>[], total: number): string[] =>
            adoptSource(fakeComic({ volumes: vols }), { ...emptyComicSourceData(), totalVolumes: total }).volumes.map((x) => x.name);
        expect(names([v(1), v(3)], 3)).toEqual(["Volume 1", "Volume 2", "Volume 3"]);
        expect(names([v(1), v(3)], 5)).toEqual(["Volume 1", "Volume 2", "Volume 3", "Volume 4", "Volume 5"]);
        expect(names([v(2), v(3)], 4)).toEqual(["Volume 1", "Volume 2", "Volume 3", "Volume 4"]);
        expect(names([v(1), v(2), v(7)], 4)).toEqual(["Volume 1", "Volume 2", "Volume 3", "Volume 7"]);
    });
});
