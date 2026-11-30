import { describe, expect, it } from "vitest";
import { NEUTRAL_COLOR } from "../../../shared/domain/color";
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
            comicStatusColors: { ...defaultSettings().comicStatusColors, Reading: "#010101" },
            typeColors: { Movie: "#111111", Series: "#222222", Anime: "#333333", Comics: "#444444", Books: "#555555" },
            priorities: [{ name: "Urgent", color: "#FF0000" }],
            watchPlatforms: [{ name: "Netflix", color: "#E50914" }, { name: "Plex", color: "#123456" }],
            readPlatforms: [{ name: "Kindle", color: "#FF9900" }],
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
            tenraiEndpoint: "https://jikan.example.org/v4",
            sourceKindCategories: { ...defaultSettings().sourceKindCategories, Manhwa: "Webtoon", Doujinshi: "" },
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
        ["comicStatusColors", "red"],
        ["typeColors", ["#000000"]],
        ["priorities", "Low"],
        ["watchPlatforms", "Netflix"],
        ["readPlatforms", {}],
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
        ["tenraiEndpoint", "https://user:pw@jikan.example.org"],
        ["sourceKindCategories", "Manga"],
    ];
    it.each(broken)("falls back to the default for a broken %s only", (key, value) => {
        const s = validateSettings({ halfStarRatings: true, cardSize: 2, dateFormat: "iso", [key]: value });
        expect(s[key]).toEqual(DEFAULT_SETTINGS[key]);
        if (key !== "halfStarRatings") expect(s.halfStarRatings).toBe(true);
        if (key !== "cardSize") expect(s.cardSize).toBe(2);
        if (key !== "dateFormat") expect(s.dateFormat).toBe("iso");
    });

    it("fills a missing kind mapping with same-name defaults", () => {
        expect(validateSettings({}).sourceKindCategories.Manhwa).toBe("Manhwa");
        expect(validateSettings({}).sourceKindCategories["Graphic novel"]).toBe("Graphic novel");
    });

    it("reads the kind mapping per kind: text trimmed, empty kept as none, anything else the default, unknown kinds dropped", () => {
        const s = validateSettings({ sourceKindCategories: { Manga: "  Comics ", Manhwa: "", Manhua: 3, Comic: null, Webtoon: "x" } });
        expect(s.sourceKindCategories).toMatchObject({ Manga: "Comics", Manhwa: "", Manhua: "Manhua", Comic: "Comic", "One-shot": "One-shot" });
        expect(Object.keys(s.sourceKindCategories)).not.toContain("Webtoon");
    });

    it("covers every setting key in the broken-value table", () => {
        expect(broken.map(([k]) => k).sort()).toEqual([...SHARED_SETTING_KEYS].sort());
    });

    it("reads an empty episodeNumbering as absolute and keeps half stars (R6)", () => {
        const s = validateSettings({ episodeNumbering: null, halfStarRatings: true });
        expect(s.episodeNumbering).toBe("absolute");
        expect(s.halfStarRatings).toBe(true);
    });

    it("keeps hex colours as the colour control and the defaults write them: #rgb, #rrggbb, with alpha, any case", () => {
        const s = validateSettings({ typeColors: { Movie: "#abc", Series: "#A1B2C3", Anime: "#11223344", Comics: "#ABCDEF", Books: "#123456" }, statusColors: { Watching: "#abcd" } });
        expect(s.typeColors).toEqual({ Movie: "#abc", Series: "#A1B2C3", Anime: "#11223344", Comics: "#ABCDEF", Books: "#123456" });
        expect(s.statusColors.Watching).toBe("#abcd");
    });

    it("takes the default colour of an entry whose stored colour is not a hex colour", () => {
        const d = defaultSettings();
        const s = validateSettings({
            typeColors: { Movie: "red", Series: "#12345", Anime: "#1D9E75; x" },
            statusColors: { Watching: "", Dropped: "#GGGGGG" },
            priorities: [{ name: "High", color: "blue" }, { name: "Urgent", color: "url(x)" }, { name: "Mine", color: "#010203" }],
            ratingTiers: d.ratingTiers.map((tier, i) => ({ label: `L${i}`, color: i === 2 ? "green" : tier.color })),
            seasonPalette: ["#ABCDEF", "nope", 3],
        });
        expect(s.typeColors).toEqual(d.typeColors);
        expect(s.statusColors.Watching).toBe(d.statusColors.Watching);
        expect(s.statusColors.Dropped).toBe(d.statusColors.Dropped);
        expect(s.priorities).toEqual([
            { name: "High", color: "#E24B4A" },
            { name: "Urgent", color: d.priorities[0]!.color },
            { name: "Mine", color: "#010203" },
        ]);
        expect(s.ratingTiers[2]).toEqual({ label: "L2", color: d.ratingTiers[2]!.color });
        expect(s.seasonPalette).toEqual(["#ABCDEF", d.seasonPalette[1], d.seasonPalette[2]]);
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

    it("fills comic status colours a stored file lacks", () => {
        const s = validateSettings({ statusColors: defaultSettings().statusColors });
        expect(Object.keys(s.comicStatusColors)).toEqual(["Reading", "Plan to read", "Completed", "To be released", "Dropped"]);
        expect(s.comicStatusColors).toEqual(DEFAULT_SETTINGS.comicStatusColors);
    });

    it("costs a bad comic status colour only its own entry", () => {
        const s = validateSettings({ comicStatusColors: { Reading: "#000000", Dropped: "nope", Rewatch: "#111111" } });
        expect(s.comicStatusColors).toEqual({ ...DEFAULT_SETTINGS.comicStatusColors, Reading: "#000000" });
        expect(s.comicStatusColors).not.toHaveProperty("Rewatch");
    });

    it("colours the comic statuses like their watchlist counterparts", () => {
        const { statusColors: w, comicStatusColors: c } = DEFAULT_SETTINGS;
        expect(c.Reading).toBe(w.Watching);
        expect(c["Plan to read"]).toBe(w["Plan to watch"]);
        expect(c.Completed).toBe(w.Completed);
        expect(c["To be released"]).toBe(w["To be released"]);
        expect(c.Dropped).toBe(w.Dropped);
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

    it("keeps a Tenrai endpoint only when it is an https address without login, query or hash", () => {
        expect(validateSettings({ tenraiEndpoint: " https://jikan.example.org/v4 " }).tenraiEndpoint).toBe("https://jikan.example.org/v4");
        for (const bad of ["https://user:pw@jikan.example.org", "http://jikan.example.org", "https://jikan.example.org/?a=1", "https://jikan.example.org/#x", "not a url", 3]) {
            expect(validateSettings({ tenraiEndpoint: bad }).tenraiEndpoint).toBe("");
        }
        expect(validateSettings({}).tenraiEndpoint).toBe("");
    });

    it("reads platform lists: drops nameless and duplicate items, repairs colours, keeps empty", () => {
        const s = validateSettings({
            watchPlatforms: [{ name: " Netflix ", color: "nope" }, { name: "netflix", color: "#000000" }, { color: "#111111" }, "x", { name: "Plex", color: "#222222" }],
            readPlatforms: [],
        });
        expect(s.watchPlatforms).toEqual([{ name: "Netflix", color: "#E50914" }, { name: "Plex", color: "#222222" }]);
        expect(s.readPlatforms).toEqual([]);
        expect(validateSettings({ watchPlatforms: "x" }).watchPlatforms).toEqual([]);
        expect(validateSettings({ readPlatforms: [{ name: "Own", color: 3 }] }).readPlatforms).toEqual([{ name: "Own", color: NEUTRAL_COLOR }]);
    });
});
