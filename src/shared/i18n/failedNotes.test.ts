import { afterEach, describe, expect, it } from "vitest";
import { failedNotes } from "./failedNotes";
import { setLanguage } from "./index";

afterEach(() => setLanguage("en"));

describe("failedNotes", () => {
    it("names the notes by their file name", () => {
        expect(failedNotes(["Movie/Heat", "Series/Dark", "Ran"])).toBe("Heat, Dark, Ran");
    });

    it("names the first five and counts the rest", () => {
        const ids = ["A", "B", "C", "D", "E", "F"].map((n) => `Movie/${n}`);
        expect(failedNotes(ids)).toBe("A, B, C, D, E … and 1 more");
        setLanguage("de");
        expect(failedNotes([...ids, "Movie/G"])).toBe("A, B, C, D, E … und 2 weitere");
    });
});
