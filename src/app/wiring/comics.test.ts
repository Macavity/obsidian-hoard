import { afterEach, describe, expect, it, vi } from "vitest";
import { parse, stringify } from "yaml";
import { Plugin } from "../../../test/__mocks__/obsidian";
import { createFakeApp } from "../../../test/helpers/fakeApp";
import { memStore } from "../../../test/helpers/listTabHarness";
import { fakeComic } from "../../modules/comics/domain/entryFakes";
import { COMIC_LIST_STATE } from "../../modules/comics/domain/listConfig";
import { emptyComicSourceData } from "../../modules/comics/domain/sourceData";
import { ListStateStore } from "../../shared/listing/ListStateStore";
import { LocalStore } from "../../shared/storage/LocalStore";
import { comicsAddProvider, comicsBulkOwner, comicsOpeners, comicsViewTab, comicTabSources, detailSources, wireComics } from "./comics";
import { wireComicSources } from "./comicSources";
import { addDialog } from "./addDialog";
import { startSettings } from "./settings";

async function wire(files: Record<string, string> = {}) {
    const fake = createFakeApp(files);
    const settings = await startSettings(fake.app.vault, { parse, stringify }, () => undefined, vi.fn());
    const plugin = new Plugin();
    const wired = wireComics(Object.assign(plugin, { app: fake.app }), settings, vi.fn());
    wired.reader.start();
    return { fake, settings, plugin, ...wired };
}

const SOLO = "---\nName: Solo\nStatus: Reading\n---\n";

afterEach(() => {
    document.body.empty();
});

describe("wireComics", () => {
    it("reads Comics/ only and creates the base file with the first comic, not before", async () => {
        const { fake, reader, writer } = await wire({ "Hoard/Comics/Solo.md": SOLO, "Hoard/Movie/Heat.md": "---\nName: Heat\n---\n" });
        expect(reader.list().map((e) => e.id)).toEqual(["Comics/Solo"]);
        expect(fake.files.has("Hoard/Hoard.base")).toBe(false);
        await writer.create(fakeComic({ id: "", name: "Tower" }));
        expect(fake.files.has("Hoard/Hoard.base")).toBe(true);
    });

    it("stops reader and writer through the plugin's cleanups", async () => {
        const { plugin, fake, reader } = await wire({ "Hoard/Comics/Solo.md": SOLO });
        for (const cleanup of plugin.cleanups) cleanup();
        fake.externalDelete("Hoard/Comics/Solo.md");
        await new Promise((r) => setTimeout(r, 0));
        expect(reader.get("Comics/Solo")).toBeDefined();
    });
});

describe("comicsViewTab", () => {
    async function mounted() {
        const wired = await wire({ "Hoard/Comics/Solo.md": SOLO });
        const flat = COMIC_LIST_STATE.registry.ids.map((id) => ({ id, enabled: false }));
        const state = new ListStateStore(memStore(COMIC_LIST_STATE.storeKey, { layout: flat }), COMIC_LIST_STATE);
        const { app } = wired.fake;
        const { reader, writer } = wired;
        const local = new LocalStore({ loadData: () => Promise.resolve(undefined), saveData: () => Promise.resolve() });
        await local.load();
        const now = <T,>(task: () => Promise<T>): Promise<T> => task();
        const sources = wireComicSources({ local, comics: wired, keys: () => ({ comicVine: "", tenrai: "" }), endpoint: () => "", tenrai: now });
        const dialog = addDialog(app, [comicsAddProvider(wired, wired.settings.settings, sources)], () => (id) => openers.openDetail(id), () => false);
        const openers = comicsOpeners(app, reader, writer, wired.settings.settings, () => true, () => dialog("comic"), sources);
        const tab = comicsViewTab(app, reader, writer, wired.settings.settings, state, openers, sources);
        const host = document.body.createDiv();
        return { ...wired, tab, host, view: tab.mount(host) };
    }

    it("is the Comics tab with its comics and a +; a card opens the detail view, which has an Edit button", async () => {
        const { tab, host, view } = await mounted();
        expect([tab.id, tab.label, tab.icon]).toEqual(["comics", "Comics", "book-open"]);
        expect(host.querySelector(".hoard-card__title")?.textContent).toBe("Solo");
        expect(host.querySelector(".hoard-list__add")).not.toBeNull();
        host.querySelector<HTMLElement>(".hoard-card")?.click();
        expect(document.body.querySelector(".modal .hoard-detail__title")?.textContent).toBe("Solo");
        expect(document.body.querySelector(".modal .hoard-detail__footer .mod-cta")).not.toBeNull();
        expect(document.body.querySelector(".modal .hoard-detail-sources__none")?.textContent).toBe("No source id: this comic is tracked by hand.");
        view.destroy();
        expect(host.childElementCount).toBe(0);
    });

    it("adds a comic by hand behind + and opens its detail view", async () => {
        const { host, fake, reader, view } = await mounted();
        host.querySelector<HTMLElement>(".hoard-list__add")?.click();
        expect(document.body.querySelector(".modal-title")?.textContent).toBe("Add a title");
        Array.from(document.body.querySelectorAll<HTMLElement>(".hoard-add-wizard__manual button")).find((b) => b.textContent === "Add Comic by hand")?.click();
        const title = document.body.querySelector<HTMLInputElement>('.hoard-form [aria-label="Title"]');
        if (!title) throw new Error("no title field");
        title.value = "Tower of God";
        title.dispatchEvent(new Event("input"));
        document.body.querySelector<HTMLElement>(".hoard-form .mod-cta")?.click();
        await vi.waitFor(() => expect(fake.files.has("Hoard/Comics/Tower of God.md")).toBe(true));
        expect(reader.get("Comics/Tower of God")).toMatchObject({ status: "Plan to read" });
        expect(document.body.querySelector(".hoard-add-wizard")).toBeNull();
        await vi.waitFor(() => expect(document.body.querySelector(".hoard-detail__title")?.textContent).toBe("Tower of God"));
        view.destroy();
    });

    it("edits a comic from the card menu, and from the detail view", async () => {
        const { host, fake, reader, view } = await mounted();
        host.querySelector<HTMLElement>(".hoard-card__menu-btn")?.click();
        const edit = Array.from(host.querySelectorAll<HTMLElement>(".hoard-card-menu__item")).find((i) => i.textContent === "Edit");
        edit?.click();
        expect(document.body.querySelector(".modal-title")?.textContent).toBe("Edit: Solo");
        const type = (label: string, value: string): void => {
            const f = document.body.querySelector<HTMLInputElement>(`.hoard-form [aria-label="${label}"]`);
            if (!f) throw new Error(`no field ${label}`);
            f.value = value;
            f.dispatchEvent(new Event("input"));
        };
        type("Chapters read", "7");
        Array.from(document.body.querySelectorAll<HTMLElement>(".hoard-form button")).find((b) => b.textContent === "Save changes")?.click();
        await vi.waitFor(() => expect(reader.get("Comics/Solo")?.chaptersRead).toBe(7));
        expect(fake.files.get("Hoard/Comics/Solo.md")).toContain("Chapters Read: 7");
        await vi.waitFor(() => expect(document.body.querySelector(".modal-title")).toBeNull());
        host.querySelector<HTMLElement>(".hoard-card")?.click();
        document.body.querySelector<HTMLElement>(".hoard-detail__footer .mod-cta")?.click();
        expect(document.body.querySelector(".modal-title")?.textContent).toBe("Edit: Solo");
        view.destroy();
    });

    it("removes a note from the detail view after the question", async () => {
        const { host, fake, view } = await mounted();
        host.querySelector<HTMLElement>(".hoard-card")?.click();
        document.body.querySelector<HTMLElement>(".hoard-detail__footer .mod-warning")?.click();
        await vi.waitFor(() => expect(document.body.querySelector(".hoard-confirm__body")?.textContent).toBe('Move "Solo" to the trash?'));
        document.body.querySelector(".hoard-confirm__body")?.closest(".modal")?.querySelector<HTMLElement>(".mod-warning")?.click();
        await vi.waitFor(() => expect(fake.files.has("Hoard/Comics/Solo.md")).toBe(false));
        view.destroy();
    });

    it("toggles the favourite through the writer", async () => {
        const { host, reader, view } = await mounted();
        host.querySelector<HTMLElement>(".hoard-card__menu-btn")?.click();
        Array.from(host.querySelectorAll<HTMLElement>(".hoard-card-menu__item")).find((i) => i.textContent !== "Edit")?.click();
        await vi.waitFor(() => expect(reader.get("Comics/Solo")?.favorite).toBe(true));
        view.destroy();
    });

    it("asks before deleting the selection and moves the notes to the trash", async () => {
        const { host, fake, view } = await mounted();
        host.querySelector<HTMLElement>(".hoard-list__select")?.click();
        host.querySelector<HTMLElement>(".hoard-list__select-all")?.click();
        host.querySelector<HTMLElement>(".hoard-action-bar__delete")?.click();
        await vi.waitFor(() => expect(document.body.querySelector(".modal .hoard-confirm__body")?.textContent).toBe("Delete 1 selected item? This cannot be undone."));
        document.body.querySelector<HTMLButtonElement>(".modal .mod-warning")?.click();
        await vi.waitFor(() => expect(fake.files.has("Hoard/Comics/Solo.md")).toBe(false));
        view.destroy();
    });
});

describe("detailSources", () => {
    it("names the publisher from the cache of the comic's first key, and none without one", () => {
        const data = { ...emptyComicSourceData(), publisher: "Shueisha" };
        const cache = { get: (key: string) => (key === "mal-manga:2" ? data : undefined), onChange: () => () => undefined };
        const refresh = { queueCover: vi.fn(), refreshCover: vi.fn(() => Promise.resolve("found" as const)), refreshDue: vi.fn(), refreshEntry: vi.fn() };
        const detail = detailSources({ cache, refresh });
        expect(detail.publisherOf?.(fakeComic({ malId: 2 }))).toBe("Shueisha");
        expect(detail.publisherOf?.(fakeComic({ malId: 3 }))).toBe("");
        expect(detail.publisherOf?.(fakeComic())).toBe("");
    });
});

describe("comicTabSources", () => {
    it("shows the note's authors, else the cached ones of the comic's first key, and follows the cache", () => {
        const data = { ...emptyComicSourceData(), author: ["Cached"] };
        const listeners: ((key: string) => void)[] = [];
        const cache = { get: vi.fn((key: string) => (key === "mal-manga:2" ? data : undefined)), onChange: (cb: (key: string) => void) => (listeners.push(cb), () => undefined) };
        const refresh = { queueCover: vi.fn(), refreshCover: vi.fn(() => Promise.resolve("found" as const)), refreshDue: vi.fn(), refreshEntry: vi.fn() };
        const tab = comicTabSources({ cache, refresh });
        expect(tab.authorOf(fakeComic({ malId: 2, wikidataId: "Q1" }))).toEqual(["Cached"]);
        expect(tab.authorOf(fakeComic({ malId: 2, author: ["Note"] }))).toEqual(["Note"]);
        expect(tab.authorOf(fakeComic())).toEqual([]);
        const changed = vi.fn();
        tab.onChange(changed);
        listeners[0]?.("mal-manga:2");
        expect(changed).toHaveBeenCalled();
        tab.queueCover("Comics/A");
        void tab.refreshCover("Comics/A");
        expect(refresh.queueCover).toHaveBeenCalledWith("Comics/A");
        expect(refresh.refreshCover).toHaveBeenCalledWith("Comics/A");
    });
});

describe("comicsBulkOwner", () => {
    it("lists the gaps of every comic with a source id, classified by the cache's last checks and the Comic Vine key", () => {
        const entries = [
            fakeComic({ id: "Comics/Bare", malId: 1, cover: "c.jpg" }),
            fakeComic({ id: "Comics/Total", malId: 2, totalChapters: 40, cover: "c.jpg" }),
            fakeComic({ id: "Comics/Vols", malId: 3, volumes: [{ name: "1", read: false, releaseDate: "" }] }),
            fakeComic({ id: "Comics/Gone", malId: 4, comicVineId: 7, cover: "c.jpg" }),
            fakeComic({ id: "Comics/NoId" }),
        ];
        const lastResult = (key: string, field: string) => (key === "mal-manga:4" && field === "totals" ? "notfound" : undefined);
        const owner = (key: boolean) => comicsBulkOwner({ list: () => entries }, { refreshEntry: vi.fn() }, { prune: vi.fn(), lastResult }, { hasKey: () => key });
        expect(owner(false).gaps().map((g) => [g.id, g.gap, g.category])).toEqual([
            ["Comics/Bare", "totals", "fillable"],
            ["Comics/Vols", "cover", "fillable"],
            ["Comics/Gone", "totals", "elsewhere"],
        ]);
        expect(owner(false).gaps().at(-1)?.reason).toEqual({ kind: "key", source: "comicvine" });
        expect(owner(true).gaps().at(-1)?.reason).toEqual({ kind: "manual" });
    });
});
