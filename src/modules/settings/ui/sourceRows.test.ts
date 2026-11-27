import { afterEach, describe, expect, it, vi } from "vitest";
import type { SettingDefinitionGroup, Setting as ObsidianSetting, SettingGroup } from "obsidian";
import { Notice, Setting } from "../../../../test/__mocks__/obsidian";
import { defaultSettings } from "../domain/defaults";
import type { HoardSettings } from "../domain/model";
import { ControlBindings } from "./controls";
import type { RowContext } from "./rowContext";
import { type KeyName, type SourceTestResult, type SourcesActions, sourcesGroup } from "./sourceRows";

function fakeActions(keys: Partial<Record<KeyName, string>> = {}) {
    const stored = new Map(Object.entries(keys));
    const results: SourceTestResult[] = [];
    const setKey = vi.fn((name: KeyName, value: string) => {
        stored.set(name, value);
        return Promise.resolve(true);
    });
    const test = vi.fn((): Promise<SourceTestResult> => Promise.resolve(results.shift() ?? { ok: true }));
    const refreshAll = vi.fn();
    const actions: SourcesActions = { key: (name) => stored.get(name) ?? "", setKey, test, refreshAll };
    return { actions: { setKey, test, refreshAll }, sourcesActions: actions, stored, results };
}

function setup(keys?: Partial<Record<KeyName, string>>, endpoint = "") {
    const settings: HoardSettings = { ...defaultSettings(), tenraiEndpoint: endpoint };
    const ctx: RowContext = {
        settings: { get: () => settings, onChange: () => () => undefined },
        controls: new ControlBindings(),
        save: vi.fn((mutate: (s: HoardSettings) => void) => {
            mutate(settings);
            return Promise.resolve();
        }),
        refresh: () => undefined,
    };
    const fake = fakeActions(keys);
    const group = sourcesGroup(ctx, fake.sourcesActions);
    return { ...fake, ctx, settings, group };
}

interface Rendered {
    setting: Setting;
    cleanup: (() => void) | undefined;
}

function render(group: SettingDefinitionGroup, name: string): Rendered {
    const def = group.items?.find((i) => "name" in i && i.name === name);
    if (!def || !("render" in def) || !def.render) throw new Error(`no rendered row ${name}`);
    const setting = new Setting(document.createElement("div"));
    const cleanup = def.render(setting as unknown as ObsidianSetting, {} as SettingGroup);
    return { setting, cleanup: cleanup ?? undefined };
}

const status = (r: Rendered): string => r.setting.descEl.querySelector(".hoard-source-status")?.textContent ?? "";
const field = (r: Rendered): HTMLInputElement => {
    const el = r.setting.controlEl.querySelector("input");
    if (!el) throw new Error("no input");
    return el;
};
const button = (r: Rendered): HTMLButtonElement => {
    const el = r.setting.controlEl.querySelector("button");
    if (!el) throw new Error("no button");
    return el;
};

function type(r: Rendered, value: string): void {
    field(r).value = value;
    field(r).dispatchEvent(new Event("input"));
}

const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

afterEach(() => {
    Notice.shown.length = 0;
    vi.useRealTimers();
});

describe("sourcesGroup", () => {
    it("lists the keyed sources, Cinemeta, Tenrai and the refresh", () => {
        const { group } = setup();
        expect(group.heading).toBe("Sources");
        expect(group.items?.map((i) => ("name" in i ? i.name : ""))).toEqual([
            "TMDB", "OMDb", "Cinemeta", "Tenrai endpoint", "Tenrai key", "Comic Vine", "Wikidata", "Refresh all titles",
        ]);
        const cinemeta = group.items?.find((i) => "name" in i && i.name === "Cinemeta");
        expect(cinemeta && "desc" in cinemeta ? cinemeta.desc : "").toMatch(/no key/i);
    });

    it("masks the keys and explains what each one adds", () => {
        const { group } = setup({ tmdbKey: "fake-tmdb" });
        const tmdb = render(group, "TMDB");
        expect(field(tmdb).type).toBe("password");
        expect(field(tmdb).value).toBe("fake-tmdb");
        expect(tmdb.setting.descEl.textContent).toMatch(/collections/i);
        expect(field(render(group, "OMDb")).type).toBe("password");
        expect(render(group, "OMDb").setting.descEl.textContent).toMatch(/Rotten Tomatoes/);
        expect(field(render(group, "Tenrai key")).type).toBe("password");
    });

    it("shows whether a key is set, and resets the status on every keystroke", async () => {
        const { group, actions, results } = setup({ omdbKey: "fake-omdb" });
        const omdb = render(group, "OMDb");
        expect(status(omdb)).toBe("Key set · not tested");
        results.push({ ok: true });
        button(omdb).click();
        expect(status(omdb)).toBe("Checking…");
        expect(button(omdb).disabled).toBe(true);
        await settle();
        expect(status(omdb)).toBe("Working");
        expect(button(omdb).disabled).toBe(false);
        type(omdb, "");
        expect(status(omdb)).toBe("No key");
        type(omdb, " other ");
        expect(status(omdb)).toBe("Key set · not tested");
        expect(actions.test).toHaveBeenCalledTimes(1);
    });

    it("tests only on click and shows the short error", async () => {
        const { group, actions, results } = setup();
        const tmdb = render(group, "TMDB");
        expect(status(tmdb)).toBe("No key");
        type(tmdb, "fake-tmdb");
        expect(actions.test).not.toHaveBeenCalled();
        results.push({ ok: false, text: "Credential refused" });
        button(tmdb).click();
        await settle();
        expect(actions.setKey).toHaveBeenCalledWith("tmdbKey", "fake-tmdb");
        expect(actions.test).toHaveBeenCalledWith("tmdb");
        expect(status(tmdb)).toBe("Credential refused");
        expect(tmdb.setting.descEl.querySelector(".hoard-source-status.mod-warning")).not.toBeNull();
    });

    it("drops a test result that a keystroke made stale", async () => {
        const { group } = setup({ tmdbKey: "fake-tmdb" });
        const tmdb = render(group, "TMDB");
        button(tmdb).click();
        type(tmdb, "fake-tmdb-2");
        await settle();
        expect(status(tmdb)).toBe("Key set · not tested");
    });

    it("stores a trimmed key once typing rests, and on leaving the page", async () => {
        vi.useFakeTimers();
        const { group, actions, stored } = setup();
        const tmdb = render(group, "TMDB");
        type(tmdb, " fake");
        type(tmdb, " fake-tmdb ");
        expect(actions.setKey).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(500);
        expect(actions.setKey).toHaveBeenCalledTimes(1);
        expect(stored.get("tmdbKey")).toBe("fake-tmdb");
        const omdb = render(group, "OMDb");
        type(omdb, "fake-omdb");
        omdb.cleanup?.();
        await vi.advanceTimersByTimeAsync(0);
        expect(stored.get("omdbKey")).toBe("fake-omdb");
    });

    it("tells once when the device would not keep a key", async () => {
        const { group, actions } = setup();
        actions.setKey.mockResolvedValue(false);
        const tmdb = render(group, "TMDB");
        type(tmdb, "fake-a");
        button(tmdb).click();
        await settle();
        type(tmdb, "fake-b");
        button(tmdb).click();
        await settle();
        expect(Notice.shown).toHaveLength(1);
    });

    it("explains the Tenrai endpoint and stores only a usable address", () => {
        const { group, settings } = setup();
        const endpoint = render(group, "Tenrai endpoint");
        expect(field(endpoint).placeholder).toBe("https://api.tenrai.org/v1");
        expect(status(endpoint)).toBe("Using Tenrai (default)");
        type(endpoint, "https://jikan.example.org/v4");
        expect(status(endpoint)).toBe("Custom endpoint");
        expect(settings.tenraiEndpoint).toBe("https://jikan.example.org/v4");
        type(endpoint, "https://user:pw@jikan.example.org");
        expect(status(endpoint)).toBe("Invalid address, using Tenrai");
        expect(settings.tenraiEndpoint).toBe("");
    });

    it("shows a stored custom endpoint", () => {
        const { group } = setup({}, "https://jikan.example.org/v4");
        const endpoint = render(group, "Tenrai endpoint");
        expect(field(endpoint).value).toBe("https://jikan.example.org/v4");
        expect(status(endpoint)).toBe("Custom endpoint");
    });

    it("tests Tenrai on click; editing the endpoint or the key makes the result stale", async () => {
        const { group, actions } = setup();
        const key = render(group, "Tenrai key");
        const endpoint = render(group, "Tenrai endpoint");
        expect(key.setting.descEl.textContent).toMatch(/never to Tenrai/);
        expect(status(key)).toBe("Not tested");
        button(key).click();
        await settle();
        expect(actions.test).toHaveBeenCalledWith("tenrai");
        expect(status(key)).toBe("Working");
        type(endpoint, "https://jikan.example.org");
        expect(status(key)).toBe("Not tested");
        button(key).click();
        await settle();
        type(key, "fake-tenrai");
        expect(status(key)).toBe("Not tested");
    });

    it("has a masked Comic Vine key that says what it adds and is tested on click, and Wikidata without a key", async () => {
        const { group, actions, stored } = setup();
        const comicVine = render(group, "Comic Vine");
        expect(field(comicVine).type).toBe("password");
        expect(comicVine.setting.descEl.textContent).toMatch(/comic search/i);
        expect(status(comicVine)).toBe("No key");
        type(comicVine, " fake-cv ");
        button(comicVine).click();
        await settle();
        expect(stored.get("comicVineKey")).toBe("fake-cv");
        expect(actions.test).toHaveBeenCalledWith("comicvine");
        expect(status(comicVine)).toBe("Working");
        const wikidata = group.items?.find((i) => "name" in i && i.name === "Wikidata");
        expect(wikidata && "desc" in wikidata ? wikidata.desc : "").toMatch(/no key/i);
        expect(wikidata && "render" in wikidata).toBe(false);
    });

    it("refreshes all titles through the app", () => {
        const { group, actions } = setup();
        button(render(group, "Refresh all titles")).click();
        expect(actions.refreshAll).toHaveBeenCalledTimes(1);
    });
});
