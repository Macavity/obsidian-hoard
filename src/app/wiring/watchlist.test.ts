import type { App, TFile } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parse, stringify } from "yaml";
import { createFakeApp } from "../../../test/helpers/fakeApp";
import { Plugin } from "../../../test/__mocks__/obsidian";
import { movie, series } from "../../modules/watchlist/domain/entryFakes";
import type { SourceData } from "../../modules/watchlist/domain/sourceData";
import type { WatchEntry } from "../../modules/watchlist/domain/model";
import { detailsOf, hitOf } from "../../shared/api/fields";
import { found, type LookupResult } from "../../shared/api/lookup";
import type { TmdbCollection } from "../../shared/api/tmdbApi";
import { HOARD_VIEW_TYPE, HoardView } from "../HoardView";
import { storedSeasonFolds } from "./seasonFolds";
import { startSettings } from "./settings";
import { WATCH_LIST_STATE } from "../../modules/watchlist/domain/listState";
import { ListStateStore } from "../../shared/listing/ListStateStore";
import { registerHoardView } from "./hoardView";
import { addDialog } from "./addDialog";
import { createTabSearch, listCredits, tabBulk, watchlistBulkOwner, watchlistAddProvider, watchlistOpeners, watchlistViewTab, wireWatchlist } from "./watchlist";
import { memStore } from "../../../test/helpers/listTabHarness";

/** Every shelf off: the tab shows one flat grid. */
const memoryListState = (): ListStateStore =>
    new ListStateStore({
        get: <T>(_key: string, read: (v: unknown) => T | undefined) =>
            read({ layout: ["favorites", "recentlyAdded", "recentlyWatched", "recentlyReleased", "byType"].map((id) => ({ id, enabled: false })) }),
        set: () => Promise.resolve(),
    }, WATCH_LIST_STATE);
const noCredits = { of: () => ({ director: [], cast: [], studio: [] }), onChange: () => () => undefined };
const nothingDone = () => Promise.resolve({ done: 0, failed: 0, failedIds: [] });
const noBulk = { confirmDelete: () => Promise.resolve(false), remove: nothingDone, setStatus: nothingDone };

async function wire(files: Record<string, string> = {}) {
    const fake = createFakeApp(files);
    const settings = await startSettings(fake.app.vault, { parse, stringify }, () => undefined, vi.fn());
    const plugin = new Plugin();
    const notify = vi.fn();
    const wired = wireWatchlist(Object.assign(plugin, { app: fake.app }), settings, notify);
    wired.reader.start();
    return { fake, settings, plugin, notify, ...wired };
}

describe("wireWatchlist", () => {
    it("creates the base file with the first entry, not before (settings R3)", async () => {
        const { fake, writer } = await wire();
        expect([...fake.files.keys()]).toEqual([]);
        await writer.create(movie({ name: "Smoke Manual Title", status: "Watching" }));
        expect([...fake.files.keys()].sort()).toEqual(["Hoard/Hoard.base", "Hoard/Movie/Smoke Manual Title.md"]);
    });

    it("reads the notes of a synced base's root once it is adopted (settings R4)", async () => {
        const { fake, reader } = await wire();
        fake.externalWrite("Media/Series/Dark.md", "---\nName: Dark\n---\n");
        fake.externalWrite("Media/Hoard.base", 'filters:\n  and:\n    - file.inFolder("Media")\nhoard:\n  version: 1\n');
        await vi.waitFor(() => expect(reader.get("Series/Dark")?.name).toBe("Dark"));
        expect(fake.files.has("Hoard/Hoard.base")).toBe(false);
    });

    it("stops reader and writer through the plugin's cleanups", async () => {
        const { plugin, fake, reader } = await wire({ "Hoard/Movie/Heat.md": "---\nName: Heat\n---\n" });
        for (const cleanup of plugin.cleanups) cleanup();
        fake.externalDelete("Hoard/Movie/Heat.md");
        await new Promise((r) => setTimeout(r, 0));
        expect(reader.get("Movie/Heat")).toBeDefined();
    });
});

describe("tabBulk", () => {
    it("sets the status of the selection through the writer, stamping Last Watched, and moves deleted notes to the trash", async () => {
        const { fake, reader, writer } = await wire({ "Hoard/Movie/Heat.md": "---\nName: Heat\nStatus: Watching\n---\n", "Hoard/Movie/Ran.md": "---\nName: Ran\n---\n" });
        const bulk = tabBulk(fake.app, { reader, writer }, { removed: vi.fn() });
        expect(await bulk.setStatus(["Movie/Heat", "Movie/Gone"], "Completed")).toEqual({ done: 1, failed: 1, failedIds: ["Movie/Gone"] });
        await vi.waitFor(() => expect(reader.get("Movie/Heat")?.status).toBe("Completed"));
        expect(reader.get("Movie/Heat")?.lastWatched).not.toBe("");
        expect(await bulk.remove(["Movie/Heat", "Movie/Ran"])).toEqual({ done: 2, failed: 0, failedIds: [] });
        expect(fake.files.has("Hoard/Movie/Heat.md")).toBe(false);
    });

    it("shows no notice per note whose properties cannot be written: the run reports them", async () => {
        const { fake, reader, writer, notify } = await wire({ "Hoard/Movie/Heat.md": "---\nName: Heat\n---\n", "Hoard/Movie/Ran.md": "---\nName: Ran\n---\n" });
        const broken = Object.assign(new Error("bad yaml"), { name: "YAMLParseError" });
        vi.spyOn(fake.app.fileManager, "processFrontMatter").mockRejectedValue(broken);
        vi.spyOn(console, "warn").mockImplementation(() => undefined);
        const bulk = tabBulk(fake.app, { reader, writer }, { removed: vi.fn() });
        expect(await bulk.setStatus(["Movie/Heat", "Movie/Ran"], "Dropped")).toEqual({ done: 0, failed: 2, failedIds: ["Movie/Heat", "Movie/Ran"] });
        expect(notify).not.toHaveBeenCalled();
    });

    it("names the hidden ones in the delete question, and only then", async () => {
        const { fake, reader, writer } = await wire();
        const bulk = tabBulk(fake.app, { reader, writer }, { removed: vi.fn() });
        const question = async (count: number, hidden: number): Promise<string> => {
            const answer = bulk.confirmDelete(count, hidden);
            const text = document.body.querySelector(".modal .hoard-confirm__body")?.textContent ?? "";
            document.body.querySelector<HTMLButtonElement>(".modal .mod-warning")?.click();
            expect(await answer).toBe(true);
            return text;
        };
        expect(await question(3, 2)).toBe("Delete 3 selected items (2 of them hidden)? This cannot be undone.");
        expect(await question(1, 1)).toBe("Delete 1 selected item (hidden by the search or filter)? This cannot be undone.");
        expect(await question(3, 0)).toBe("Delete 3 selected items? This cannot be undone.");
    });

    it("drops the collapsed seasons of every title it really removed", async () => {
        const { fake, reader, writer } = await wire({ "Hoard/Movie/Heat.md": "---\nName: Heat\n---\n", "Hoard/Movie/Ran.md": "---\nName: Ran\n---\n" });
        const folds = { removed: vi.fn() };
        const remove = writer.remove.bind(writer);
        vi.spyOn(writer, "remove").mockImplementation((id) => (id === "Movie/Ran" ? Promise.reject(new Error("locked")) : remove(id)));
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        const bulk = tabBulk(fake.app, { reader, writer }, folds);
        expect(await bulk.remove(["Movie/Heat", "Movie/Ran"])).toEqual({ done: 1, failed: 1, failedIds: ["Movie/Ran"] });
        expect(folds.removed.mock.calls).toEqual([["Movie/Heat"]]);
    });
});

describe("registerHoardView with the watchlist tab", () => {
    async function registered(workspace: Record<string, unknown> = {}) {
        const { fake, settings, plugin, reader } = await wire({ "Hoard/Movie/Heat.md": "---\nName: Heat\n---\n" });
        const ws = { getLeavesOfType: vi.fn(() => []), getLeaf: vi.fn(() => ({ setViewState: vi.fn(() => Promise.resolve()) })), revealLeaf: vi.fn(() => Promise.resolve()), ...workspace };
        const host = Object.assign(plugin, { app: { ...fake.app, workspace: ws } });
        const openers = { openDetail: vi.fn(), openEdit: vi.fn(), toggleFavorite: vi.fn(), openAdd: vi.fn(), openSearchHelp: vi.fn(), openShelfCustomize: vi.fn() };
        const cards = { queueCover: vi.fn(), refresh: vi.fn(() => Promise.resolve("found" as const)) };
        const tab = watchlistViewTab(reader, settings.settings, openers, cards, { state: memoryListState(), credits: noCredits, bulk: noBulk, search: createTabSearch() });
        registerHoardView(host as never, [tab], memStore("tab"), openers.openAdd);
        return { plugin, ws, openers };
    }

    it("registers the view, the ribbon entry Hoard and the commands Open panel and Add title (R1)", async () => {
        const { plugin } = await registered();
        expect([...plugin.views.keys()]).toEqual([HOARD_VIEW_TYPE]);
        expect(plugin.ribbonIcons.map((r) => [r.icon, r.title])).toEqual([["tv", "Hoard"]]);
        expect(plugin.commands.map((c) => [c.id, c.name])).toEqual([["open-panel", "Open panel"], ["add-title", "Add title"]]);
    });

    it("brings the view to the front, then opens the add dialog from the command Add title", async () => {
        const { plugin, openers, ws } = await registered();
        plugin.commands.find((c) => c.id === "add-title")?.callback?.();
        await vi.waitFor(() => expect(openers.openAdd).toHaveBeenCalledTimes(1));
        expect(ws.revealLeaf).toHaveBeenCalledTimes(1);
    });

    it("opens the add dialog even when the view cannot be opened", async () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const { plugin, openers } = await registered({ revealLeaf: vi.fn(() => Promise.reject(new Error("gone"))) });
        plugin.commands.find((c) => c.id === "add-title")?.callback?.();
        await vi.waitFor(() => expect(openers.openAdd).toHaveBeenCalledTimes(1));
        error.mockRestore();
    });

    it("opens the view from the ribbon and from the command", async () => {
        const { plugin, ws } = await registered();
        plugin.ribbonIcons[0]?.callback();
        plugin.commands[0]?.callback?.();
        await vi.waitFor(() => expect(ws.revealLeaf).toHaveBeenCalledTimes(2));
        expect(ws.getLeaf).toHaveBeenCalledWith("tab");
    });

    it("logs a view that cannot be opened", async () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const { plugin } = await registered({ revealLeaf: vi.fn(() => Promise.reject(new Error("gone"))) });
        plugin.commands[0]?.callback?.();
        await vi.waitFor(() => expect(error).toHaveBeenCalledWith("[Hoard] could not open the view", expect.any(Error)));
        error.mockRestore();
    });

    it("builds a view that shows the watchlist tab with the vault's entries", async () => {
        const { plugin } = await registered();
        const view = plugin.views.get(HOARD_VIEW_TYPE)?.({}) as HoardView;
        await view.onOpen();
        expect(view.contentEl.querySelector(".hoard-list")).not.toBeNull();
        expect(view.contentEl.querySelector(".hoard-card__title")?.textContent).toBe("Heat");
        await view.onClose();
    });
});

describe("watchlistOpeners", () => {
    async function openers(files: Record<string, string> = { "Hoard/Movie/Heat.md": "---\nName: Heat\n---\n\n## Notes\n\n" }) {
        const wired = await wire(files);
        const openFile = vi.fn(() => Promise.resolve());
        const workspace = { getLeaf: vi.fn(() => ({ openFile })) };
        const app = { ...wired.fake.app, workspace } as unknown as App;
        const local = new Map<string, unknown>();
        const store = {
            get: <T>(key: string, read: (v: unknown) => T | undefined) => (local.has(key) ? read(local.get(key)) : undefined),
            set: vi.fn((key: string, v: unknown) => Promise.resolve(void local.set(key, v))),
            delete: vi.fn((key: string) => Promise.resolve(void local.delete(key))),
            renameKey: vi.fn(() => Promise.resolve()),
        };
        const folds = storedSeasonFolds(store);
        const search = { searchFor: vi.fn() };
        const sources = {
            gateway: {
                search: vi.fn(() => Promise.resolve({ hits: [], skipped: [] })),
                details: vi.fn(),
                resolveLink: vi.fn(),
                hasKey: vi.fn((_source: "tmdb" | "omdb") => false),
            },
            refresh: {
                adopt: vi.fn(() => Promise.resolve()),
                refreshDue: vi.fn(),
                refresh: vi.fn(() => Promise.resolve("found" as const)),
                collection: vi.fn((_entry: WatchEntry): Promise<LookupResult<TmdbCollection>> => Promise.resolve({ status: "notfound" })),
            },
            cache: { get: vi.fn((_key: string): SourceData | undefined => undefined), onChange: vi.fn(() => () => undefined) },
        };
        const dialog = addDialog(app, [watchlistAddProvider(wired, wired.settings.settings, sources)], () => (id) => openers.openDetail(id), () => false);
        const openers = watchlistOpeners(app, wired, wired.settings.settings, wired.settings.layout, folds, sources, search, () => dialog());
        return { ...wired, openFile, workspace, local, store, sources, openers, search };
    }
    const detail = (): HTMLElement | null => document.body.querySelector(".hoard-detail");
    const click = (sel: string): void => document.body.querySelector<HTMLElement>(sel)?.click();

    afterEach(() => {
        click(".hoard-detail .hoard-detail__footer .mod-cta");
        document.body.empty();
    });

    it("opens the search help and the rows dialog on the app", async () => {
        const { openers: o } = await openers();
        o.openSearchHelp({ title: "Search tips", intro: "", examples: [], searches: "", numberRanges: "", note: "" }, [{ name: "title", text: true, number: false }]);
        expect(document.body.querySelector(".hoard-search-help")).not.toBeNull();
        const rows = [{ id: "favorites", label: "Favorites", enabled: true }];
        o.openShelfCustomize({ title: "Rows", hint: "", moveUp: "", moveDown: "", rows: () => rows, onToggle: vi.fn(), onMove: vi.fn() });
        expect(document.body.querySelector(".hoard-shelf-customize__name")?.textContent).toBe("Favorites");
    });

    it("opens the detail view of an entry, nothing for an unknown id", async () => {
        const { openers: o } = await openers();
        o.openDetail("Movie/Gone");
        expect(detail()).toBeNull();
        o.openDetail("Movie/Heat");
        expect(detail()?.querySelector(".hoard-detail__title")?.textContent).toBe("Heat");
        expect(detail()?.querySelector(".hoard-detail__progress .hoard-episodes__mark-watched")?.textContent).toBe("Mark as watched");
    });

    it("closes the detail view and sets the tab search when a credit name is clicked", async () => {
        const { openers: o, sources, search } = await openers({ "Hoard/Movie/Heat.md": "---\nName: Heat\nIMDb ID: tt0113277\n---\n" });
        sources.cache.get.mockImplementation(() => ({ director: ["Michael Mann"], cast: [], studio: [], trailer: "", ratings: [], ratingsAt: 0, collection: null }));
        o.openDetail("Movie/Heat");
        click(".hoard-detail .hoard-credits__name-text");
        expect(search.searchFor).toHaveBeenCalledWith('director:"Michael Mann"');
        expect(detail()).toBeNull();
    });

    it("toggles the favourite through the writer without the Date Modified stamp", async () => {
        const { openers: o, fake, reader } = await openers();
        o.toggleFavorite("Movie/Heat");
        await vi.waitFor(() => expect(reader.get("Movie/Heat")?.favorite).toBe(true));
        expect(fake.files.get("Hoard/Movie/Heat.md")).not.toContain("Date Modified");
    });

    it("shows the cached source data under the entry's source key and asks for what is due", async () => {
        const { openers: o, sources } = await openers({ "Hoard/Movie/Heat.md": "---\nName: Heat\nIMDb ID: tt0113277\n---\n" });
        sources.cache.get.mockImplementation((key: string) =>
            key === "imdb:tt0113277" ? { director: ["Michael Mann"], cast: [], studio: [], trailer: "", ratings: [], ratingsAt: 0, collection: null } : undefined);
        o.openDetail("Movie/Heat");
        expect(sources.refresh.refreshDue).toHaveBeenCalledWith("Movie/Heat");
        expect(detail()?.querySelector(".hoard-detail__credits .hoard-credits__name")?.textContent).toBe("Michael Mann");
        click(".hoard-detail .hoard-credits__refresh");
        expect(sources.refresh.refresh).toHaveBeenCalledWith("Movie/Heat", "credits");
        click(".hoard-detail .hoard-credits__add");
        expect(detail()).not.toBeNull();
    });

    it("shows the season grids and remembers a collapsed season on the device", async () => {
        const note = "---\nName: Dark\nSeasons:\n  - Name: Season 1\n    Episodes: 2\n---\n";
        const { openers: o, local } = await openers({ "Hoard/Series/Dark.md": note });
        o.openDetail("Series/Dark");
        expect(detail()?.querySelectorAll(".hoard-episodes__cell")).toHaveLength(2);
        click(".hoard-episodes__header");
        expect(local.get("collapsedSeasons:Series/Dark")).toEqual([0]);
    });

    it("drops the collapsed seasons of a removed entry", async () => {
        const { openers: o, store } = await openers();
        o.openDetail("Movie/Heat");
        click(".hoard-detail__footer .mod-warning");
        Array.from(document.body.querySelectorAll<HTMLElement>(".modal-button-container .mod-warning")).at(-1)?.click();
        await vi.waitFor(() => expect(store.delete).toHaveBeenCalledWith("collapsedSeasons:Movie/Heat"));
    });

    it("opens the note from the detail view in the active tab", async () => {
        const { openers: o, openFile, workspace } = await openers();
        o.openDetail("Movie/Heat");
        click(".hoard-detail__open-note");
        expect(workspace.getLeaf).toHaveBeenCalledWith(false);
        expect(openFile).toHaveBeenCalledWith(expect.objectContaining({ path: "Hoard/Movie/Heat.md" }));
        expect(detail()).toBeNull();
    });

    it("reports a note that is gone and logs one that cannot be opened", async () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const { openers: o, fake, openFile } = await openers();
        o.openDetail("Movie/Heat");
        openFile.mockReturnValueOnce(Promise.reject(new Error("busy")));
        click(".hoard-detail__open-note");
        await vi.waitFor(() => expect(error).toHaveBeenCalledWith("[Hoard] could not open the note", expect.any(Error)));
        o.openDetail("Movie/Heat");
        await fake.app.vault.rename(fake.app.vault.getAbstractFileByPath("Hoard/Movie/Heat.md") as TFile, "Heat.md");
        click(".hoard-detail__open-note");
        expect(detail()).not.toBeNull();
        error.mockRestore();
    });

    it("asks before removing, with the entry's name", async () => {
        const { openers: o } = await openers();
        o.openDetail("Movie/Heat");
        click(".hoard-detail__footer .mod-warning");
        const question = Array.from(document.body.querySelectorAll(".hoard-confirm__body")).at(-1);
        expect(question?.textContent).toBe('Move "Heat" to the trash?');
        Array.from(document.body.querySelectorAll<HTMLElement>(".modal-button-container button")).at(-1)?.click();
    });

    it("opens the edit form from the card menu and from the detail view", async () => {
        const { openers: o } = await openers();
        o.openEdit("Movie/Heat");
        expect(document.body.querySelector(".modal-title")?.textContent).toBe("Edit: Heat");
        document.body.empty();
        o.openDetail("Movie/Heat");
        click(".hoard-detail__footer .mod-cta");
        expect(detail()).toBeNull();
        expect(document.body.querySelector(".modal-title")?.textContent).toBe("Edit: Heat");
    });

    it("moves the note on a rename in the edit form and takes the collapsed seasons along", async () => {
        const { openers: o, fake, store } = await openers();
        o.openEdit("Movie/Heat");
        const title = document.body.querySelector<HTMLInputElement>('.hoard-form [aria-label="Title"]');
        if (!title) throw new Error("no title field");
        title.value = "Heat (1995)";
        title.dispatchEvent(new Event("input"));
        click(".hoard-form .mod-cta");
        await vi.waitFor(() => expect(fake.files.has("Hoard/Movie/Heat (1995).md")).toBe(true));
        expect(store.renameKey).toHaveBeenCalledWith("collapsedSeasons:Movie/Heat", "collapsedSeasons:Movie/Heat (1995)");
    });

    /** Picks "Add Movie by hand" in the open add dialog and fills the form. */
    const addByHand = (name: string, status = "Plan to watch"): void => {
        Array.from(document.body.querySelectorAll<HTMLButtonElement>(".hoard-add-wizard__manual button")).find((b) => b.textContent === "Add Movie by hand")?.click();
        const set = (label: string, value: string, event: string): void => {
            const el = document.body.querySelector<HTMLInputElement>(`.hoard-form [aria-label="${label}"]`);
            if (!el) throw new Error(`no field ${label}`);
            el.value = value;
            el.dispatchEvent(new Event(event));
        };
        set("Title", name, "input");
        set("Status", status, "change");
        click(".hoard-form .mod-cta");
    };

    it("adds an entry behind \"+\" through the add dialog and opens its detail view", async () => {
        const { openers: o, fake, reader } = await openers();
        o.openAdd();
        expect(document.body.querySelector(".modal-title")?.textContent).toBe("Add a title");
        addByHand("Smoke Manual Title", "Watching");
        await vi.waitFor(() => expect(fake.files.has("Hoard/Movie/Smoke Manual Title.md")).toBe(true));
        expect(reader.get("Movie/Smoke Manual Title")?.status).toBe("Watching");
        expect(document.body.querySelector(".hoard-add-wizard")).toBeNull();
        await vi.waitFor(() => expect(detail()?.querySelector(".hoard-detail__title")?.textContent).toBe("Smoke Manual Title"));
    });

    it("adds a missing part of a film's collection from its detail view as a film to watch", async () => {
        const { openers: o, sources, fake, reader } = await openers({ "Hoard/Movie/The Matrix.md": "---\nName: The Matrix\nTMDB ID: 603\n---\n" });
        const matrix: TmdbCollection = {
            id: 2344,
            name: "The Matrix Collection",
            overview: "",
            posterUrl: "",
            parts: [
                { tmdbId: 603, title: "The Matrix", releaseDate: "1999-03-31", posterUrl: "" },
                { tmdbId: 604, title: "The Matrix Reloaded", releaseDate: "2003-05-15", posterUrl: "" },
            ],
        };
        const reloaded = detailsOf(hitOf("tmdb", "movie", { tmdbId: 604, title: "The Matrix Reloaded", releaseDate: "2003-05-15" }), { runtime: 138 });
        sources.gateway.hasKey.mockReturnValue(true);
        sources.refresh.collection.mockResolvedValue(found(matrix));
        sources.gateway.details.mockResolvedValue(found(reloaded));
        o.openDetail("Movie/The Matrix");
        await vi.waitFor(() => expect(document.body.querySelector(".hoard-collection-button")?.textContent).toBe("Collection · 1 missing"));
        expect(sources.refresh.collection).toHaveBeenCalledWith(expect.objectContaining({ id: "Movie/The Matrix", tmdbId: 603 }));
        click(".hoard-collection-button");
        click(".hoard-collection__part--missing");
        click(".hoard-collection__add");
        await vi.waitFor(() => expect(fake.files.has("Hoard/Movie/The Matrix Reloaded.md")).toBe(true));
        expect(reader.get("Movie/The Matrix Reloaded")).toMatchObject({ status: "Plan to watch", priority: "Medium", tmdbId: 604, runtime: 138 });
        expect(sources.refresh.adopt).toHaveBeenCalledWith("Movie/The Matrix Reloaded", reloaded);
        await vi.waitFor(() => expect(document.body.querySelector(".hoard-collection-button")?.textContent).toBe("Collection"));
    });

    it("opens a part in the library in place of the detail view behind the collection dialog", async () => {
        const files = {
            "Hoard/Movie/The Matrix.md": "---\nName: The Matrix\nTMDB ID: 603\n---\n",
            "Hoard/Movie/The Matrix Reloaded.md": "---\nName: The Matrix Reloaded\nTMDB ID: 604\n---\n",
        };
        const { openers: o, sources } = await openers(files);
        const parts = [
            { tmdbId: 603, title: "The Matrix", releaseDate: "1999-03-31", posterUrl: "" },
            { tmdbId: 604, title: "The Matrix Reloaded", releaseDate: "2003-05-15", posterUrl: "" },
        ];
        sources.gateway.hasKey.mockReturnValue(true);
        sources.refresh.collection.mockResolvedValue(found({ id: 2344, name: "The Matrix Collection", overview: "", posterUrl: "", parts }));
        o.openDetail("Movie/The Matrix");
        await vi.waitFor(() => expect(document.body.querySelector(".hoard-collection-button")).not.toBeNull());
        click(".hoard-collection-button");
        const reloaded = Array.from(document.body.querySelectorAll<HTMLElement>(".hoard-collection__grid > .hoard-card__cell")).find(
            (c) => c.querySelector(".hoard-card__title")?.textContent === "The Matrix Reloaded",
        );
        reloaded?.click();
        expect(document.body.querySelector(".hoard-collection")).toBeNull();
        const details = document.body.querySelectorAll(".hoard-detail");
        expect(details).toHaveLength(1);
        expect(details[0]?.querySelector(".hoard-detail__title")?.textContent).toBe("The Matrix Reloaded");
    });

    it("puts the card of a hand-added entry first in the open tab (watchlist-tab R8)", async () => {
        const { openers: o, plugin, fake, reader, settings } = await openers();
        const ws = { getLeavesOfType: vi.fn(() => []), getLeaf: vi.fn(), revealLeaf: vi.fn() };
        const cards = { queueCover: vi.fn(), refresh: vi.fn() };
        const tab = watchlistViewTab(reader, settings.settings, o, cards, { state: memoryListState(), credits: noCredits, bulk: noBulk, search: createTabSearch() });
        registerHoardView(Object.assign(plugin, { app: { ...fake.app, workspace: ws } }) as never, [tab], memStore("tab"), () => o.openAdd());
        const view = plugin.views.get(HOARD_VIEW_TYPE)?.({}) as HoardView;
        await view.onOpen();
        const titles = (): (string | null)[] => Array.from(view.contentEl.querySelectorAll(".hoard-card__title"), (n) => n.textContent);
        expect(titles()).toEqual(["Heat"]);
        o.openAdd();
        addByHand("Newest Title");
        await vi.waitFor(() => expect(titles()).toEqual(["Newest Title", "Heat"]));
        await view.onClose();
    });
});

describe("listCredits", () => {
    const cached = { director: ["Cached Director"], cast: ["Cached Cast"], studio: ["Cached Studio"] } as unknown as SourceData;

    it("gives the names the detail view shows: override or cache, plus the hand-added ones", () => {
        const cache = { get: vi.fn((_key: string): SourceData | undefined => cached), onChange: vi.fn(() => () => undefined) };
        const credits = listCredits({ cache });
        expect(credits.of(movie({ imdbId: "tt1", director: ["Own"], addedCast: ["Added"] }))).toEqual({
            director: ["Own"],
            cast: ["Cached Cast", "Added"],
            studio: ["Cached Studio"],
        });
        expect(cache.get).toHaveBeenCalledWith("imdb:tt1");
    });

    it("reads no cache for an entry without a source, and passes the cache's changes on", () => {
        const off = vi.fn();
        const cache = { get: vi.fn((_key: string): SourceData | undefined => cached), onChange: vi.fn(() => off) };
        const credits = listCredits({ cache });
        expect(credits.of(movie())).toEqual({ director: [], cast: [], studio: [] });
        expect(cache.get).not.toHaveBeenCalled();
        const cb = vi.fn();
        expect(credits.onChange(cb)).toBe(off);
        expect(cache.onChange).toHaveBeenCalledWith(cb);
    });
});

describe("createTabSearch", () => {
    it("hands a search to the attached tab, drops it without one, and forgets a tab that left", () => {
        const search = createTabSearch();
        const tab = { searchFor: vi.fn() };
        search.searchFor("a");
        const detach = search.attach(tab);
        search.searchFor("b");
        detach();
        search.searchFor("c");
        expect(tab.searchFor.mock.calls).toEqual([["b"]]);
    });

    it("keeps a newer tab when an older one detaches late", () => {
        const search = createTabSearch();
        const old = { searchFor: vi.fn() };
        const fresh = { searchFor: vi.fn() };
        const detachOld = search.attach(old);
        search.attach(fresh);
        detachOld();
        search.searchFor("x");
        expect(fresh.searchFor).toHaveBeenCalledWith("x");
    });
});

describe("watchlistBulkOwner", () => {
    it("lists the gaps of every entry with a source id, classified by the cache's last checks and the TMDB key", () => {
        const entries = [
            series([], { id: "Series/NoSeasons", imdbId: "tt1", cover: "c.jpg" }),
            series([{ episodes: 3, releaseDate: "2020-01-01" }], { id: "Series/Has", imdbId: "tt2", cover: "c.jpg" }),
            series([], { id: "Series/NoId" }),
            series([], { id: "Series/Gone", imdbId: "tt4", tmdbId: 4, cover: "c.jpg" }),
            movie({ id: "Movie/M", imdbId: "tt3" }),
        ];
        const lastResult = (key: string, field: string) => (key === "imdb:tt4" && field === "seasons" ? "nokey" : undefined);
        const hasKey = vi.fn((_source: "tmdb" | "omdb") => false);
        const owner = watchlistBulkOwner({ list: () => entries }, { refreshEntry: vi.fn() }, { prune: vi.fn(), lastResult }, { hasKey });
        expect(owner.gaps().map((g) => [g.id, g.gap, g.category])).toEqual([
            ["Series/NoSeasons", "totals", "fillable"],
            ["Series/Gone", "totals", "elsewhere"],
            ["Movie/M", "cover", "fillable"],
        ]);
    });

    it("asks TMDB's key for a series the sources knew nothing of", () => {
        const entries = [series([], { id: "Series/Gone", imdbId: "tt4", tmdbId: 4, cover: "c.jpg" })];
        const lastResult = () => "notfound" as const;
        const owner = (key: boolean) => watchlistBulkOwner({ list: () => entries }, { refreshEntry: vi.fn() }, { prune: vi.fn(), lastResult }, { hasKey: () => key });
        expect(owner(false).gaps()[0]?.reason).toEqual({ kind: "key", source: "tmdb" });
        expect(owner(true).gaps()[0]?.reason).toEqual({ kind: "manual" });
    });
});
