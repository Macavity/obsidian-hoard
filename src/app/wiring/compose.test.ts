import { afterEach, describe, expect, it, vi } from "vitest";
import type { Plugin as ObsidianPlugin } from "obsidian";
import { createFakeApp } from "../../../test/helpers/fakeApp";
import { Notice, Plugin, requestUrl as mockRequest } from "../../../test/__mocks__/obsidian";
import { WatchlistWriter } from "../../modules/watchlist/services/WatchlistWriter";
import { ComicsReader } from "../../modules/comics/services/comicsReader";
import { ComicsWriter } from "../../modules/comics/services/comicsWriter";
import { HOARD_VIEW_TYPE, type HoardView } from "../HoardView";
import { compose } from "./compose";

function host(files: Record<string, string> = {}) {
    const fake = createFakeApp(files);
    const plugin = Object.assign(new Plugin(), { app: fake.app }) as unknown as ObsidianPlugin;
    return { fake, plugin };
}

const tabLabels = (view: HoardView): string[] => Array.from(view.contentEl.querySelectorAll(".hoard-view-tabs__tab"), (b) => b.textContent ?? "");
/** The titles shown, each once though it sits on several shelves. */
const cardTitles = (view: HoardView): string[] => [...new Set(Array.from(view.contentEl.querySelectorAll(".hoard-card__title"), (c) => c.textContent ?? ""))];

/** The view the composition registered, opened. */
async function openedView(plugin: ObsidianPlugin): Promise<HoardView> {
    const view = (plugin as unknown as Plugin).views.get(HOARD_VIEW_TYPE)?.({}) as HoardView;
    await view.onOpen();
    return view;
}

afterEach(() => {
    Notice.shown.length = 0;
    Notice.durations.length = 0;
    vi.restoreAllMocks();
});

describe("compose", () => {
    it("starts on layout ready without creating anything, and unloads cleanly", async () => {
        const { fake, plugin } = host();
        const composition = compose(plugin);
        await composition.unload();
        expect([...fake.files.keys()]).toEqual([]);
        expect(Notice.shown).toEqual([]);
    });

    describe("a vault still being indexed at the start", () => {
        const DARK = "---\nName: Dark\nIMDb ID: tt5753856\n---\n";
        const LATER = "---\nName: Later\nIMDb ID: tt0903747\n---\n";
        const asked = (id: string): boolean => mockRequest.calls.some((c) => c.url.includes(id));
        const started = (plugin: ObsidianPlugin): Promise<void> => vi.waitFor(() => expect((plugin as unknown as Plugin).views.has(HOARD_VIEW_TYPE)).toBe(true));
        const pause = (): Promise<void> => new Promise((r) => setTimeout(r, 20));

        /** A vault with one note Obsidian has not read yet: its file cache is still missing. */
        function indexing() {
            mockRequest.calls.length = 0;
            const parts = host({ "Pending.md": "" });
            const cache = parts.fake.app.metadataCache;
            const read = cache.getFileCache.bind(cache);
            let pending = true;
            cache.getFileCache = (file) => (pending && file.path === "Pending.md" ? null : read(file));
            return { ...parts, finish: () => void (pending = false) };
        }

        it("asks for the seasons of a series each batch of the index delivers, until the index is complete", async () => {
            const { fake, plugin, finish } = indexing();
            const composition = compose(plugin);
            await started(plugin);
            fake.externalWrite("Hoard/Series/Dark.md", DARK);
            fake.indexed();
            await vi.waitFor(() => expect(asked("tt5753856")).toBe(true));
            finish();
            fake.externalWrite("Hoard/Series/Later.md", LATER);
            fake.indexed();
            await vi.waitFor(() => expect(asked("tt0903747")).toBe(true));
            // the index is complete: a note that comes later is no longer part of the start
            fake.externalWrite("Hoard/Series/Last.md", "---\nName: Last\nIMDb ID: tt0944947\n---\n");
            fake.indexed();
            await pause();
            expect(asked("tt0944947")).toBe(false);
            await composition.unload();
        });

        it("asks only once at the start when the vault is indexed already", async () => {
            mockRequest.calls.length = 0;
            const { fake, plugin } = host();
            const composition = compose(plugin);
            await started(plugin);
            fake.externalWrite("Hoard/Series/Dark.md", DARK);
            fake.indexed();
            await pause();
            expect(asked("tt5753856")).toBe(false);
            await composition.unload();
        });
    });

    it("registers the settings tab once the settings are loaded", async () => {
        const { plugin } = host();
        await compose(plugin).unload();
        expect((plugin as unknown as Plugin).settingTabs).toHaveLength(1);
    });

    it("keeps the settings tab when wiring the sources fails", async () => {
        const { fake, plugin } = host();
        Object.defineProperty(fake.app, "secretStorage", { get: () => { throw new Error("no secrets"); } });
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        await compose(plugin).unload();
        expect(error).toHaveBeenCalled();
        expect((plugin as unknown as Plugin).settingTabs).toHaveLength(1);
        expect(Notice.shown).toEqual(["Hoard could not load its notes. See the developer console for details."]);
    });

    it("registers the Hoard view and its command once the notes are read", async () => {
        const { plugin } = host();
        await compose(plugin).unload();
        expect([...(plugin as unknown as Plugin).views.keys()]).toEqual(["hoard-view"]);
        expect((plugin as unknown as Plugin).commands.map((c) => c.id)).toEqual(["open-panel", "add-title"]);
    });

    it("shows a notice for a base without a folder filter", async () => {
        const { plugin } = host({ "Hoard/Hoard.base": "hoard:\n  version: 1\n" });
        await compose(plugin).unload();
        expect(Notice.shown).toEqual(["Hoard: the folder filter in Hoard.base was not found; the base view may list other notes."]);
    });

    it("shows one notice and logs when the notes cannot be loaded", async () => {
        const { fake, plugin } = host();
        vi.spyOn(fake.app.vault, "getFiles").mockImplementation(() => { throw new Error("io"); });
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        await compose(plugin).unload();
        expect(Notice.shown).toEqual(["Hoard could not load its notes. See the developer console for details."]);
        expect(error).toHaveBeenCalled();
    });

    it("still registers an empty view, its ribbon entry and command when the settings cannot start", async () => {
        const { fake, plugin } = host();
        vi.spyOn(fake.app.vault, "getFiles").mockImplementation(() => { throw new Error("io"); });
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        await compose(plugin).unload();
        const p = plugin as unknown as Plugin;
        expect([...p.views.keys()]).toEqual(["hoard-view"]);
        expect(p.commands.map((c) => c.id)).toEqual(["open-panel", "add-title"]);
        expect(p.ribbonIcons).toHaveLength(1);
        expect(Notice.shown).toEqual(["Hoard could not load its notes. See the developer console for details."]);
        const view = p.views.get(HOARD_VIEW_TYPE)?.({}) as HoardView;
        await view.onOpen();
        expect(tabLabels(view)).toEqual(["Watchlist", "Comics"]);
        expect(view.contentEl.querySelector(".hoard-card")).toBeNull();
        view.contentEl.querySelector<HTMLElement>(".hoard-list__add")?.click();
        expect(Notice.shown).toHaveLength(2);
        p.commands.find((c) => c.id === "add-title")?.callback?.();
        await vi.waitFor(() => expect(Notice.shown).toHaveLength(3));
        await view.onClose();
    });

    it("keeps the view and the settings tab when reading the notes fails (entries-from-notes G10)", async () => {
        const { fake, plugin } = host();
        vi.spyOn(fake.app.vault, "getMarkdownFiles").mockImplementation(() => { throw new Error("io"); });
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        await compose(plugin).unload();
        expect(Notice.shown).toEqual(["Hoard could not load its notes. See the developer console for details."]);
        // logged once per owner, shown once
        expect(error).toHaveBeenCalledTimes(2);
        expect([...(plugin as unknown as Plugin).views.keys()]).toEqual(["hoard-view"]);
        expect((plugin as unknown as Plugin).settingTabs).toHaveLength(1);
    });

    it("shows a lasting notice when the device data comes from a newer plugin version (settings G12)", async () => {
        const { plugin } = host();
        (plugin as unknown as Plugin).data = { version: 2, ui: {} };
        await compose(plugin).unload();
        expect(Notice.shown).toEqual(["Hoard: data.json was written by a newer plugin version. Device settings are not saved until you update."]);
        expect(Notice.durations).toEqual([0]);
    });

    it("writes the pending edits of both owners on unload (careful-writing R6)", async () => {
        const { plugin } = host();
        const flush = vi.spyOn(WatchlistWriter.prototype, "flush");
        const flushComics = vi.spyOn(ComicsWriter.prototype, "flush");
        const composition = compose(plugin);
        await vi.waitFor(() => expect((plugin as unknown as Plugin).views.size).toBe(1));
        expect(flush).not.toHaveBeenCalled();
        await composition.unload();
        expect(flush).toHaveBeenCalledTimes(1);
        expect(flushComics).toHaveBeenCalledTimes(1);
    });

    it("shows a tab per owner with its notes, and reopens the tab used last", async () => {
        const { plugin } = host({ "Hoard/Movie/Heat.md": "---\nName: Heat\n---\n", "Hoard/Comics/Solo.md": "---\nName: Solo\n---\n" });
        await compose(plugin).unload();
        const view = await openedView(plugin);
        expect(tabLabels(view)).toEqual(["Watchlist", "Comics"]);
        expect(cardTitles(view)).toEqual(["Heat"]);
        view.contentEl.querySelectorAll<HTMLElement>(".hoard-view-tabs__tab")[1]?.click();
        expect(cardTitles(view)).toEqual(["Solo"]);
        await view.onClose();
        await vi.waitFor(() => expect((plugin as unknown as Plugin).data).toMatchObject({ ui: { tab: "comics" } }));
        const again = await openedView(plugin);
        expect(cardTitles(again)).toEqual(["Solo"]);
        await again.onClose();
    });

    it("keeps the watchlist usable when the comics cannot be read", async () => {
        const { plugin } = host({ "Hoard/Movie/Heat.md": "---\nName: Heat\n---\n" });
        vi.spyOn(ComicsReader.prototype, "start").mockImplementation(() => { throw new Error("io"); });
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        await compose(plugin).unload();
        expect(error).toHaveBeenCalledTimes(1);
        expect(Notice.shown).toEqual(["Hoard could not load its notes. See the developer console for details."]);
        const view = await openedView(plugin);
        expect(cardTitles(view)).toEqual(["Heat"]);
        await view.onClose();
    });

    it("keeps the watchlist usable when the comics cannot be wired, with an empty comics tab", async () => {
        const { plugin } = host({ "Hoard/Movie/Heat.md": "---\nName: Heat\n---\n" });
        vi.spyOn(ComicsWriter.prototype, "start").mockImplementation(() => { throw new Error("broken"); });
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        await compose(plugin).unload();
        expect(error).toHaveBeenCalledWith("[Hoard] could not load the comics", expect.any(Error));
        const view = await openedView(plugin);
        expect(tabLabels(view)).toEqual(["Watchlist", "Comics"]);
        expect(cardTitles(view)).toEqual(["Heat"]);
        view.contentEl.querySelectorAll<HTMLElement>(".hoard-view-tabs__tab")[1]?.click();
        expect(view.contentEl.querySelector(".hoard-list__add")).toBeNull();
        expect(cardTitles(view)).toEqual([]);
        expect(view.contentEl.querySelector(".hoard-shelf__empty")?.textContent).toBe("No favorites yet; mark a comic as favorite to see it here.");
        await view.onClose();
    });

    describe("the add dialog", () => {
        const sections = (): string[] => Array.from(document.body.querySelectorAll(".hoard-result-sections__label"), (l) => l.textContent ?? "");
        const clickTab = (view: HoardView, index: number): void => view.contentEl.querySelectorAll<HTMLElement>(".hoard-view-tabs__tab")[index]?.click();

        async function composed() {
            const { fake, plugin } = host({ "Hoard/Movie/Heat.md": "---\nName: Heat\n---\n" });
            Object.assign(fake.app.workspace, { getLeavesOfType: () => [{}], revealLeaf: () => Promise.resolve() });
            await compose(plugin).unload();
            return { fake, plugin, view: await openedView(plugin) };
        }

        afterEach(() => {
            document.body.empty();
        });

        it("opens from the watchlist tab with the watchlist kinds on top and the comics last", async () => {
            const { view } = await composed();
            view.contentEl.querySelector<HTMLElement>(".hoard-list__add")?.click();
            expect(sections()).toEqual(["Anime", "Series", "Movies", "Comics"]);
            await view.onClose();
        });

        it("opens from the comics tab with comics on top", async () => {
            const { view } = await composed();
            clickTab(view, 1);
            view.contentEl.querySelector<HTMLElement>(".hoard-list__add")?.click();
            expect(sections()).toEqual(["Comics", "Anime", "Series", "Movies"]);
            await view.onClose();
        });

        it("is opened by the command Add title with the kind of the open tab on top", async () => {
            const { plugin, view } = await composed();
            const command = (plugin as unknown as Plugin).commands.find((c) => c.id === "add-title");
            command?.callback?.();
            await vi.waitFor(() => expect(sections()).toEqual(["Anime", "Series", "Movies", "Comics"]));
            document.body.empty();
            clickTab(view, 1);
            command?.callback?.();
            await vi.waitFor(() => expect(sections()).toEqual(["Comics", "Anime", "Series", "Movies"]));
            await view.onClose();
        });

        it("opens the detail view of the comic after adding one, from the watchlist tab as well", async () => {
            const { fake, view } = await composed();
            view.contentEl.querySelector<HTMLElement>(".hoard-list__add")?.click();
            Array.from(document.body.querySelectorAll<HTMLElement>(".hoard-add-wizard__manual button")).find((b) => b.textContent === "Add Comic by hand")?.click();
            const title = document.body.querySelector<HTMLInputElement>('.hoard-form [aria-label="Title"]');
            if (!title) throw new Error("no title field");
            title.value = "Tower of God";
            title.dispatchEvent(new Event("input"));
            document.body.querySelector<HTMLElement>(".hoard-form .mod-cta")?.click();
            await vi.waitFor(() => expect(fake.files.has("Hoard/Comics/Tower of God.md")).toBe(true));
            await vi.waitFor(() => expect(document.body.querySelector(".hoard-detail__title")?.textContent).toBe("Tower of God"));
            expect(document.body.querySelector(".hoard-detail .hoard-chapter-counter, .hoard-detail [data-action='chapter-plus']")).not.toBeNull();
            await view.onClose();
        });

        it("leaves the comics out of the dialog when they cannot be wired", async () => {
            const { fake, plugin } = host({ "Hoard/Movie/Heat.md": "---\nName: Heat\n---\n" });
            vi.spyOn(ComicsWriter.prototype, "start").mockImplementation(() => { throw new Error("broken"); });
            vi.spyOn(console, "error").mockImplementation(() => undefined);
            Object.assign(fake.app.workspace, { getLeavesOfType: () => [{}], revealLeaf: () => Promise.resolve() });
            await compose(plugin).unload();
            const view = await openedView(plugin);
            view.contentEl.querySelector<HTMLElement>(".hoard-list__add")?.click();
            expect(sections()).toEqual(["Anime", "Series", "Movies"]);
            await view.onClose();
        });
    });
});
