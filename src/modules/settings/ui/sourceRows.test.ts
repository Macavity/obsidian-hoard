import { describe, expect, it, vi } from "vitest";
import type { SecretComponent as ObsidianSecretComponent, SettingDefinitionGroup, Setting as ObsidianSetting, SettingGroup } from "obsidian";
import { SecretComponent, Setting, secretComponents } from "../../../../test/__mocks__/obsidian";
import { defaultSettings } from "../domain/defaults";
import type { HoardSettings } from "../domain/model";
import { ControlBindings } from "./controls";
import type { RowContext } from "./rowContext";
import { type KeyName, type SecretState, type SourceTestResult, type SourcesActions, sourcesGroup } from "./sourceRows";

const DEFAULTS: Record<KeyName, string> = { tmdbKey: "hoard-tmdb-key", omdbKey: "hoard-omdb-key", tenraiKey: "hoard-tenrai-key", comicVineKey: "hoard-comicvine-key" };

interface Given {
    /** Names of the secrets this device holds. */
    existing?: string[];
    /** What the device stored instead of a default name; "" is an unlinked key. */
    chosen?: Partial<Record<KeyName, string>>;
    endpoint?: string;
}

function fakeActions(given: Given) {
    const existing = new Set(given.existing ?? []);
    const chosen = new Map(Object.entries(given.chosen ?? {}));
    const results: SourceTestResult[] = [];
    const secret = (name: KeyName): SecretState => {
        const picked = chosen.get(name);
        const secretName = picked ?? DEFAULTS[name];
        return { name: secretName, custom: picked !== undefined, found: existing.has(secretName) };
    };
    const setSecret = vi.fn((name: KeyName, secretName: string | null) => {
        if (secretName === DEFAULTS[name]) chosen.delete(name);
        else chosen.set(name, secretName ?? "");
        return Promise.resolve();
    });
    const closed = vi.fn();
    const test = vi.fn((): Promise<SourceTestResult> => Promise.resolve(results.shift() ?? { ok: true }));
    const refreshAll = vi.fn();
    const sourcesActions: SourcesActions = { secret, setSecret, closed, test, refreshAll };
    return { actions: { setSecret, closed, test, refreshAll }, sourcesActions, results };
}

function setup(given: Given = {}) {
    const settings: HoardSettings = { ...defaultSettings(), tenraiEndpoint: given.endpoint ?? "" };
    const ctx: RowContext = {
        settings: { get: () => settings, onChange: () => () => undefined },
        controls: new ControlBindings(),
        save: vi.fn((mutate: (s: HoardSettings) => void) => {
            mutate(settings);
            return Promise.resolve();
        }),
        refresh: () => undefined,
    };
    const fake = fakeActions(given);
    const group = sourcesGroup(ctx, (el) => new SecretComponent(null, el) as unknown as ObsidianSecretComponent, fake.sourcesActions);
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
const warned = (r: Rendered): boolean => r.setting.descEl.querySelector(".hoard-source-status.mod-warning") !== null;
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
const secretOf = (r: Rendered): SecretComponent => {
    const el = r.setting.controlEl.querySelector(".setting-secret-value");
    const component = el ? secretComponents.get(el) : undefined;
    if (!component) throw new Error("no secret picker");
    return component;
};

function type(r: Rendered, value: string): void {
    field(r).value = value;
    field(r).dispatchEvent(new Event("input"));
}

const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

describe("sourcesGroup", () => {
    it("lists the keyed sources, Cinemeta, Tenrai and the refresh", () => {
        const { group } = setup();
        expect(group.heading).toBe("Sources");
        expect(group.items?.map((i) => ("name" in i ? i.name : ""))).toEqual([
            "TMDB", "OMDb", "Cinemeta", "Tenrai endpoint", "Tenrai key", "Comic Vine", "Wikidata", "Refresh all titles",
        ]);
        const cinemeta = group.items?.find((i) => "name" in i && i.name === "Cinemeta");
        expect(cinemeta && "desc" in cinemeta ? cinemeta.desc : "").toMatch(/no key/i);
        const wikidata = group.items?.find((i) => "name" in i && i.name === "Wikidata");
        expect(wikidata && "desc" in wikidata ? wikidata.desc : "").toMatch(/no key/i);
        expect(wikidata && "render" in wikidata).toBe(false);
    });

    it("offers a secret picker instead of a key field and explains what each key adds", () => {
        const { group } = setup();
        for (const name of ["TMDB", "OMDb", "Tenrai key", "Comic Vine"]) {
            const row = render(group, name);
            expect(secretOf(row)).toBeDefined();
            expect(row.setting.controlEl.querySelector("input")).toBeNull();
        }
        expect(render(group, "TMDB").setting.descEl.textContent).toMatch(/collections/i);
        expect(render(group, "OMDb").setting.descEl.textContent).toMatch(/Rotten Tomatoes/);
        expect(render(group, "Comic Vine").setting.descEl.textContent).toMatch(/comic search/i);
    });

    it("points the picker at the default name and says 'No key' with a disabled test while the secret is missing", () => {
        const { group } = setup();
        const row = render(group, "TMDB");
        expect(secretOf(row).value).toBe("hoard-tmdb-key");
        expect(status(row)).toBe("No key");
        expect(warned(row)).toBe(false);
        expect(button(row).disabled).toBe(true);
    });

    it("says 'Key set' with an enabled test for a found secret, and names a picked one", () => {
        const found = render(setup({ existing: ["hoard-tmdb-key"] }).group, "TMDB");
        expect(status(found)).toBe("Key set · not tested");
        expect(button(found).disabled).toBe(false);
        const picked = render(setup({ existing: ["mine"], chosen: { tmdbKey: "mine" } }).group, "TMDB");
        expect(status(picked)).toBe("Key set · not tested · mine");
    });

    it("names a picked secret this device lacks, as a warning", () => {
        const row = render(setup({ chosen: { omdbKey: "elsewhere" } }).group, "OMDb");
        expect(status(row)).toBe("Secret “elsewhere” not found on this device");
        expect(warned(row)).toBe(true);
        expect(button(row).disabled).toBe(true);
    });

    it("tests only on click and shows the short error", async () => {
        const { group, actions, results } = setup({ existing: ["hoard-tmdb-key"] });
        const tmdb = render(group, "TMDB");
        expect(actions.test).not.toHaveBeenCalled();
        results.push({ ok: false, text: "Credential refused" });
        button(tmdb).click();
        await settle();
        expect(actions.test).toHaveBeenCalledWith("tmdb");
        expect(status(tmdb)).toBe("Credential refused");
        expect(warned(tmdb)).toBe(true);
        expect(button(tmdb).disabled).toBe(false);
    });

    it("stores a picked name, sends no request and clears the last test result", async () => {
        const { group, actions } = setup({ existing: ["hoard-tmdb-key", "other"] });
        const row = render(group, "TMDB");
        button(row).click();
        await settle();
        expect(status(row)).toBe("Working");
        actions.test.mockClear();
        secretOf(row).pick("other");
        await settle();
        expect(actions.setSecret).toHaveBeenCalledWith("tmdbKey", "other");
        expect(status(row)).toBe("Key set · not tested · other");
        expect(actions.test).not.toHaveBeenCalled();
    });

    it("drops a test result that a pick made stale", async () => {
        const { group } = setup({ existing: ["hoard-tmdb-key", "other"] });
        const row = render(group, "TMDB");
        button(row).click();
        secretOf(row).pick("other");
        await settle();
        expect(status(row)).toBe("Key set · not tested · other");
        expect(button(row).disabled).toBe(false);
    });

    it("unlinks the key when the picker is cleared, although the default secret exists", async () => {
        const { group, actions } = setup({ existing: ["hoard-tmdb-key"] });
        const row = render(group, "TMDB");
        secretOf(row).pick(null);
        await settle();
        expect(actions.setSecret).toHaveBeenCalledWith("tmdbKey", null);
        expect(status(row)).toBe("No key");
        expect(warned(row)).toBe(false);
        expect(button(row).disabled).toBe(true);
    });

    it("shows an unlinked key as such when the row opens", () => {
        const row = render(setup({ existing: ["hoard-tmdb-key"], chosen: { tmdbKey: "" } }).group, "TMDB");
        expect(secretOf(row).value).toBe("");
        expect(status(row)).toBe("No key");
    });

    it("shows the state the app holds even when the picked name could not be stored", async () => {
        const { group, actions } = setup({ existing: ["hoard-tmdb-key", "other"] });
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        actions.setSecret.mockImplementationOnce(() => Promise.reject(new Error("disk")));
        const row = render(group, "TMDB");
        button(row).click();
        await settle();
        secretOf(row).pick("other");
        await settle();
        expect(error).toHaveBeenCalled();
        expect(status(row)).toBe("Key set · not tested");
        error.mockRestore();
    });

    it("tells the app when a key row is torn down", () => {
        const { group, actions } = setup();
        render(group, "TMDB").cleanup?.();
        expect(actions.closed).toHaveBeenCalledTimes(1);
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
        const { group } = setup({ endpoint: "https://jikan.example.org/v4" });
        const endpoint = render(group, "Tenrai endpoint");
        expect(field(endpoint).value).toBe("https://jikan.example.org/v4");
        expect(status(endpoint)).toBe("Custom endpoint");
    });

    it("tests Tenrai without a secret; editing the endpoint or picking a secret makes the result stale", async () => {
        const { group, actions } = setup({ existing: ["mine"] });
        const key = render(group, "Tenrai key");
        const endpoint = render(group, "Tenrai endpoint");
        expect(key.setting.descEl.textContent).toMatch(/never to Tenrai/);
        expect(status(key)).toBe("Not tested");
        expect(button(key).disabled).toBe(false);
        button(key).click();
        await settle();
        expect(actions.test).toHaveBeenCalledWith("tenrai");
        expect(status(key)).toBe("Working");
        type(endpoint, "https://jikan.example.org");
        expect(status(key)).toBe("Not tested");
        button(key).click();
        await settle();
        secretOf(key).pick("mine");
        await settle();
        expect(status(key)).toBe("Not tested · mine");
    });

    it("still names a picked Tenrai secret this device lacks, and keeps its test available", () => {
        const key = render(setup({ chosen: { tenraiKey: "elsewhere" } }).group, "Tenrai key");
        expect(status(key)).toBe("Secret “elsewhere” not found on this device");
        expect(button(key).disabled).toBe(false);
    });

    it("tests the Comic Vine key on click", async () => {
        const { group, actions } = setup({ existing: ["hoard-comicvine-key"] });
        const comicVine = render(group, "Comic Vine");
        button(comicVine).click();
        await settle();
        expect(actions.test).toHaveBeenCalledWith("comicvine");
        expect(status(comicVine)).toBe("Working");
    });

    it("refreshes all titles through the app", () => {
        const { group, actions } = setup();
        button(render(group, "Refresh all titles")).click();
        expect(actions.refreshAll).toHaveBeenCalledTimes(1);
    });
});
