import type { App } from "obsidian";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../../shared/api/apiError";
import type { AddFormContext, AddKind, AddOwner, AddWizardOptions, ShownHit, ShownSearch } from "../domain/provider";
import { AddWizardModal } from "./AddWizardModal";

/** A hit as the dialog shows it; `open` mounts a form whose `destroy` the test can check. */
function shown(kind: AddKind, title: string, over: Partial<ShownHit> = {}) {
    const destroy = vi.fn();
    const open = vi.fn((_host: HTMLElement, _ctx: AddFormContext) => ({ destroy }));
    return { kind, title, meta: "meta", inLibrary: false, ...over, open, destroy };
}
const found = (...hits: ShownHit[]): ShownSearch => ({ hits });

type Search = AddOwner["search"];
type Resolve = NonNullable<AddOwner["resolveUrl"]>;

function fakeOwner(over: { kinds?: readonly AddKind[]; search?: Search; resolveUrl?: Resolve } = {}) {
    const destroy = vi.fn();
    const search = vi.fn<Search>(over.search ?? (() => Promise.resolve(found())));
    const handForm = vi.fn((_host: HTMLElement, _ctx: AddFormContext) => ({ destroy }));
    const owner: AddOwner = { kinds: over.kinds ?? ["anime", "series", "movie"], search, handForm, ...(over.resolveUrl ? { resolveUrl: over.resolveUrl } : {}) };
    return { owner, search, handForm, destroy };
}

/** A search the test settles by hand. */
function deferred() {
    let resolve: (s: ShownSearch) => void = () => undefined;
    let reject: (e: unknown) => void = () => undefined;
    const promise = new Promise<ShownSearch>((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
}

const modals: AddWizardModal[] = [];
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
    for (const m of modals.splice(0)) m.close();
    document.body.empty();
    vi.useRealTimers();
});

function open(owners: AddOwner[], opts: AddWizardOptions = {}, phone = false) {
    const modal = new AddWizardModal({} as App, owners, opts, () => phone);
    modals.push(modal);
    modal.open();
    const el = modal.contentEl;
    const input = el.querySelector<HTMLInputElement>("input");
    if (!input) throw new Error("no search field");
    return {
        modal,
        el,
        input,
        type: (text: string): void => {
            input.value = text;
            input.dispatchEvent(new Event("input"));
        },
        enter: (): void => {
            input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
        },
        status: (): string => el.querySelector(".hoard-add-wizard__status")?.textContent ?? "",
        statusShown: (): boolean => !(el.querySelector(".hoard-add-wizard__status")?.classList.contains("is-hidden") ?? true),
        labels: (): string[] => Array.from(el.querySelectorAll(".hoard-result-sections__label")).map((l) => l.textContent ?? ""),
        section: (kind: AddKind): HTMLElement => {
            const s = el.querySelector<HTMLElement>(`[data-section="${kind}"]`);
            if (!s) throw new Error(`no section ${kind}`);
            return s;
        },
        shown: (kind: AddKind): boolean => {
            const section = el.querySelector(`[data-section="${kind}"]`);
            return section !== null && getComputedStyle(section).display !== "none";
        },
        searchShown: (): boolean => {
            const search = el.querySelector(".hoard-add-wizard__search");
            return search !== null && getComputedStyle(search).display !== "none";
        },
        manual: (): string[] => Array.from(el.querySelectorAll(".hoard-add-wizard__manual button")).map((b) => b.textContent ?? ""),
    };
}

/** Lets pending promise callbacks run. */
const settle = async (): Promise<void> => {
    await vi.advanceTimersByTimeAsync(0);
};

describe("AddWizardModal: searching", () => {
    it("searches 600 ms after the last keystroke, not before", async () => {
        const p = fakeOwner();
        const w = open([p.owner]);
        w.type("hea");
        await vi.advanceTimersByTimeAsync(400);
        w.type("heat");
        await vi.advanceTimersByTimeAsync(599);
        expect(p.search).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(p.search).toHaveBeenCalledTimes(3);
        expect(p.search).toHaveBeenCalledWith("movie", "heat");
    });

    it("searches at once on Enter, and the timer does not search a second time", async () => {
        const p = fakeOwner();
        const w = open([p.owner]);
        w.type("heat");
        w.enter();
        await settle();
        expect(p.search).toHaveBeenCalledTimes(3);
        await vi.advanceTimersByTimeAsync(1000);
        expect(p.search).toHaveBeenCalledTimes(3);
    });

    it("searches the query it was opened with, and shows it in the field", async () => {
        const p = fakeOwner();
        const w = open([p.owner], { query: "heat" });
        await settle();
        expect(w.input.value).toBe("heat");
        expect(p.search).toHaveBeenCalledWith("anime", "heat");
    });

    it("orders the sections Anime, Series, Movies whatever order the providers offer them", () => {
        const a = fakeOwner({ kinds: ["movie"] });
        const b = fakeOwner({ kinds: ["series", "anime"] });
        expect(open([a.owner, b.owner]).labels()).toEqual(["Anime", "Series", "Movies"]);
    });

    it("puts the section named by first on top, before the search runs", () => {
        const a = fakeOwner({ kinds: ["anime", "series", "movie"] });
        const b = fakeOwner({ kinds: ["comic"] });
        const w = open([a.owner, b.owner], { first: "comic" });
        expect(w.labels()).toEqual(["Comics", "Anime", "Series", "Movies"]);
        expect(w.manual()).toEqual(["Add Comic by hand", "Add Anime by hand", "Add Series by hand", "Add Movie by hand"]);
    });

    it("keeps the usual order without first", () => {
        const a = fakeOwner({ kinds: ["anime", "series", "movie"] });
        const b = fakeOwner({ kinds: ["comic"] });
        expect(open([a.owner, b.owner]).labels()).toEqual(["Anime", "Series", "Movies", "Comics"]);
    });

    it("lists the hits of each section as buttons once they come in, in section order", async () => {
        const p = fakeOwner({ search: (kind) => Promise.resolve(found(shown(kind, `Title ${kind}-1`))) });
        const w = open([p.owner]);
        w.type("x");
        w.enter();
        await settle();
        for (const kind of ["anime", "series", "movie"] as const) {
            expect(w.section(kind).querySelectorAll("button.hoard-result-card")).toHaveLength(1);
        }
        expect(w.labels()).toEqual(["Anime", "Series", "Movies"]);
    });

    it("hides a section with no hits and clears everything for an empty query", async () => {
        const p = fakeOwner({ search: (kind) => Promise.resolve(kind === "movie" ? found(shown("movie", "Title m")) : found()) });
        const w = open([p.owner]);
        w.type("x");
        w.enter();
        await settle();
        expect([w.shown("anime"), w.shown("series"), w.shown("movie")]).toEqual([false, false, true]);
        w.type("   ");
        w.enter();
        await settle();
        expect(w.shown("movie")).toBe(false);
        expect(w.statusShown()).toBe(false);
    });

    it("lets one section fail while the others show their hits", async () => {
        const p = fakeOwner({
            search: (kind) => (kind === "series" ? Promise.reject(new ApiError("tmdb", "no-key", "no key")) : Promise.resolve(found(shown(kind, `Title ${kind}`)))),
        });
        const w = open([p.owner]);
        w.type("x");
        w.enter();
        await settle();
        expect(w.section("series").textContent).toContain("TMDB");
        expect(w.section("anime").querySelectorAll("button")).toHaveLength(1);
        expect(w.section("movie").querySelectorAll("button")).toHaveLength(1);
        expect(w.statusShown()).toBe(false);
    });

    it("turns a search that throws at once into that section's error", async () => {
        const p = fakeOwner({
            search: (kind) => {
                if (kind === "anime") throw new Error("boom");
                return Promise.resolve(found());
            },
        });
        const w = open([p.owner]);
        w.type("x");
        w.enter();
        await settle();
        expect(w.shown("anime")).toBe(true);
        expect(w.section("anime").querySelector(".hoard-result-sections__message--error")).not.toBeNull();
    });

    it("says No matches when every section is empty, and nothing failed", async () => {
        const p = fakeOwner();
        const w = open([p.owner]);
        w.type("zzz");
        w.enter();
        await settle();
        expect(w.status()).toBe("No matches.");
        expect(w.statusShown()).toBe(true);
    });

    it("does not say No matches while a section is still searching", async () => {
        const slow = deferred();
        const p = fakeOwner({ search: (kind) => (kind === "movie" ? slow.promise : Promise.resolve(found())) });
        const w = open([p.owner]);
        w.type("x");
        w.enter();
        await settle();
        expect(w.statusShown()).toBe(false);
        slow.resolve(found());
        await settle();
        expect(w.status()).toBe("No matches.");
    });

    it("shows the note of a search under the results", async () => {
        const p = fakeOwner({
            search: (kind) => Promise.resolve(kind === "movie" ? { hits: [shown("movie", "Title m")], note: "TMDB did not answer; results from Cinemeta" } : found()),
        });
        const w = open([p.owner]);
        w.type("x");
        w.enter();
        await settle();
        expect(w.status()).toBe("TMDB did not answer; results from Cinemeta");
        expect(w.statusShown()).toBe(true);
    });

    it("shows a note once, next to No matches when nothing was found", async () => {
        const p = fakeOwner({ search: () => Promise.resolve({ hits: [], note: "OMDb skipped" }) });
        const w = open([p.owner]);
        w.type("x");
        w.enter();
        await settle();
        expect(w.status()).toBe("No matches. OMDb skipped");
    });

    it("drops the answers of an older query", async () => {
        const old = deferred();
        const p = fakeOwner({ kinds: ["movie"] });
        p.search.mockReturnValueOnce(old.promise);
        p.search.mockResolvedValueOnce(found(shown("movie", "Title new")));
        const w = open([p.owner]);
        w.type("old");
        w.enter();
        w.type("new");
        w.enter();
        await settle();
        old.resolve({ hits: [shown("movie", "Title old")], note: "old note" });
        await settle();
        expect(w.section("movie").textContent).toContain("Title new");
        expect(w.section("movie").textContent).not.toContain("Title old");
        expect(w.status()).toBe("");
    });

    it("drops the answers that come after the dialog closed", async () => {
        const slow = deferred();
        const p = fakeOwner({ kinds: ["movie"], search: () => slow.promise });
        const w = open([p.owner]);
        w.type("x");
        w.enter();
        w.modal.close();
        slow.resolve(found(shown("movie", "Title m")));
        await expect(settle()).resolves.toBeUndefined();
    });

    it("gives a kind to the first provider that offers it", async () => {
        const first = fakeOwner({ kinds: ["movie"] });
        const second = fakeOwner({ kinds: ["movie", "anime"] });
        const w = open([first.owner, second.owner]);
        w.type("x");
        w.enter();
        await settle();
        expect(first.search).toHaveBeenCalledWith("movie", "x");
        expect(second.search).not.toHaveBeenCalledWith("movie", "x");
        expect(second.search).toHaveBeenCalledWith("anime", "x");
    });
});

describe("AddWizardModal: links", () => {
    const LINK = "https://www.imdb.com/title/tt0133093/";

    it("opens the form straight away for a link and never searches its text", async () => {
        const linked = shown("movie", "Title tt0133093");
        const p = fakeOwner({ resolveUrl: () => Promise.resolve(linked) });
        const w = open([p.owner]);
        w.type(LINK);
        w.enter();
        await settle();
        expect(p.search).not.toHaveBeenCalled();
        expect(linked.open).toHaveBeenCalledTimes(1);
        expect(linked.open.mock.calls[0]?.[1]).toMatchObject({ kind: "movie" });
    });

    it("shows the message of a link it cannot resolve, and does not search", async () => {
        const p = fakeOwner({ resolveUrl: () => Promise.resolve({ message: "Nothing found for this link." }) });
        const w = open([p.owner]);
        w.type(LINK);
        w.enter();
        await settle();
        expect(w.status()).toBe("Nothing found for this link.");
        expect(p.search).not.toHaveBeenCalled();
        expect(p.handForm).not.toHaveBeenCalled();
        expect(w.shown("movie")).toBe(false);
    });

    it("says why when the lookup fails", async () => {
        const p = fakeOwner({ resolveUrl: () => Promise.reject(new ApiError("omdb", "network", "offline")) });
        const w = open([p.owner]);
        w.type(LINK);
        w.enter();
        await settle();
        expect(w.status()).toContain("OMDb");
        expect(p.search).not.toHaveBeenCalled();
    });

    it("searches the text when no provider owns it as a link", async () => {
        const p = fakeOwner({ resolveUrl: () => Promise.resolve(null) });
        const w = open([p.owner]);
        w.type("heat");
        w.enter();
        await settle();
        expect(p.search).toHaveBeenCalledTimes(3);
    });

    it("shows searching in every section while a link is looked up", async () => {
        const slow = deferred();
        const p = fakeOwner({ resolveUrl: () => slow.promise.then(() => null) });
        const w = open([p.owner]);
        w.type(LINK);
        w.enter();
        await settle();
        expect(w.section("anime").textContent).toContain("Searching");
        expect(p.search).not.toHaveBeenCalled();
    });

    it("ignores a link that comes back after a newer query", async () => {
        const slow = deferred();
        const late = shown("movie", "Title late");
        const p = fakeOwner({ resolveUrl: (text) => (text === LINK ? slow.promise.then(() => late) : Promise.resolve(null)) });
        const w = open([p.owner]);
        w.type(LINK);
        w.enter();
        w.type("heat");
        w.enter();
        await settle();
        slow.resolve(found());
        await settle();
        expect(late.open).not.toHaveBeenCalled();
    });

    it("leaves a form the user opened by hand while the link was looked up", async () => {
        const slow = deferred();
        const late = shown("movie", "Title late");
        const p = fakeOwner({ resolveUrl: () => slow.promise.then(() => late) });
        const w = open([p.owner]);
        w.type(LINK);
        w.enter();
        await settle();
        w.el.querySelectorAll<HTMLButtonElement>(".hoard-add-wizard__manual button")[0]?.click();
        slow.resolve(found());
        await settle();
        expect(p.handForm).toHaveBeenCalledTimes(1);
        expect(late.open).not.toHaveBeenCalled();
    });
});

describe("AddWizardModal: the form step", () => {
    it("offers an entry by hand for each kind, in section order", () => {
        const p = fakeOwner();
        expect(open([p.owner]).manual()).toEqual(["Add Anime by hand", "Add Series by hand", "Add Movie by hand"]);
    });

    it("opens the form of a picked hit, hiding the search, and Back returns to it", async () => {
        const series = shown("series", "Title series-1");
        const p = fakeOwner({ search: (kind) => Promise.resolve(found(kind === "series" ? series : shown(kind, `Title ${kind}-1`))) });
        const w = open([p.owner]);
        w.type("heat");
        w.enter();
        await settle();
        w.section("series").querySelector<HTMLButtonElement>("button.hoard-result-card")?.click();
        const [host, ctx] = series.open.mock.calls[0] ?? [];
        expect(ctx).toMatchObject({ kind: "series", query: "heat" });
        expect(host?.classList.contains("hoard-add-wizard__form")).toBe(true);
        expect(w.searchShown()).toBe(false);
        w.el.querySelector<HTMLButtonElement>(".hoard-add-wizard__back")?.click();
        expect(series.destroy).toHaveBeenCalledTimes(1);
        expect(w.searchShown()).toBe(true);
        expect(w.el.querySelector(".hoard-add-wizard__step")).toBeNull();
    });

    it("opens a form by hand with no hit", () => {
        const p = fakeOwner();
        const w = open([p.owner]);
        w.el.querySelectorAll<HTMLButtonElement>(".hoard-add-wizard__manual button")[2]?.click();
        expect(p.handForm).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ kind: "movie" }));
    });

    it("opens one form at a time", () => {
        const p = fakeOwner();
        const w = open([p.owner]);
        const buttons = w.el.querySelectorAll<HTMLButtonElement>(".hoard-add-wizard__manual button");
        buttons[0]?.click();
        buttons[1]?.click();
        expect(p.handForm).toHaveBeenCalledTimes(1);
    });

    it("closes and reports the entry when the form is done", () => {
        const onAdded = vi.fn();
        const p = fakeOwner();
        const w = open([p.owner], { onAdded });
        w.el.querySelectorAll<HTMLButtonElement>(".hoard-add-wizard__manual button")[0]?.click();
        const ctx = p.handForm.mock.calls[0]?.[1];
        ctx?.done({ kind: "anime", id: "Anime/Frieren" });
        expect(onAdded).toHaveBeenCalledWith({ kind: "anime", id: "Anime/Frieren" });
        expect(document.body.contains(w.modal.containerEl)).toBe(false);
    });

    it("lets the form go back", () => {
        const p = fakeOwner();
        const w = open([p.owner]);
        w.el.querySelectorAll<HTMLButtonElement>(".hoard-add-wizard__manual button")[0]?.click();
        p.handForm.mock.calls[0]?.[1].back();
        expect(p.destroy).toHaveBeenCalledTimes(1);
        expect(w.el.querySelector(".hoard-add-wizard__step")).toBeNull();
    });

    it("destroys an open form when the dialog closes", () => {
        const p = fakeOwner();
        const w = open([p.owner]);
        w.el.querySelectorAll<HTMLButtonElement>(".hoard-add-wizard__manual button")[0]?.click();
        w.modal.close();
        expect(p.destroy).toHaveBeenCalledTimes(1);
    });

    it("drops a link lookup that is still running when a form is opened by hand", async () => {
        const slow = deferred();
        const p = fakeOwner({ resolveUrl: () => slow.promise.then(() => null) });
        const w = open([p.owner]);
        w.type("https://www.imdb.com/title/tt1/");
        w.enter();
        await settle();
        w.el.querySelectorAll<HTMLButtonElement>(".hoard-add-wizard__manual button")[0]?.click();
        slow.resolve(found());
        await settle();
        expect(p.search).not.toHaveBeenCalled();
    });
});

describe("AddWizardModal: owners", () => {
    it("opens a picked hit through the hit itself, with a context that names no hit", async () => {
        const card = shown("comic", "Tower");
        const { owner } = fakeOwner({ kinds: ["comic"], search: () => Promise.resolve(found(card)) });
        const ui = open([owner]);
        ui.type("tower");
        ui.enter();
        await vi.runAllTimersAsync();
        ui.el.querySelector<HTMLElement>(".hoard-result-card")?.click();
        expect(card.open).toHaveBeenCalledWith(expect.any(HTMLElement), expect.objectContaining({ kind: "comic", query: "tower" }));
        expect(card.open.mock.calls[0]?.[1]).not.toHaveProperty("hit");
    });

    it("opens an entry by hand through the owner of the kind", () => {
        const { owner, handForm } = fakeOwner({ kinds: ["book"] });
        const ui = open([owner]);
        ui.el.querySelector<HTMLElement>(".hoard-add-wizard__manual button")?.click();
        expect(handForm).toHaveBeenCalledWith(expect.any(HTMLElement), expect.objectContaining({ kind: "book" }));
    });
});

describe("AddWizardModal: layout", () => {
    it("lays the hits out as a list on the phone, as a grid otherwise", () => {
        const p = fakeOwner();
        expect(open([p.owner], {}, true).el.querySelector(".hoard-result-sections--list")).not.toBeNull();
        expect(open([p.owner], {}, false).el.querySelector(".hoard-result-sections--list")).toBeNull();
    });

    it("marks a hit the library holds", async () => {
        const p = fakeOwner({ kinds: ["movie"], search: () => Promise.resolve(found(shown("movie", "Title m", { inLibrary: true }))) });
        const w = open([p.owner]);
        w.type("x");
        w.enter();
        await settle();
        expect(w.section("movie").querySelector(".hoard-result-card__badge")?.textContent).toBe("In library");
    });
});
