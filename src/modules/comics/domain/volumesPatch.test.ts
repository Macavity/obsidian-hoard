import { describe, expect, it } from "vitest";
import type { Volume } from "./model";
import { patchVolumes } from "./volumesPatch";

const volume = (part: Partial<Volume> = {}): Volume => ({ name: "Volume 1", read: false, releaseDate: "", ...part });

describe("patchVolumes", () => {
    it("keeps a hand-added field in a volume object when a tick changes", () => {
        const raw = [{ Name: "Volume 1", Read: false, Isbn: "978-1" }, { Name: "Volume 2", Read: false }];
        const before = [volume(), volume({ name: "Volume 2" })];
        const after = [volume({ read: true }), volume({ name: "Volume 2" })];
        expect(patchVolumes(raw, before, after)).toEqual([{ Name: "Volume 1", Read: true, Isbn: "978-1" }, { Name: "Volume 2", Read: false }]);
    });

    it("sets and removes the release date field of a changed volume only", () => {
        const raw = [{ Name: "Volume 1", Read: false, "Release Date": "2027-03-01", X: 1 }];
        const before = [volume({ releaseDate: "2027-03-01" })];
        expect(patchVolumes(raw, before, [volume()])).toEqual([{ Name: "Volume 1", Read: false, X: 1 }]);
        expect(patchVolumes([{ Name: "Volume 1", Read: false }], [volume()], [volume({ releaseDate: "2027-03-01" })])).toEqual([
            { Name: "Volume 1", Read: false, "Release Date": "2027-03-01" },
        ]);
    });

    it("drops the elements of removed volumes and appends added ones", () => {
        const raw = [{ Name: "Volume 1", Read: false, X: 1 }, { Name: "Volume 2", Read: false }];
        const before = [volume(), volume({ name: "Volume 2" })];
        expect(patchVolumes(raw, before, [before[0]!])).toEqual([{ Name: "Volume 1", Read: false, X: 1 }]);
        expect(patchVolumes(raw, before, [...before, volume({ name: "Volume 3" })])).toEqual([...raw, { Name: "Volume 3", Read: false }]);
    });

    it("leaves elements the reader skipped where they are", () => {
        const raw = ["junk", { Name: "Volume 1", Read: false }, { Read: true }];
        expect(patchVolumes(raw, [volume()], [volume({ read: true })])).toEqual(["junk", { Name: "Volume 1", Read: true }, { Read: true }]);
    });

    it("writes the full list when the note's list does not match the volumes before", () => {
        const after = [volume({ read: true })];
        const full = [{ Name: "Volume 1", Read: true }];
        expect(patchVolumes(undefined, [volume()], after)).toEqual(full);
        expect(patchVolumes([{ Name: "Volume 1", Read: false }, { Name: "Volume 2", Read: false }], [volume()], after)).toEqual(full);
    });
});
