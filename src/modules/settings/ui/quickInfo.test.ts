import { describe, expect, it } from "vitest";
import type { Setting as ObsidianSetting, SettingDefinitionRender, SettingGroup } from "obsidian";
import { Setting } from "../../../../test/__mocks__/obsidian";
import { setLanguage } from "../../../shared/i18n";
import { defaultSettings } from "../domain/defaults";
import { ControlBindings } from "./controls";
import { quickInfoGroup } from "./quickInfo";
import type { RowContext } from "./rowContext";

const ctx: RowContext = {
    settings: { get: () => defaultSettings(), onChange: () => () => undefined },
    controls: new ControlBindings(),
    save: () => Promise.resolve(),
    refresh: () => undefined,
};

function render(): HTMLElement {
    const group = quickInfoGroup(ctx);
    const host = document.createElement("div");
    for (const item of group.items ?? []) {
        const setting = new Setting(host);
        (item as SettingDefinitionRender).render(setting as unknown as ObsidianSetting, {} as SettingGroup);
    }
    return host;
}

describe("quickInfoGroup", () => {
    it("has three collapsed sections, Watchlist, Chapters or volumes and Sources", () => {
        const sections = Array.from(render().querySelectorAll("details"));
        expect(sections.map((d) => d.querySelector("summary")?.textContent)).toEqual(["Watchlist", "Chapters or volumes", "Sources"]);
        expect(sections.some((d) => d.open)).toBe(false);
    });

    it("explains the season line the edit form accepts", () => {
        const [watchlist] = Array.from(render().querySelectorAll("details"));
        expect(watchlist?.textContent).toContain("Season 3: 10 (4,6-7) [2027-03-01]");
    });

    it("explains that a comic counts chapters or volumes and what switching does", () => {
        const text = render().querySelectorAll("details")[1]?.textContent ?? "";
        for (const word of ["chapters", "volumes", "not released yet", "removes the volumes"]) expect(text).toContain(word);
    });

    it("names the source of each type and what a key adds", () => {
        const text = render().querySelectorAll("details")[2]?.textContent ?? "";
        for (const word of ["Tenrai", "Cinemeta", "TMDB", "OMDb", "Rotten Tomatoes", "AniList", "Comic Vine", "Wikidata"]) expect(text).toContain(word);
    });

    it("is written in German too", () => {
        setLanguage("de");
        try {
            const titles = Array.from(render().querySelectorAll("summary")).map((s) => s.textContent);
            expect(titles).toEqual(["Watchlist", "Kapitel oder Bände", "Quellen"]);
        } finally {
            setLanguage("en");
        }
    });
});
