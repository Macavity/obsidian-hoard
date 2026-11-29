import { describe, expect, it } from "vitest";
import { season } from "./entryFakes";
import { patchSeasons } from "./seasonsPatch";

describe("patchSeasons", () => {
    it("writes a new MAL ID and keeps unknown fields", () => {
        const raw = [{ Name: "Season 1", Episodes: 13, Note: "mine" }];
        const before = [season({ episodes: 13 })];
        expect(patchSeasons(raw, before, [{ ...before[0]!, malId: 40496 }])).toEqual([
            { Name: "Season 1", Episodes: 13, Note: "mine", "MAL ID": 40496 },
        ]);
    });

    it("changes only the edited field of the edited season and keeps unreadable texts and unknown fields", () => {
        const raw = [
            { Name: "Season 1", Episodes: 10, Skipped: "5, x", Note: "mine" },
            { Name: "Season 2", Episodes: 8, Watched: "1-3" },
        ];
        const before = [season({ episodes: 10 }), season({ name: "Season 2", episodes: 8, watched: [1, 2, 3] })];
        const after = [before[0]!, { ...before[1]!, watched: [1, 2, 3, 4] }];
        expect(patchSeasons(raw, before, after)).toEqual([
            { Name: "Season 1", Episodes: 10, Skipped: "5, x", Note: "mine" },
            { Name: "Season 2", Episodes: 8, Watched: "1-4" },
        ]);
    });

    it("rewrites an unreadable range text when exactly that field is edited, and removes an emptied one", () => {
        const raw = [{ Name: "Season 1", Episodes: 10, Watched: "x", Skipped: "2" }];
        const before = [season({ episodes: 10, skipped: [2] })];
        expect(patchSeasons(raw, before, [{ ...before[0]!, watched: [1], skipped: [] }])).toEqual([
            { Name: "Season 1", Episodes: 10, Watched: "1" },
        ]);
    });

    it("keeps an element the reader skipped in place", () => {
        const raw = ["junk", { Name: "Season 1", Episodes: 3 }];
        const before = [season({ episodes: 3 })];
        expect(patchSeasons(raw, before, [{ ...before[0]!, watched: [1] }])).toEqual([
            "junk",
            { Name: "Season 1", Episodes: 3, Watched: "1" },
        ]);
    });

    it("appends added seasons and drops removed ones", () => {
        const raw = [{ Name: "Season 1", Episodes: 3, X: 1 }, { Name: "Season 2", Episodes: 4 }];
        const before = [season({ episodes: 3 }), season({ name: "Season 2", episodes: 4 })];
        expect(patchSeasons(raw, before, [before[0]!])).toEqual([{ Name: "Season 1", Episodes: 3, X: 1 }]);
        const added = season({ name: "Season 3", episodes: 5 });
        expect(patchSeasons(raw, before, [...before, added])).toEqual([...raw, { Name: "Season 3", Episodes: 5 }]);
    });

    it("writes the full list when the note has none or one that does not match", () => {
        const after = [season({ episodes: 24, watched: [1] })];
        const full = [{ Name: "Season 1", Episodes: 24, Watched: "1" }];
        // no list in the note yet
        expect(patchSeasons(undefined, [season({ episodes: 24 })], after)).toEqual(full);
        expect(patchSeasons([{ Name: "Season 1", Episodes: 99999 }], [], after)).toEqual(full);
    });
});
