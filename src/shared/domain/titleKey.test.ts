import { describe, expect, it } from "vitest";
import { titleKey } from "./titleKey";

describe("titleKey", () => {
    it("drops accents and punctuation, collapses spaces and lowers the case", () => {
        expect(titleKey("  Pokémon: The   Movie! ")).toBe("pokemon the movie");
        expect(titleKey("進撃の巨人")).toBe("進撃の巨人");
        expect(titleKey("!!!")).toBe("");
    });
});
