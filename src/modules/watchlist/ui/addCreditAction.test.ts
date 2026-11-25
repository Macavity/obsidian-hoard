import type { App } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import { emptySourceData } from "../domain/sourceData";
import { movie } from "../domain/entryFakes";
import type { WatchEntry } from "../domain/model";
import type { WatchlistRead } from "../services/WatchlistReader";
import type { WatchlistWrite } from "../services/WatchlistWriter";
import { openAddCredit } from "./addCreditAction";

const heat = movie({ id: "Movie/Heat", name: "Heat", director: ["Michael Mann"], cast: ["Al Pacino"], addedCast: ["Old Hand"] });
const other = movie({ id: "Movie/Ronin", name: "Ronin", cast: ["Robert De Niro", "Al Pacino"] });
const bare = movie({ id: "Movie/Bare", name: "Bare" });
const cached = { ...emptySourceData(), cast: ["Cached Star"] };

function setup(entries: WatchEntry[] = [heat, other, bare], ok = true) {
    const store: WatchlistRead = { list: () => entries, get: (id) => entries.find((e) => e.id === id), onChange: () => () => undefined };
    const save = vi.fn((_before: WatchEntry, _after: WatchEntry) => Promise.resolve({ id: heat.id, ok }));
    const writer = { flush: vi.fn(() => Promise.resolve()), save } as unknown as WatchlistWrite;
    const sources = { data: (e: WatchEntry) => (e.id === "Movie/Bare" ? cached : undefined) };
    return { store, writer, sources, save };
}

let dialog: HTMLElement | null = null;
afterEach(() => {
    document.body.innerHTML = "";
    dialog = null;
});

function open(field: "director" | "cast", s = setup()) {
    openAddCredit({} as App, heat.id, field, s.store, s.writer, s.sources, false);
    dialog = document.querySelector<HTMLElement>(".hoard-credit-dialog");
    return { ...s, dialog: dialog! };
}

const type = (el: HTMLElement, text: string): void => {
    const input = el.querySelector("input")!;
    input.value = text;
    input.dispatchEvent(new Event("input"));
};
const names = (el: HTMLElement): string[] => Array.from(el.querySelectorAll(".hoard-credit-dialog__result-name")).map((n) => n.textContent ?? "");

describe("openAddCredit", () => {
    it("starts with the hand-added names", () => {
        const { dialog } = open("cast");
        expect(Array.from(dialog.querySelectorAll(".hoard-credit-dialog__chip-name")).map((n) => n.textContent)).toEqual(["Old Hand"]);
    });

    it("searches every name shown on any entry, cache included, and greys out those on this title", () => {
        const { dialog } = open("cast");
        type(dialog, "star");
        expect(names(dialog)).toEqual(['Add "star"', "Cached Star"]);
        type(dialog, "pacino");
        expect(dialog.querySelector(".is-disabled")?.textContent).toContain("Already on this title");
    });

    it("saves the staged list as the hand-added names without what the title already shows", async () => {
        const { dialog, save } = open("cast");
        type(dialog, "De Niro");
        dialog.querySelectorAll<HTMLElement>(".hoard-credit-dialog__result")[1]!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
        dialog.querySelector<HTMLButtonElement>(".mod-cta")!.click();
        await vi.waitFor(() => expect(save).toHaveBeenCalled());
        const [before, after] = save.mock.calls[0]!;
        expect(before).toBe(heat);
        expect(after).toEqual({ ...heat, addedCast: ["Old Hand", "Robert De Niro"] });
    });

    it("reports a saved list", async () => {
        const onSaved = vi.fn();
        const s = setup();
        openAddCredit({} as App, heat.id, "cast", s.store, s.writer, s.sources, false, onSaved);
        const dlg = document.querySelector<HTMLElement>(".hoard-credit-dialog")!;
        type(dlg, "Al");
        dlg.querySelector<HTMLInputElement>("input")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", cancelable: true }));
        dlg.querySelector<HTMLButtonElement>(".mod-cta")!.click();
        await vi.waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    });

    it("writes the director list for the director field", async () => {
        const { dialog, save } = open("director");
        type(dialog, "Lana");
        dialog.querySelector<HTMLInputElement>("input")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", cancelable: true }));
        dialog.querySelector<HTMLButtonElement>(".mod-cta")!.click();
        await vi.waitFor(() => expect(save).toHaveBeenCalled());
        expect(save.mock.calls[0]![1].addedDirector).toEqual(["Lana"]);
    });

    it("keeps the dialog open when the write fails and does nothing for a missing entry", async () => {
        const failing = setup([heat, other, bare], false);
        const { dialog } = open("cast", failing);
        type(dialog, "x");
        dialog.querySelector<HTMLInputElement>("input")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", cancelable: true }));
        dialog.querySelector<HTMLButtonElement>(".mod-cta")!.click();
        await vi.waitFor(() => expect(failing.save).toHaveBeenCalled());
        await vi.waitFor(() => expect(dialog.querySelector<HTMLButtonElement>(".mod-cta")!.disabled).toBe(false));
        expect(document.querySelector(".hoard-credit-dialog")).not.toBeNull();
        document.body.innerHTML = "";
        openAddCredit({} as App, "nope", "cast", failing.store, failing.writer, failing.sources, false);
        expect(document.querySelector(".hoard-credit-dialog")).toBeNull();
    });
});
