import { describe, expect, it } from "vitest";
import { fakeComic } from "./entryFakes";
import { addVolume, editVolume, removeVolume } from "./volumes";

const two = fakeComic({ volumes: [{ name: "Volume 1", read: true, releaseDate: "" }, { name: "Volume 2", read: false, releaseDate: "" }] });

describe("volume edits", () => {
    it("adds an unread volume named after the count", () => {
        expect(addVolume(two).volumes.at(-1)).toEqual({ name: "Volume 3", read: false, releaseDate: "" });
        expect(addVolume(fakeComic()).volumes).toEqual([{ name: "Volume 1", read: false, releaseDate: "" }]);
    });

    it("removes the volume at an index and ignores one that is not there", () => {
        expect(removeVolume(two, 0).volumes.map((v) => v.name)).toEqual(["Volume 2"]);
        expect(removeVolume(two, 5)).toBe(two);
    });

    it("edits name and release date of one volume and keeps its tick", () => {
        expect(editVolume(two, 0, { name: "Omnibus", releaseDate: "2027-03-01" }).volumes[0]).toEqual({ name: "Omnibus", read: true, releaseDate: "2027-03-01" });
        expect(editVolume(two, 9, { name: "x" })).toBe(two);
    });
});
