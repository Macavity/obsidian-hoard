import { afterEach, describe, expect, it, vi } from "vitest";
import { movie } from "../domain/entryFakes";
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
