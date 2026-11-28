import { describe, expect, it } from "vitest";
import { NEUTRAL_COLOR } from "../../../shared/domain/color";
import { READ_PLATFORM_CATALOG, WATCH_PLATFORM_CATALOG, addPlatform, hasPlatform, togglePlatform } from "./platforms";

describe("platform catalog", () => {
    it("ships physical media neutral in both lists", () => {
        expect(WATCH_PLATFORM_CATALOG.find((p) => p.name === "Physical media")?.color).toBe(NEUTRAL_COLOR);
        expect(READ_PLATFORM_CATALOG.find((p) => p.name === "Print")?.color).toBe(NEUTRAL_COLOR);
    });
    it("has unique names", () => {
        for (const c of [WATCH_PLATFORM_CATALOG, READ_PLATFORM_CATALOG]) expect(new Set(c.map((p) => p.name.toLowerCase())).size).toBe(c.length);
    });
});

describe("togglePlatform", () => {
    const netflix = { name: "Netflix", color: "#E50914" };
    it("appends on, once", () => {
        expect(togglePlatform([], netflix, true)).toEqual([netflix]);
        expect(togglePlatform([{ name: "netflix", color: "#000" }], netflix, true)).toEqual([{ name: "netflix", color: "#000" }]);
    });
    it("removes off, ignoring case", () => {
        expect(togglePlatform([{ name: "NETFLIX", color: "#000" }, { name: "Kindle", color: "#111" }], netflix, false)).toEqual([{ name: "Kindle", color: "#111" }]);
    });
});

describe("addPlatform", () => {
    it("rejects empty and taken names", () => {
        expect(addPlatform([], "  ", "#123", [])).toBe("empty");
        expect(addPlatform([{ name: "Plex", color: "#123" }], " plex ", "#456", [])).toBe("exists");
    });
    it("appends trimmed", () => {
        expect(addPlatform([], " Plex ", "#123", [])).toEqual([{ name: "Plex", color: "#123" }]);
    });
    it("hasPlatform ignores case", () => {
        expect(hasPlatform([{ name: "Plex", color: "#123" }], "PLEX")).toBe(true);
    });

    it("stores the catalog spelling for a catalog name typed in any case", () => {
        expect(addPlatform([], "netflix", "#123456", WATCH_PLATFORM_CATALOG)).toEqual([{ name: "Netflix", color: "#123456" }]);
        expect(addPlatform([], " physical media ", "#123456", WATCH_PLATFORM_CATALOG)).toEqual([{ name: "Physical media", color: "#123456" }]);
    });
});
