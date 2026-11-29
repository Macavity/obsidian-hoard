import { afterEach, describe, expect, it, vi } from "vitest";
import type { App, Plugin as ObsidianPlugin, Setting as ObsidianSetting, SettingDefinitionItem, SettingGroup } from "obsidian";
import { Notice, Plugin, Setting } from "../../../../test/__mocks__/obsidian";
import { setLanguage } from "../../../shared/i18n";
import { defaultSettings } from "../domain/defaults";
import type { HoardSettings } from "../domain/model";
import type { SettingsRead, SettingsWrite } from "../services/SettingsService";
import { HoardSettingsTab } from "./SettingsTab";

/** In-memory settings: applies every update at once and records whether it was debounced. */
function fakeSettings(initial: HoardSettings = defaultSettings()) {
    const current = initial;
    const debounced: boolean[] = [];
    const update = vi.fn((mutate: (s: HoardSettings) => void, opts?: { debounce?: boolean }) => {
        mutate(current);
        debounced.push(opts?.debounce ?? false);
        return Promise.resolve();
    });
    const service: SettingsRead & SettingsWrite = {
        get: () => current,
        onChange: () => () => undefined,
        update,
        flush: () => Promise.resolve(),
    };
    return { service, current, debounced, update };
}

function mountSettings(initial?: HoardSettings) {
    const write = fakeSettings(initial);
    const plugin = new Plugin();
    const sources = { secret: () => ({ name: "hoard-tmdb-key", custom: false, found: false }), setSecret: () => Promise.resolve(), closed: () => undefined, test: () => Promise.resolve({ ok: true as const }), refreshAll: vi.fn() };
    const maintenance = { fetchMissingTotals: vi.fn() };
    const agents = { installSkills: vi.fn(() => Promise.resolve()), skillsStatus: vi.fn(() => Promise.resolve("missing" as const)) };
    const root = { root: () => "Hoard", move: vi.fn(() => Promise.resolve()) };
    const tab = new HoardSettingsTab(plugin.app as App, plugin as unknown as ObsidianPlugin, write.service, sources, maintenance, agents, root);
    return { tab, write, maintenance, agents, root };
}

interface Row {
    name: string;
    group: string;
    def: Record<string, unknown>;
}

/** Every row of the tab with the heading of its group ("" for rows outside a group). */
function rows(tab: HoardSettingsTab): Row[] {
    const out: Row[] = [];
    const walk = (items: SettingDefinitionItem[], group: string): void => {
        for (const item of items) {
            if ("type" in item && (item.type === "group" || item.type === "list")) walk(item.items ?? [], item.heading ?? "");
            else if ("name" in item) out.push({ name: item.name, group, def: item as unknown as Record<string, unknown> });
        }
    };
    walk(tab.getSettingDefinitions(), "");
    return out;
}

function groupRows(tab: HoardSettingsTab, heading: string): Row[] {
    return rows(tab).filter((r) => r.group === heading);
}

function row(tab: HoardSettingsTab, name: string, group?: string): Row {
    const hit = rows(tab).find((r) => r.name === name && (group === undefined || r.group === group));
    if (!hit) throw new Error(`no row ${name}`);
    return hit;
}

function controlOf(r: Row): { type: string; key: string; options?: Record<string, string> } {
    const control = r.def.control as { type: string; key: string; options?: Record<string, string> } | undefined;
    if (!control) throw new Error(`row ${r.name} has no control`);
    return control;
}

async function setControl(tab: HoardSettingsTab, r: Row, value: unknown): Promise<void> {
    await tab.setControlValue(controlOf(r).key, value);
}

function valueOf(tab: HoardSettingsTab, r: Row): unknown {
    return tab.getControlValue(controlOf(r).key);
}

/** Renders a `render` row into a mock setting row with real inputs. */
function renderRow(r: Row): Setting {
    const render = r.def.render as ((s: ObsidianSetting, g: SettingGroup) => void) | undefined;
    if (!render) throw new Error(`row ${r.name} is not rendered imperatively`);
    const setting = new Setting(document.createElement("div"));
    render(setting as unknown as ObsidianSetting, {} as SettingGroup);
    return setting;
}

function input(setting: Setting, type: string, at = 0): HTMLInputElement {
    const el = setting.controlEl.querySelectorAll<HTMLInputElement>(`input[type="${type}"]`)[at];
    if (!el) throw new Error(`no ${type} input`);
    return el;
}

function edit(el: HTMLInputElement, value: string): void {
    el.value = value;
    el.dispatchEvent(new Event("input"));
}

function listOf(tab: HoardSettingsTab, heading: string): Record<string, unknown> {
    const list = tab.getSettingDefinitions().find((i) => "heading" in i && i.heading === heading);
    if (!list) throw new Error(`no group ${heading}`);
    return list as unknown as Record<string, unknown>;
}

async function addPriority(tab: HoardSettingsTab, name: string, color = "#888780"): Promise<void> {
    const setting = renderRow(row(tab, "Add priority"));
    edit(input(setting, "text"), name);
    edit(input(setting, "color"), color);
    setting.controlEl.querySelector("button")?.click();
    await tick();
}

const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

afterEach(() => {
    Notice.shown.length = 0;
    setLanguage("en");
    vi.restoreAllMocks();
});

describe("HoardSettingsTab", () => {
    it("ends with three collapsed quick info sections", () => {
        const { tab } = mountSettings();
        const defs = tab.getSettingDefinitions();
        const last = defs[defs.length - 1] as { heading?: string; items?: { name: string }[] } | undefined;
        expect(last?.heading).toBe("Quick info");
        expect(last?.items?.map((i) => i.name)).toEqual(["Watchlist", "Chapters or volumes", "Sources"]);
    });

    it("has the maintenance group before the quick info, whose button hands the fetch of missing totals to the app", () => {
        const { tab, maintenance } = mountSettings();
        const headings = tab.getSettingDefinitions().flatMap((i) => ("heading" in i && i.heading ? [i.heading] : []));
        expect(headings.slice(-4)).toEqual(["Sources", "Agents", "Maintenance", "Quick info"]);
        renderRow(row(tab, "Fetch missing source data", "Maintenance")).controlEl.querySelector("button")?.click();
        expect(maintenance.fetchMissingTotals).toHaveBeenCalledTimes(1);
    });

    it("has the agents group, whose button hands the install to the app", () => {
        const { tab, agents } = mountSettings();
        renderRow(row(tab, "Agent skills", "Agents")).controlEl.querySelector("button")?.click();
        expect(agents.installSkills).toHaveBeenCalledTimes(1);
    });

    describe("behaviour switches (R8)", () => {
        it("shows the shipped values on a fresh install", () => {
            const { tab } = mountSettings();
            expect(valueOf(tab, row(tab, "Complete automatically on the last episode or chapter"))).toBe(true);
            expect(valueOf(tab, row(tab, "Set finish date automatically"))).toBe(false);
            expect(valueOf(tab, row(tab, "Episode numbering"))).toBe("absolute");
            expect(valueOf(tab, row(tab, "Half-star ratings"))).toBe(false);
        });

        it("saves a flipped switch at once", async () => {
            const { tab, write } = mountSettings();
            await setControl(tab, row(tab, "Half-star ratings"), true);
            await setControl(tab, row(tab, "Complete automatically on the last episode or chapter"), false);
            await setControl(tab, row(tab, "Set finish date automatically"), true);
            expect(write.current.halfStarRatings).toBe(true);
            expect(write.current.autoCompleteOnLastEpisode).toBe(false);
            expect(write.current.setFinishDateAutomatically).toBe(true);
            expect(write.debounced).toEqual([false, false, false]);
        });

        it("offers absolute and per-season numbering", async () => {
            const { tab, write } = mountSettings();
            const numbering = row(tab, "Episode numbering");
            expect(Object.keys(controlOf(numbering).options ?? {})).toEqual(["absolute", "per-season"]);
            await setControl(tab, numbering, "per-season");
            expect(write.current.episodeNumbering).toBe("per-season");
        });

        it("ignores a value of the wrong kind or an unknown key", async () => {
            const { tab, write } = mountSettings();
            await setControl(tab, row(tab, "Half-star ratings"), "yes");
            await setControl(tab, row(tab, "Episode numbering"), "klingon");
            await tab.setControlValue("nope", true);
            expect(write.update).not.toHaveBeenCalled();
            expect(tab.getControlValue("nope")).toBeUndefined();
        });
    });

    describe("priorities (R9)", () => {
        it("lists the shipped priorities with their colour", () => {
            const { tab } = mountSettings();
            const list = groupRows(tab, "Priorities");
            expect(list.map((r) => r.name)).toEqual(["Low", "Medium", "High"]);
            expect(list.map((r) => controlOf(r).type)).toEqual(["color", "color", "color"]);
            expect(valueOf(tab, list[2]!)).toBe("#E24B4A");
        });

        it("adds a priority with name and colour", async () => {
            const { tab, write } = mountSettings();
            await addPriority(tab, " Urgent ", "#ff0000");
            expect(write.current.priorities.at(-1)).toEqual({ name: "Urgent", color: "#ff0000" });
            expect(groupRows(tab, "Priorities").map((r) => r.name)).toEqual(["Low", "Medium", "High", "Urgent"]);
        });

        it("ignores an empty name and rejects a duplicate one with a notice", async () => {
            const { tab, write } = mountSettings();
            await addPriority(tab, "high");
            await addPriority(tab, "  ");
            expect(write.current.priorities.map((p) => p.name)).toEqual(["Low", "Medium", "High"]);
            expect(Notice.shown).toEqual(['"high" already exists.']);
            expect(write.update).not.toHaveBeenCalled();
        });

        it("recolours a priority", async () => {
            const { tab, write } = mountSettings();
            await setControl(tab, row(tab, "Medium", "Priorities"), "#123456");
            expect(write.current.priorities[1]).toEqual({ name: "Medium", color: "#123456" });
        });

        it("deletes a priority and renders the list again", async () => {
            const { tab, write } = mountSettings();
            const update = vi.spyOn(tab, "update");
            const onDelete = listOf(tab, "Priorities").onDelete as (i: number) => void;
            onDelete(0);
            await tick();
            expect(write.current.priorities.map((p) => p.name)).toEqual(["Medium", "High"]);
            expect(update).toHaveBeenCalled();
        });

        it("keeps the last priority", () => {
            const s = defaultSettings();
            s.priorities = [{ name: "Only", color: "#000000" }];
            const { tab, write } = mountSettings(s);
            (listOf(tab, "Priorities").onDelete as (i: number) => void)(0);
            expect(write.current.priorities).toHaveLength(1);
            expect(Notice.shown).toEqual(["Keep at least one priority."]);
        });

        it("offers no rename: a priority row has only a colour", () => {
            const { tab } = mountSettings();
            expect(groupRows(tab, "Priorities").every((r) => r.def.render === undefined)).toBe(true);
        });
    });

    describe("status colours (R10)", () => {
        it("offers a colour for each fixed status, nothing else", async () => {
            const { tab, write } = mountSettings();
            const list = groupRows(tab, "Status colors");
            expect(list.map((r) => r.name)).toEqual(["Watching", "Plan to watch", "Completed", "To be released", "Dropped"]);
            expect(list.every((r) => controlOf(r).type === "color")).toBe(true);
            expect(listOf(tab, "Status colors").onDelete).toBeUndefined();
            await setControl(tab, list[0]!, "#000000");
            expect(write.current.statusColors.Watching).toBe("#000000");
        });
    });

    describe("comic status colours", () => {
        it("offers a colour for each fixed comic status under its own heading", async () => {
            const { tab, write } = mountSettings();
            const list = groupRows(tab, "Comic status colors");
            expect(list.map((r) => r.name)).toEqual(["Reading", "Plan to read", "Completed", "To be released", "Dropped"]);
            expect(list.every((r) => controlOf(r).type === "color")).toBe(true);
            expect(listOf(tab, "Comic status colors").onDelete).toBeUndefined();
            await setControl(tab, list[0]!, "#000000");
            expect(write.current.comicStatusColors.Reading).toBe("#000000");
            expect(write.current.statusColors.Watching).toBe(defaultSettings().statusColors.Watching);
        });

        it("shows the comic status names in the UI language", () => {
            setLanguage("de");
            const { tab } = mountSettings();
            expect(groupRows(tab, "Comic-Statusfarben").map((r) => r.name)).toEqual(["Am Lesen", "Geplant", "Abgeschlossen", "Noch nicht erschienen", "Abgebrochen"]);
        });
    });

    describe("type colours (R11)", () => {
        it("offers only a colour per fixed type", async () => {
            const { tab, write } = mountSettings();
            const list = groupRows(tab, "Type colors");
            expect(list.map((r) => r.name)).toEqual(["Movie", "Series", "Anime", "Comics", "Books"]);
            expect(list.every((r) => controlOf(r).type === "color")).toBe(true);
            expect(listOf(tab, "Type colors").onDelete).toBeUndefined();
            await setControl(tab, list[1]!, "#123456");
            expect(write.current.typeColors.Series).toBe("#123456");
        });

        it("shows the type names in the UI language", () => {
            setLanguage("de");
            const { tab } = mountSettings();
            expect(groupRows(tab, "Typfarben").map((r) => r.name)).toEqual(["Film", "Serie", "Anime", "Comics", "Bücher"]);
        });
    });

    describe("rating tiers (R12)", () => {
        it("always shows five tiers with label and colour", () => {
            const { tab } = mountSettings();
            const tiers = groupRows(tab, "Rating tiers");
            expect(tiers.map((r) => r.name)).toEqual(["1 star", "2 stars", "3 stars", "4 stars", "5 stars"]);
            const fifth = renderRow(tiers[4]!);
            expect(input(fifth, "text").value).toBe("Masterpiece");
            expect(input(fifth, "color").value.toUpperCase()).toBe("#7F77DD");
        });

        it("renames a tier, saved delayed", () => {
            const { tab, write } = mountSettings();
            const fifth = renderRow(row(tab, "5 stars"));
            edit(input(fifth, "text"), " Meisterwerk ");
            expect(write.current.ratingTiers[4]?.label).toBe("Meisterwerk");
            expect(write.debounced).toEqual([true]);
        });

        it("drops an empty label and shows the previous one again on leaving the field", () => {
            const { tab, write } = mountSettings();
            const third = renderRow(row(tab, "3 stars"));
            const field = input(third, "text");
            edit(field, "  ");
            field.dispatchEvent(new Event("blur"));
            expect(write.current.ratingTiers[2]?.label).toBe("Good");
            expect(field.value).toBe("Good");
            expect(write.update).not.toHaveBeenCalled();
        });

        it("keeps a non-empty label on leaving the field", () => {
            const { tab } = mountSettings();
            const field = input(renderRow(row(tab, "3 stars")), "text");
            edit(field, "Fine");
            field.dispatchEvent(new Event("blur"));
            expect(field.value).toBe("Fine");
        });

        it("recolours a tier", () => {
            const { tab, write } = mountSettings();
            edit(input(renderRow(row(tab, "1 star")), "color"), "#010101");
            expect(write.current.ratingTiers[0]?.color).toBe("#010101");
            expect(write.current.ratingTiers).toHaveLength(5);
        });
    });

    describe("season palette (R13)", () => {
        it("recolours, appends and removes colours", async () => {
            const { tab, write } = mountSettings();
            const seasons = groupRows(tab, "Season colors");
            expect(seasons).toHaveLength(8);
            expect(seasons[0]?.name).toBe("Season 1");
            await setControl(tab, seasons[0]!, "#abcdef");
            expect(write.current.seasonPalette[0]).toBe("#abcdef");

            const list = listOf(tab, "Season colors");
            (list.addItem as { action(): void }).action();
            expect(write.current.seasonPalette).toHaveLength(9);
            expect(write.current.seasonPalette[8]).toBe("#888780");

            (list.onDelete as (i: number) => void)(0);
            expect(write.current.seasonPalette).toHaveLength(8);
            expect(write.current.seasonPalette[0]).toBe("#BA7517");
        });

        it("keeps the last colour", () => {
            const s = defaultSettings();
            s.seasonPalette = ["#000000"];
            const { tab, write } = mountSettings(s);
            (listOf(tab, "Season colors").onDelete as (i: number) => void)(0);
            expect(write.current.seasonPalette).toEqual(["#000000"]);
            expect(Notice.shown).toEqual(["Keep at least one season color."]);
        });
    });

    describe("date format (R14)", () => {
        it("shows an example date per option and saves the choice", async () => {
            const { tab, write } = mountSettings();
            const format = row(tab, "Date format");
            expect(controlOf(format).options).toEqual({
                european: "European: 31/12/2026",
                american: "American: 12/31/2026",
                iso: "ISO: 2026-12-31",
            });
            expect(valueOf(tab, format)).toBe("european");
            await setControl(tab, format, "american");
            expect(write.current.dateFormat).toBe("american");
        });
    });

    describe("card size and card text (R15)", () => {
        it("shows step and minimum width and saves the slider delayed", () => {
            const { tab, write } = mountSettings();
            const desktop = renderRow(row(tab, "Card size on desktop"));
            expect(desktop.descEl.textContent).toBe("Default · 160 px");
            const slider = input(desktop, "range");
            expect([slider.min, slider.max, slider.step]).toEqual(["-3", "3", "1"]);
            edit(slider, "1");
            expect(desktop.descEl.textContent).toBe("Large · 185 px");
            expect(write.current.cardSize).toBe(1);
            expect(write.current.cardSizePhone).toBe(0);
            expect(write.debounced).toEqual([true]);
        });

        it("has its own slider for the phone", () => {
            const { tab, write } = mountSettings();
            const phone = renderRow(row(tab, "Card size on phone"));
            edit(input(phone, "range"), "-3");
            expect(phone.descEl.textContent).toBe("Smallest · 100 px");
            expect(write.current.cardSizePhone).toBe(-3);
            expect(write.current.cardSize).toBe(0);
        });

        it("switches the card text between under and inside", async () => {
            const { tab, write } = mountSettings();
            const text = row(tab, "Card text");
            expect(Object.keys(controlOf(text).options ?? {})).toEqual(["under", "inside"]);
            expect(valueOf(tab, text)).toBe("under");
            await setControl(tab, text, "inside");
            expect(write.current.cardTextStyle).toBe("inside");
        });
    });

    describe("switches for badges and folders (R16, R17)", () => {
        it("colored type badges is on and can be turned off", async () => {
            const { tab, write } = mountSettings();
            const badges = row(tab, "Colored type badges");
            expect(valueOf(tab, badges)).toBe(true);
            await setControl(tab, badges, false);
            expect(write.current.coloredTypeBadges).toBe(false);
        });

        it("auto-create folders is off and can be turned on", async () => {
            const { tab, write } = mountSettings();
            const folders = row(tab, "Auto-create folders");
            expect(valueOf(tab, folders)).toBe(false);
            await setControl(tab, folders, true);
            expect(write.current.autoCreateFolders).toBe(true);
        });
    });

    describe("sources (ticket 13)", () => {
        it("ends with the sources group, whose endpoint edits the synced setting", () => {
            const { tab, write } = mountSettings();
            expect(groupRows(tab, "Sources").map((r) => r.name)).toContain("Tenrai endpoint");
            edit(input(renderRow(row(tab, "Tenrai endpoint", "Sources")), "text"), "https://jikan.example.org/v4");
            expect(write.current.tenraiEndpoint).toBe("https://jikan.example.org/v4");
            expect(write.debounced.at(-1)).toBe(true);
        });
    });

    describe("save failures", () => {
        it("logs a failed save and shows the user nothing", async () => {
            const { tab, write } = mountSettings();
            write.update.mockRejectedValue(new Error("could not create the base"));
            const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
            await expect(setControl(tab, row(tab, "Half-star ratings"), true)).resolves.toBeUndefined();
            await addPriority(tab, "Urgent");
            expect(error).toHaveBeenCalledTimes(2);
            expect(Notice.shown).toEqual([]);
        });
    });

    it("has every row in German too", () => {
        setLanguage("de");
        const { tab } = mountSettings();
        expect(row(tab, "Letzte Episode oder letztes Kapitel schließt ab")).toBeDefined();
        expect(row(tab, "Kartengröße auf dem Telefon")).toBeDefined();
        expect(groupRows(tab, "Bewertungsstufen").map((r) => r.name)[0]).toBe("1 Stern");
        expect(row(tab, "Alle Titel auffrischen", "Quellen")).toBeDefined();
    });
});
