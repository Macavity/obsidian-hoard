import { afterEach, describe, expect, it, vi } from "vitest";
import { parse, stringify } from "yaml";
import { Plugin } from "../../../test/__mocks__/obsidian";
import { createFakeApp } from "../../../test/helpers/fakeApp";
import { memStore } from "../../../test/helpers/listTabHarness";
import { fakeComic } from "../../modules/comics/domain/entryFakes";
import { COMIC_LIST_STATE } from "../../modules/comics/domain/listConfig";
import { ListStateStore } from "../../shared/listing/ListStateStore";
import { comicsViewTab, wireComics } from "./comics";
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
        const tab = comicsViewTab(wired.fake.app, wired.reader, wired.writer, wired.settings.settings, state, () => true);
        const host = document.body.createDiv();
        return { ...wired, tab, host, view: tab.mount(host) };
    }

    it("is the Comics tab and shows the comics without + or Edit; a card opens the detail view", async () => {
        const { tab, host, view } = await mounted();
        expect([tab.id, tab.label, tab.icon]).toEqual(["comics", "Comics", "book-open"]);
        expect(host.querySelector(".hoard-card__title")?.textContent).toBe("Solo");
        expect(host.querySelector(".hoard-list__add")).toBeNull();
        host.querySelector<HTMLElement>(".hoard-card")?.click();
        expect(document.body.querySelector(".modal .hoard-detail__title")?.textContent).toBe("Solo");
        expect(document.body.querySelector(".modal .hoard-detail__footer .mod-cta")).toBeNull();
        view.destroy();
        expect(host.childElementCount).toBe(0);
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
        host.querySelector<HTMLElement>(".hoard-card-menu__item")?.click();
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
