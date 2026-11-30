import { describe, expect, it } from "vitest";
import { applyEdit, changedOnly, draftOf, losesVolumes } from "./comicEdit";
import { fakeComic } from "./entryFakes";
import type { Volume } from "./model";

const TODAY = "2026-11-26";
const vol = (read: boolean, releaseDate = ""): Volume => ({ name: "Volume 1", read, releaseDate });

describe("draftOf", () => {
    it("reads the fields of a chapter comic and offers no volumes", () => {
        const e = fakeComic({ author: ["A"], chaptersRead: 3, totalChapters: 9, malId: 7 });
        expect(draftOf(e)).toMatchObject({ name: "Solo Leveling", author: ["A"], mode: "chapters", chaptersRead: 3, totalChapters: 9, volumeCount: 0, malId: 7 });
    });

    it("reads a volume comic as volume mode with its count", () => {
        expect(draftOf(fakeComic({ volumes: [vol(true), vol(false)] }))).toMatchObject({ mode: "volumes", volumeCount: 2 });
    });
});

describe("changedOnly", () => {
    it("keeps what changed elsewhere while the form was open and applies only the user's fields", () => {
        const opened = fakeComic({ cover: "", totalChapters: 100, chaptersRead: 5 });
        const draft = { ...draftOf(opened), rating: 4 };
        const now = { ...opened, cover: "https://c.jpg", totalChapters: 120 };
        const after = applyEdit(now, changedOnly(now, draftOf(opened), draft), TODAY);
        expect(after).toMatchObject({ cover: "https://c.jpg", totalChapters: 120, rating: 4 });
    });

    it("does not switch a comic back to chapters that gained volumes meanwhile", () => {
        const opened = fakeComic();
        const now = { ...opened, volumes: [vol(true)] };
        const draft = changedOnly(now, draftOf(opened), { ...draftOf(opened), name: "X" });
        expect(losesVolumes(now, draft)).toBe(false);
        expect(applyEdit(now, draft, TODAY).volumes).toEqual(now.volumes);
    });
});

describe("platform edit", () => {
    it("applies a changed platform only and keeps one changed elsewhere otherwise", () => {
        const opened = fakeComic({ platform: ["Tapas"] });
        const now = { ...opened, platform: ["Tapas", "Webtoon"] };
        expect(changedOnly(now, draftOf(opened), { ...draftOf(opened), rating: 3 }).platform).toEqual(["Tapas", "Webtoon"]);
        const after = applyEdit(now, changedOnly(now, draftOf(opened), { ...draftOf(opened), platform: ["Paperback"] }), TODAY);
        expect(after.platform).toEqual(["Paperback"]);
    });
});

describe("applyEdit", () => {
    it("saves no more chapters read than a known total", () => {
        const before = fakeComic();
        expect(applyEdit(before, { ...draftOf(before), chaptersRead: 50, totalChapters: 10 }, TODAY).chaptersRead).toBe(10);
        expect(applyEdit(before, { ...draftOf(before), chaptersRead: 50, totalChapters: 0 }, TODAY).chaptersRead).toBe(50);
    });

    it("keeps the fields the form does not know", () => {
        const before = fakeComic({ favorite: true, dateFavorited: "x", dateAdded: "a", dateFinished: "f", lastRead: "l", status: "Reading" });
        const after = applyEdit(before, { ...draftOf(before), name: "New", author: ["Z"], rating: 5 }, TODAY);
        expect(after).toMatchObject({ name: "New", author: ["Z"], rating: 5, favorite: true, dateFavorited: "x", dateAdded: "a", dateFinished: "f", lastRead: "l", id: before.id });
    });

    it("takes status, counters, ids and links from the draft", () => {
        const before = fakeComic();
        const after = applyEdit(before, { ...draftOf(before), status: "Dropped", chaptersRead: 4, totalChapters: 8, malId: 1, comicVineId: 2, wikidataId: "Q3", url: "u", cover: "c", dateStarted: "2026-01-01" }, TODAY);
        expect(after).toMatchObject({ status: "Dropped", chaptersRead: 4, totalChapters: 8, malId: 1, comicVineId: 2, wikidataId: "Q3", url: "u", cover: "c", dateStarted: "2026-01-01" });
    });

    it("sets To be released for a release date that is new and in the future", () => {
        const before = fakeComic({ status: "Reading" });
        expect(applyEdit(before, { ...draftOf(before), releaseDate: "2027-01-01" }, TODAY)).toMatchObject({ status: "To be released", releaseDate: "2027-01-01" });
    });

    it("leaves a status picked by hand alone while the release date stays the same", () => {
        const before = fakeComic({ status: "To be released", releaseDate: "2027-01-01" });
        expect(applyEdit(before, { ...draftOf(before), status: "Reading" }, TODAY).status).toBe("Reading");
    });

    it("switching to volumes creates them and keeps the chapter counter", () => {
        const before = fakeComic({ chaptersRead: 12 });
        expect(applyEdit(before, { ...draftOf(before), mode: "volumes", volumeCount: 2 }, TODAY)).toMatchObject({ chaptersRead: 12, volumes: [{ name: "Volume 1" }, { name: "Volume 2" }] });
    });

    it("switching to chapters removes the volumes", () => {
        const before = fakeComic({ chaptersRead: 12, volumes: [vol(true)] });
        expect(applyEdit(before, { ...draftOf(before), mode: "chapters" }, TODAY)).toMatchObject({ chaptersRead: 12, volumes: [] });
    });

    it("stays in volume mode with the ticks untouched", () => {
        const before = fakeComic({ volumes: [vol(true), vol(false)] });
        expect(applyEdit(before, { ...draftOf(before), name: "X" }, TODAY).volumes).toEqual(before.volumes);
    });
});

describe("losesVolumes", () => {
    it("is true only when volumes exist and the draft switches to chapters", () => {
        const withVols = fakeComic({ volumes: [vol(true)] });
        expect(losesVolumes(withVols, { ...draftOf(withVols), mode: "chapters" })).toBe(true);
        expect(losesVolumes(withVols, draftOf(withVols))).toBe(false);
        const chapters = fakeComic();
        expect(losesVolumes(chapters, { ...draftOf(chapters), mode: "volumes", volumeCount: 3 })).toBe(false);
        expect(losesVolumes(chapters, draftOf(chapters))).toBe(false);
    });
});

describe("totals lock in an edit", () => {
    it("reads and applies the lock", () => {
        const e = fakeComic({ totalsLocked: true });
        expect(draftOf(e).totalsLocked).toBe(true);
        const draft = { ...draftOf(e), totalsLocked: false };
        expect(applyEdit(e, changedOnly(e, draftOf(e), draft), TODAY).totalsLocked).toBe(false);
    });
});
