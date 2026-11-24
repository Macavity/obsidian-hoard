import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, SHARED_SETTING_KEYS, defaultSettings } from "./defaults";
import { validateSettings } from "./validate";

describe("validateSettings", () => {
    it("yields the defaults for anything that is not a record", () => {
        for (const raw of [undefined, null, 1, "x", []]) expect(validateSettings(raw)).toEqual(defaultSettings());
    });

    it("keeps every valid value", () => {
        const custom = {
            ...defaultSettings(),
            statusColors: { ...defaultSettings().statusColors, Watching: "#000000" },
            typeColors: { Movie: "#111111", Series: "#222222", Anime: "#333333" },
            priorities: [{ name: "Urgent", color: "#FF0000" }],
            ratingTiers: [1, 2, 3, 4, 5].map((n) => ({ label: `L${n}`, color: `#00000${n}` })),
            seasonPalette: ["#ABCDEF"],
            halfStarRatings: true,
            episodeNumbering: "per-season",
            autoCompleteOnLastEpisode: false,
            setFinishDateAutomatically: true,
            dateFormat: "iso",
            cardSize: -3,
            cardSizePhone: 3,
            cardTextStyle: "inside",
            coloredTypeBadges: false,
            autoCreateFolders: true,
        };
        expect(validateSettings(structuredClone(custom))).toEqual(custom);
    });

    it("returns a fresh object that shares nothing with the input or the defaults", () => {
        const raw = { priorities: [{ name: "A", color: "#000000" }] };
        const s = validateSettings(raw);
        s.priorities[0]!.name = "B";
        s.seasonPalette.push("#FFFFFF");
        s.statusColors.Dropped = "#FFFFFF";
        expect(raw.priorities[0]!.name).toBe("A");
        expect(DEFAULT_SETTINGS.seasonPalette).toHaveLength(8);
        expect(DEFAULT_SETTINGS.statusColors.Dropped).toBe("#E24B4A");
    });

    // One broken value per field: that field falls back, every other field keeps its value.
    const broken: [keyof ReturnType<typeof defaultSettings>, unknown][] = [
        ["statusColors", "red"],
        ["typeColors", ["#000000"]],
        ["priorities", "Low"],
        ["ratingTiers", null],
        ["seasonPalette", {}],
        ["halfStarRatings", "yes"],
        ["episodeNumbering", null],
        ["autoCompleteOnLastEpisode", 1],
        ["setFinishDateAutomatically", "true"],
        ["dateFormat", "klingon"],
        ["cardSize", 7],
        ["cardSizePhone", "2"],
        ["cardTextStyle", ""],
        ["coloredTypeBadges", null],
        ["autoCreateFolders", "on"],
    ];
    it.each(broken)("falls back to the default for a broken %s only", (key, value) => {
        const s = validateSettings({ halfStarRatings: true, cardSize: 2, dateFormat: "iso", [key]: value });
        expect(s[key]).toEqual(DEFAULT_SETTINGS[key]);
        if (key !== "halfStarRatings") expect(s.halfStarRatings).toBe(true);
        if (key !== "cardSize") expect(s.cardSize).toBe(2);
        if (key !== "dateFormat") expect(s.dateFormat).toBe("iso");
    });

    it("covers every setting key in the broken-value table", () => {
        expect(broken.map(([k]) => k).sort()).toEqual([...SHARED_SETTING_KEYS].sort());
    });

    it("reads an empty episodeNumbering as absolute and keeps half stars (R6)", () => {
        const s = validateSettings({ episodeNumbering: null, halfStarRatings: true });
        expect(s.episodeNumbering).toBe("absolute");
        expect(s.halfStarRatings).toBe(true);
    });

    it("keeps the valid priorities and drops the broken one", () => {
        const s = validateSettings({ priorities: [{ name: "A", color: "#111111" }, "B", { name: "C", color: "#333333" }] });
        expect(s.priorities).toEqual([{ name: "A", color: "#111111" }, { name: "C", color: "#333333" }]);
    });

    it("uses the default priorities when none is valid", () => {
        expect(validateSettings({ priorities: [] }).priorities).toEqual(DEFAULT_SETTINGS.priorities);
        expect(validateSettings({ priorities: [{ name: "", color: "#111111" }] }).priorities).toEqual(DEFAULT_SETTINGS.priorities);
    });

    it("uses the default tiers unless exactly five are valid", () => {
        const four = [1, 2, 3, 4].map((n) => ({ label: `L${n}`, color: "#000000" }));
        expect(validateSettings({ ratingTiers: four }).ratingTiers).toEqual(DEFAULT_SETTINGS.ratingTiers);
        const withBroken = [...four, { label: "", color: "#000000" }];
        expect(validateSettings({ ratingTiers: withBroken }).ratingTiers).toEqual(DEFAULT_SETTINGS.ratingTiers);
    });

    it("uses the default palette when it is empty", () => {
        expect(validateSettings({ seasonPalette: [] }).seasonPalette).toEqual(DEFAULT_SETTINGS.seasonPalette);
        expect(validateSettings({ seasonPalette: ["", 3] }).seasonPalette).toEqual(DEFAULT_SETTINGS.seasonPalette);
    });

    it("falls back per colour inside the status and type maps", () => {
        const s = validateSettings({ statusColors: { Watching: "#000000", Dropped: "" }, typeColors: { Anime: 5, Movie: "#111111" } });
        expect(s.statusColors).toEqual({ ...DEFAULT_SETTINGS.statusColors, Watching: "#000000" });
        expect(s.typeColors).toEqual({ ...DEFAULT_SETTINGS.typeColors, Movie: "#111111" });
    });

    it("ignores status and type names it does not know", () => {
        const s = validateSettings({ statusColors: { Rewatch: "#000000" }, typeColors: { Docu: "#000000" } });
        expect(s.statusColors).not.toHaveProperty("Rewatch");
        expect(s.typeColors).not.toHaveProperty("Docu");
    });

    it("accepts only whole card size steps from -3 to 3", () => {
        expect(validateSettings({ cardSize: 1.5 }).cardSize).toBe(0);
        expect(validateSettings({ cardSize: -4 }).cardSize).toBe(0);
        expect(validateSettings({ cardSizePhone: -3 }).cardSizePhone).toBe(-3);
    });
});
