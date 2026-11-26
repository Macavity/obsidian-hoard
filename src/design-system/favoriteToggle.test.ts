import { afterEach, describe, expect, it, vi } from "vitest";
import { Notice } from "../../test/__mocks__/obsidian";
import { fakeEntry } from "../../test/helpers/fakeEntry";
import { toggleFavorite } from "./favoriteToggle";

const NOW = new Date("2026-05-01T10:00:00.000Z");
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

afterEach(() => {
    Notice.shown.length = 0;
});

function run(entry = fakeEntry({ id: "Movie/Heat" }), result: Promise<{ id: string; ok: boolean }> = Promise.resolve({ id: "Movie/Heat", ok: true })) {
    const saveQuiet = vi.fn(() => result);
    toggleFavorite(entry.id, { get: (id) => (id === entry.id ? entry : undefined) }, { saveQuiet }, () => NOW);
    return saveQuiet;
}

describe("toggleFavorite", () => {
    it("saves the flipped favourite quietly, with the date of now", async () => {
        const saveQuiet = run();
        await settle();
        expect(saveQuiet).toHaveBeenCalledWith(expect.objectContaining({ favorite: false }), expect.objectContaining({ favorite: true, dateFavorited: NOW.toISOString() }));
        expect(Notice.shown).toEqual([]);
    });

    it("removes a favourite and its date", () => {
        const saveQuiet = run(fakeEntry({ id: "Movie/Heat", favorite: true, dateFavorited: "2026-01-01T00:00:00.000Z" }));
        expect(saveQuiet).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ favorite: false, dateFavorited: "" }));
    });

    it("shows a notice when the save reports a failure or throws", async () => {
        run(undefined, Promise.resolve({ id: "Movie/Heat", ok: false }));
        await settle();
        const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
        run(undefined, Promise.reject(new Error("disk")));
        await settle();
        expect(Notice.shown).toEqual(["Could not save the favorite.", "Could not save the favorite."]);
        log.mockRestore();
    });

    it("does nothing for an entry that is gone", () => {
        const saveQuiet = vi.fn();
        toggleFavorite("Movie/Gone", { get: () => undefined }, { saveQuiet }, () => NOW);
        expect(saveQuiet).not.toHaveBeenCalled();
    });
});
