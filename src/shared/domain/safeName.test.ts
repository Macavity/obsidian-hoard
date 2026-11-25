import { describe, expect, it } from "vitest";
import { safeName } from "./safeName";

describe("safeName", () => {
    it("replaces each unsafe character with a dash", () => {
        expect(safeName("Fate/Zero: Part 1?")).toBe("Fate-Zero- Part 1-");
        expect(safeName('a*b"c\\d<e>f|g')).toBe("a-b-c-d-e-f-g");
    });

    it("keeps safe names unchanged", () => {
        expect(safeName("Severance")).toBe("Severance");
        expect(safeName("Re.Zero")).toBe("Re.Zero");
    });

    it("turns each leading dot into a dash", () => {
        expect(safeName(".hidden")).toBe("-hidden");
        expect(safeName("..x")).toBe("--x");
    });

    it("appends a dash to Windows device names, any case", () => {
        expect(safeName("CON")).toBe("CON-");
        expect(safeName("lpt1")).toBe("lpt1-");
        expect(safeName("COM9")).toBe("COM9-");
        expect(safeName("CONSOLE")).toBe("CONSOLE");
        expect(safeName("COM0")).toBe("COM0");
    });
});
