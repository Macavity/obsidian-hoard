import { afterEach, describe, expect, it, vi } from "vitest";
import { movie, series } from "../domain/entryFakes";
import type { EntryEdit } from "../domain/entryEdit";
import type { WatchEntry } from "../domain/model";
import { mountEditForm } from "./EditForm";
import { formDriver } from "../../../../test/helpers/formDriver";

const hosts: HTMLElement[] = [];
afterEach(() => {
    for (const h of hosts.splice(0)) h.remove();
});

const PLATFORMS = [{ name: "Netflix", color: "#e50914" }];

function mount(entry: WatchEntry, categories: readonly string[] = []) {
    const host = document.body.createDiv();
    hosts.push(host);
    const onSave = vi.fn((_edit: EntryEdit) => Promise.resolve());
    mountEditForm(host, { entry, phone: false, nameTaken: () => false, categories: () => categories, platforms: PLATFORMS, onSave, onCancel: vi.fn() });
    const form = formDriver(host);
    const save = async (): Promise<EntryEdit | undefined> => {
        form.button("Save changes").click();
        await vi.waitFor(() => expect(onSave).toHaveBeenCalled());
        return onSave.mock.calls[0]?.[0];
    };
    return { host, form, save };
}

const key = (input: HTMLInputElement, k: string): void => {
    input.dispatchEvent(new KeyboardEvent("keydown", { key: k }));
};

describe("mountEditForm: platform", () => {
    it("hands a picked platform on, in the settings spelling, and drops one that is not configured", async () => {
        const { form, save } = mount(movie());
        const platform = form.field<HTMLInputElement>("Platform");
        platform.value = "netflix";
        key(platform, "Enter");
        platform.value = "Hulu";
        key(platform, "Enter");
        expect(await save()).toEqual({ platform: ["Netflix"] });
    });
});

describe("mountEditForm: category and trailer", () => {
    it("hands a changed category and trailer link on in the edit", async () => {
        const { form, save } = mount(movie({ category: ["Noir"], trailer: "" }));
        const category = form.field<HTMLInputElement>("Category");
        category.value = "Heist";
        key(category, "Enter");
        form.type("Trailer URL", "  https://www.youtube.com/watch?v=abc  ");
        expect(await save()).toEqual({ category: ["Noir", "Heist"], trailer: "https://www.youtube.com/watch?v=abc" });
    });

    it("leaves both out when unchanged, and clears the trailer override when emptied", async () => {
        const { save } = mount(movie({ category: ["Noir"] }));
        expect(await save()).toEqual({});
        const other = mount(movie({ trailer: "https://example.org/t" }));
        other.form.type("Trailer URL", " ");
        expect(await other.save()).toEqual({ trailer: "" });
    });

    it("offers the categories the watchlist uses", () => {
        const { host, form } = mount(movie(), ["Anime night", "Noir"]);
        form.field<HTMLInputElement>("Category").dispatchEvent(new Event("focus"));
        expect(Array.from(host.querySelectorAll(".hoard-chips__suggestion"), (s) => s.textContent)).toEqual(["Anime night", "Noir"]);
    });

    it("says what the trailer field is for", () => {
        const { host } = mount(movie());
        expect(host.textContent).toContain("Leave blank to use the fetched trailer.");
    });
});

describe("mountEditForm: seasons lock", () => {
    const LABEL = "Keep seasons as they are";
    const dark = (fields: Partial<WatchEntry> = {}) => series([{ episodes: 10 }, { episodes: 8 }], fields);
    const box = (host: HTMLElement) => host.querySelector<HTMLInputElement>(`[aria-label="${LABEL}"]`) as HTMLInputElement;

    it("starts with the entry's value and is hidden for a film", () => {
        expect(box(mount(dark({ seasonsLocked: true })).host).checked).toBe(true);
        expect(box(mount(dark()).host).checked).toBe(false);
        const film = mount(movie());
        expect(box(film.host).closest(".hoard-form__seasons--hidden")).not.toBeNull();
    });

    it("switches on live when the text drops, renames or shortens a season", () => {
        const a = mount(dark());
        a.form.type("Seasons", "Season 1: 10");
        expect(box(a.host).checked).toBe(true);
        const b = mount(dark());
        b.form.type("Seasons", "Season 1: 10\nSeason 2: 7");
        expect(box(b.host).checked).toBe(true);
        const c = mount(dark());
        c.form.type("Seasons", "Season 1: 10\nSeason 2: 9\nSeason 3: 5");
        expect(box(c.host).checked).toBe(false);
    });

    it("does not switch on again after a manual off until the deviation went away", () => {
        const { host, form } = mount(dark());
        form.type("Seasons", "Season 1: 10");
        box(host).checked = false;
        box(host).dispatchEvent(new Event("change"));
        form.type("Seasons", "Season 1: 10\n");
        expect(box(host).checked).toBe(false);
        form.type("Seasons", "Season 1: 10\nSeason 2: 8");
        form.type("Seasons", "Season 1: 10");
        expect(box(host).checked).toBe(true);
    });

    it("hands the state on in the edit only when it changed", async () => {
        const unchanged = mount(dark({ seasonsLocked: true }));
        expect(await unchanged.save()).toEqual({});
        const live = mount(dark());
        live.form.type("Seasons", "Season 1: 10");
        expect(await live.save()).toMatchObject({ seasonsLocked: true });
        const off = mount(dark({ seasonsLocked: true }));
        box(off.host).checked = false;
        box(off.host).dispatchEvent(new Event("change"));
        expect(await off.save()).toEqual({ seasonsLocked: false });
    });
});
