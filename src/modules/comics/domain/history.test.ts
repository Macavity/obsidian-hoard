import { describe, expect, it } from "vitest";
import { MAX_EPISODE } from "../../../shared/domain/episodeRange";
import { fakeComic } from "./entryFakes";
import { comicHistoryOf } from "./history";
import type { Volume } from "./model";

const vol = (name: string, read: boolean): Volume => ({ name, read, releaseDate: "" });
const empty = { counts: {}, names: [] };

describe("comicHistoryOf", () => {
    it("records chapters read up", () => {
        const got = comicHistoryOf(fakeComic({ chaptersRead: 12 }), fakeComic({ chaptersRead: 15 }));
        expect(got).toEqual([{ action: "read", added: { counts: { Ch: [13, 14, 15] }, names: [] }, removed: empty }]);
    });

    it("records chapters taken back", () => {
        const got = comicHistoryOf(fakeComic({ chaptersRead: 15 }), fakeComic({ chaptersRead: 13 }));
        expect(got).toEqual([{ action: "read", added: empty, removed: { counts: { Ch: [14, 15] }, names: [] } }]);
    });

    it("cuts a jump beyond the maximum", () => {
        const got = comicHistoryOf(fakeComic({ chaptersRead: MAX_EPISODE - 1 }), fakeComic({ chaptersRead: MAX_EPISODE + 5 }));
        expect(got[0]).toMatchObject({ added: { counts: { Ch: [MAX_EPISODE] } } });
    });

    it("records volumes ticked and unticked by name", () => {
        const before = fakeComic({ volumes: [vol("V1", true), vol("V2", false)] });
        const after = fakeComic({ volumes: [vol("V1", false), vol("V2", true)] });
        expect(comicHistoryOf(before, after)).toEqual([{ action: "read", added: { counts: {}, names: ["V2"] }, removed: { counts: {}, names: ["V1"] } }]);
    });

    it("records nothing on a mode switch without progress", () => {
        expect(comicHistoryOf(fakeComic({ chaptersRead: 3 }), fakeComic({ chaptersRead: 3, volumes: [vol("V1", false)] }))).toEqual([]);
    });

    it("records status and rating after read", () => {
        const got = comicHistoryOf(fakeComic({ status: "Reading", rating: 0, chaptersRead: 1 }), fakeComic({ status: "Completed", rating: 8, chaptersRead: 2 }));
        expect(got.map((c) => c.action)).toEqual(["read", "status", "rating"]);
        expect(got[1]).toEqual({ action: "status", from: "Reading", to: "Completed" });
        expect(got[2]).toEqual({ action: "rating", value: 8 });
    });

    it("records nothing when nothing changed", () => {
        expect(comicHistoryOf(fakeComic(), fakeComic())).toEqual([]);
    });
});
