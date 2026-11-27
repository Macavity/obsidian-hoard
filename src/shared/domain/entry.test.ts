import { describe, expect, it } from "vitest";
import { fakeEntry } from "../../../test/helpers/fakeEntry";
import { withFavorite } from "./entry";

describe("withFavorite", () => {
    const now = new Date("2026-03-01T12:00:00.000Z");

    it("sets the favourite with the time it was set", () => {
        expect(withFavorite(fakeEntry(), true, now)).toMatchObject({ favorite: true, dateFavorited: now.toISOString() });
    });

    it("keeps the first date of an entry that already is a favourite", () => {
        const fav = fakeEntry({ favorite: true, dateFavorited: "2026-01-01T00:00:00.000Z" });
        expect(withFavorite(fav, true, now).dateFavorited).toBe("2026-01-01T00:00:00.000Z");
    });

    it("clears favourite and date, and changes nothing else", () => {
        const fav = fakeEntry({ favorite: true, dateFavorited: "2026-01-01T00:00:00.000Z", rating: 4 });
        expect(withFavorite(fav, false, now)).toEqual({ ...fav, favorite: false, dateFavorited: "" });
    });
});
