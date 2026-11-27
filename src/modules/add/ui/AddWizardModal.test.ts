import type { App } from "obsidian";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../../shared/api/apiError";
import type { AddFormContext, AddHit, AddKind, AddProvider, AddSearch, AddWizardOptions } from "../domain/provider";
import { AddWizardModal } from "./AddWizardModal";

const hit = (kind: AddKind, id: string, over: Partial<AddHit> = {}): AddHit => ({ kind, id, title: `Title ${id}`, meta: "meta", inLibrary: false, ...over });
const found = (...hits: AddHit[]): AddSearch => ({ hits });

type Search = AddProvider["search"];
type Resolve = NonNullable<AddProvider["resolveUrl"]>;

function fakeProvider(over: { kinds?: readonly AddKind[]; search?: Search; resolveUrl?: Resolve } = {}) {
    const destroy = vi.fn();
    const search = vi.fn<Search>(over.search ?? (() => Promise.resolve(found())));
    const renderForm = vi.fn((_host: HTMLElement, _ctx: AddFormContext) => ({ destroy }));
    const provider: AddProvider = { kinds: over.kinds ?? ["anime", "series", "movie"], search, renderForm, resolveUrl: over.resolveUrl };
    return { provider, search, renderForm, destroy };
}

/** A search the test settles by hand. */
function deferred() {
    let resolve: (s: AddSearch) => void = () => undefined;
    let reject: (e: unknown) => void = () => undefined;
    const promise = new Promise<AddSearch>((res, rej) => {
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

function open(providers: AddProvider[], opts: AddWizardOptions = {}, phone = false) {
    const modal = new AddWizardModal({} as App, providers, opts, () => phone);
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
        const p = fakeProvider();
        const w = open([p.provider]);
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
        const p = fakeProvider();
        const w = open([p.provider]);
        w.type("heat");
        w.enter();
        await settle();
        expect(p.search).toHaveBeenCalledTimes(3);
        await vi.advanceTimersByTimeAsync(1000);
        expect(p.search).toHaveBeenCalledTimes(3);
    });

    it("searches the query it was opened with, and shows it in the field", async () => {
        const p = fakeProvider();
        const w = open([p.provider], { query: "heat" });
        await settle();
        expect(w.input.value).toBe("heat");
        expect(p.search).toHaveBeenCalledWith("anime", "heat");
    });

    it("orders the sections Anime, Series, Movies whatever order the providers offer them", () => {
        const a = fakeProvider({ kinds: ["movie"] });
        const b = fakeProvider({ kinds: ["series", "anime"] });
        expect(open([a.provider, b.provider]).labels()).toEqual(["Anime", "Series", "Movies"]);
    });

    it("puts the section named by first on top, before the search runs", () => {
        const a = fakeProvider({ kinds: ["anime", "series", "movie"] });
        const b = fakeProvider({ kinds: ["comic"] });
        const w = open([a.provider, b.provider], { first: "comic" });
        expect(w.labels()).toEqual(["Comics", "Anime", "Series", "Movies"]);
        expect(w.manual()).toEqual(["Add Comic by hand", "Add Anime by hand", "Add Series by hand", "Add Movie by hand"]);
    });

    it("keeps the usual order without first", () => {
        const a = fakeProvider({ kinds: ["anime", "series", "movie"] });
        const b = fakeProvider({ kinds: ["comic"] });
        expect(open([a.provider, b.provider]).labels()).toEqual(["Anime", "Series", "Movies", "Comics"]);
    });

    it("lists the hits of each section as buttons once they come in, in section order", async () => {
        const p = fakeProvider({ search: (kind) => Promise.resolve(found(hit(kind, `${kind}-1`))) });
        const w = open([p.provider]);
        w.type("x");
        w.enter();
        await settle();
        for (const kind of ["anime", "series", "movie"] as const) {
            expect(w.section(kind).querySelectorAll("button.hoard-result-card")).toHaveLength(1);
        }
        expect(w.labels()).toEqual(["Anime", "Series", "Movies"]);
    });

    it("hides a section with no hits and clears everything for an empty query", async () => {
        const p = fakeProvider({ search: (kind) => Promise.resolve(kind === "movie" ? found(hit("movie", "m")) : found()) });
        const w = open([p.provider]);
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
        const p = fakeProvider({
            search: (kind) => (kind === "series" ? Promise.reject(new ApiError("tmdb", "no-key", "no key")) : Promise.resolve(found(hit(kind, kind)))),
        });
        const w = open([p.provider]);
        w.type("x");
        w.enter();
        await settle();
        expect(w.section("series").textContent).toContain("TMDB");
        expect(w.section("anime").querySelectorAll("button")).toHaveLength(1);
        expect(w.section("movie").querySelectorAll("button")).toHaveLength(1);
        expect(w.statusShown()).toBe(false);
    });

    it("turns a search that throws at once into that section's error", async () => {
        const p = fakeProvider({
            search: (kind) => {
                if (kind === "anime") throw new Error("boom");
                return Promise.resolve(found());
            },
        });
        const w = open([p.provider]);
        w.type("x");
        w.enter();
        await settle();
        expect(w.shown("anime")).toBe(true);
        expect(w.section("anime").querySelector(".hoard-result-sections__message--error")).not.toBeNull();
    });

    it("says No matches when every section is empty, and nothing failed", async () => {
        const p = fakeProvider();
        const w = open([p.provider]);
        w.type("zzz");
        w.enter();
        await settle();
        expect(w.status()).toBe("No matches.");
        expect(w.statusShown()).toBe(true);
    });

    it("does not say No matches while a section is still searching", async () => {
        const slow = deferred();
        const p = fakeProvider({ search: (kind) => (kind === "movie" ? slow.promise : Promise.resolve(found())) });
        const w = open([p.provider]);
        w.type("x");
        w.enter();
        await settle();
        expect(w.statusShown()).toBe(false);
        slow.resolve(found());
        await settle();
        expect(w.status()).toBe("No matches.");
    });

    it("shows the note of a search under the results", async () => {
        const p = fakeProvider({
            search: (kind) => Promise.resolve(kind === "movie" ? { hits: [hit("movie", "m")], note: "TMDB did not answer; results from Cinemeta" } : found()),
        });
        const w = open([p.provider]);
        w.type("x");
        w.enter();
        await settle();
        expect(w.status()).toBe("TMDB did not answer; results from Cinemeta");
        expect(w.statusShown()).toBe(true);
    });

    it("shows a note once, next to No matches when nothing was found", async () => {
        const p = fakeProvider({ search: () => Promise.resolve({ hits: [], note: "OMDb skipped" }) });
        const w = open([p.provider]);
        w.type("x");
        w.enter();
        await settle();
        expect(w.status()).toBe("No matches. OMDb skipped");
    });

    it("drops the answers of an older query", async () => {
        const old = deferred();
        const p = fakeProvider({ kinds: ["movie"] });
        p.search.mockReturnValueOnce(old.promise);
        p.search.mockResolvedValueOnce(found(hit("movie", "new")));
        const w = open([p.provider]);
        w.type("old");
        w.enter();
        w.type("new");
        w.enter();
        await settle();
        old.resolve({ hits: [hit("movie", "old")], note: "old note" });
        await settle();
        expect(w.section("movie").textContent).toContain("Title new");
        expect(w.section("movie").textContent).not.toContain("Title old");
        expect(w.status()).toBe("");
    });

    it("drops the answers that come after the dialog closed", async () => {
        const slow = deferred();
        const p = fakeProvider({ kinds: ["movie"], search: () => slow.promise });
        const w = open([p.provider]);
        w.type("x");
        w.enter();
        w.modal.close();
        slow.resolve(found(hit("movie", "m")));
        await expect(settle()).resolves.toBeUndefined();
    });

    it("gives a kind to the first provider that offers it", async () => {
        const first = fakeProvider({ kinds: ["movie"] });
        const second = fakeProvider({ kinds: ["movie", "anime"] });
        const w = open([first.provider, second.provider]);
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
        const p = fakeProvider({ resolveUrl: () => Promise.resolve(hit("movie", "tt0133093")) });
        const w = open([p.provider]);
        w.type(LINK);
        w.enter();
        await settle();
        expect(p.search).not.toHaveBeenCalled();
        expect(p.renderForm).toHaveBeenCalledTimes(1);
        expect(p.renderForm.mock.calls[0]?.[1]).toMatchObject({ kind: "movie", hit: { id: "tt0133093" } });
    });

    it("shows the message of a link it cannot resolve, and does not search", async () => {
        const p = fakeProvider({ resolveUrl: () => Promise.resolve({ message: "Nothing found for this link." }) });
        const w = open([p.provider]);
        w.type(LINK);
        w.enter();
        await settle();
        expect(w.status()).toBe("Nothing found for this link.");
        expect(p.search).not.toHaveBeenCalled();
        expect(p.renderForm).not.toHaveBeenCalled();
        expect(w.shown("movie")).toBe(false);
    });

    it("says why when the lookup fails", async () => {
        const p = fakeProvider({ resolveUrl: () => Promise.reject(new ApiError("omdb", "network", "offline")) });
        const w = open([p.provider]);
        w.type(LINK);
        w.enter();
        await settle();
        expect(w.status()).toContain("OMDb");
        expect(p.search).not.toHaveBeenCalled();
    });

    it("searches the text when no provider owns it as a link", async () => {
        const p = fakeProvider({ resolveUrl: () => Promise.resolve(null) });
        const w = open([p.provider]);
        w.type("heat");
        w.enter();
        await settle();
        expect(p.search).toHaveBeenCalledTimes(3);
    });

    it("shows searching in every section while a link is looked up", async () => {
        const slow = deferred();
        const p = fakeProvider({ resolveUrl: () => slow.promise.then(() => null) });
        const w = open([p.provider]);
        w.type(LINK);
        w.enter();
        await settle();
        expect(w.section("anime").textContent).toContain("Searching");
        expect(p.search).not.toHaveBeenCalled();
    });

    it("ignores a link that comes back after a newer query", async () => {
        const slow = deferred();
        const p = fakeProvider({ resolveUrl: (text) => (text === LINK ? slow.promise.then(() => hit("movie", "late")) : Promise.resolve(null)) });
        const w = open([p.provider]);
        w.type(LINK);
        w.enter();
        w.type("heat");
        w.enter();
        await settle();
        slow.resolve(found());
        await settle();
        expect(p.renderForm).not.toHaveBeenCalled();
    });

    it("leaves a form the user opened by hand while the link was looked up", async () => {
        const slow = deferred();
        const p = fakeProvider({ resolveUrl: () => slow.promise.then(() => hit("movie", "late")) });
        const w = open([p.provider]);
        w.type(LINK);
        w.enter();
        await settle();
        w.el.querySelectorAll<HTMLButtonElement>(".hoard-add-wizard__manual button")[0]?.click();
        slow.resolve(found());
        await settle();
        expect(p.renderForm).toHaveBeenCalledTimes(1);
        expect(p.renderForm).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ hit: null }));
    });
});

describe("AddWizardModal: the form step", () => {
    it("offers an entry by hand for each kind, in section order", () => {
        const p = fakeProvider();
        expect(open([p.provider]).manual()).toEqual(["Add Anime by hand", "Add Series by hand", "Add Movie by hand"]);
    });

    it("opens the form of a picked hit, hiding the search, and Back returns to it", async () => {
        const p = fakeProvider({ search: (kind) => Promise.resolve(found(hit(kind, `${kind}-1`))) });
        const w = open([p.provider]);
        w.type("heat");
        w.enter();
        await settle();
        w.section("series").querySelector<HTMLButtonElement>("button.hoard-result-card")?.click();
        const [host, ctx] = p.renderForm.mock.calls[0] ?? [];
        expect(ctx).toMatchObject({ kind: "series", query: "heat", hit: { id: "series-1" } });
        expect(host?.classList.contains("hoard-add-wizard__form")).toBe(true);
        expect(w.searchShown()).toBe(false);
        w.el.querySelector<HTMLButtonElement>(".hoard-add-wizard__back")?.click();
        expect(p.destroy).toHaveBeenCalledTimes(1);
        expect(w.searchShown()).toBe(true);
        expect(w.el.querySelector(".hoard-add-wizard__step")).toBeNull();
    });

    it("opens a form by hand with no hit", () => {
        const p = fakeProvider();
        const w = open([p.provider]);
        w.el.querySelectorAll<HTMLButtonElement>(".hoard-add-wizard__manual button")[2]?.click();
        expect(p.renderForm).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ kind: "movie", hit: null }));
    });

    it("opens one form at a time", () => {
        const p = fakeProvider();
        const w = open([p.provider]);
        const buttons = w.el.querySelectorAll<HTMLButtonElement>(".hoard-add-wizard__manual button");
        buttons[0]?.click();
        buttons[1]?.click();
        expect(p.renderForm).toHaveBeenCalledTimes(1);
    });

    it("closes and reports the entry when the form is done", () => {
        const onAdded = vi.fn();
        const p = fakeProvider();
        const w = open([p.provider], { onAdded });
        w.el.querySelectorAll<HTMLButtonElement>(".hoard-add-wizard__manual button")[0]?.click();
        const ctx = p.renderForm.mock.calls[0]?.[1];
        ctx?.done({ kind: "anime", id: "Anime/Frieren" });
        expect(onAdded).toHaveBeenCalledWith({ kind: "anime", id: "Anime/Frieren" });
        expect(document.body.contains(w.modal.containerEl)).toBe(false);
    });

    it("lets the form go back", () => {
        const p = fakeProvider();
        const w = open([p.provider]);
        w.el.querySelectorAll<HTMLButtonElement>(".hoard-add-wizard__manual button")[0]?.click();
        p.renderForm.mock.calls[0]?.[1].back();
        expect(p.destroy).toHaveBeenCalledTimes(1);
        expect(w.el.querySelector(".hoard-add-wizard__step")).toBeNull();
    });

    it("destroys an open form when the dialog closes", () => {
        const p = fakeProvider();
        const w = open([p.provider]);
        w.el.querySelectorAll<HTMLButtonElement>(".hoard-add-wizard__manual button")[0]?.click();
        w.modal.close();
        expect(p.destroy).toHaveBeenCalledTimes(1);
    });

    it("drops a link lookup that is still running when a form is opened by hand", async () => {
        const slow = deferred();
        const p = fakeProvider({ resolveUrl: () => slow.promise.then(() => null) });
        const w = open([p.provider]);
        w.type("https://www.imdb.com/title/tt1/");
        w.enter();
        await settle();
        w.el.querySelectorAll<HTMLButtonElement>(".hoard-add-wizard__manual button")[0]?.click();
        slow.resolve(found());
        await settle();
        expect(p.search).not.toHaveBeenCalled();
    });
});

describe("AddWizardModal: layout", () => {
    it("lays the hits out as a list on the phone, as a grid otherwise", () => {
        const p = fakeProvider();
        expect(open([p.provider], {}, true).el.querySelector(".hoard-result-sections--list")).not.toBeNull();
        expect(open([p.provider], {}, false).el.querySelector(".hoard-result-sections--list")).toBeNull();
    });

    it("marks a hit the library holds", async () => {
        const p = fakeProvider({ kinds: ["movie"], search: () => Promise.resolve(found(hit("movie", "m", { inLibrary: true }))) });
        const w = open([p.provider]);
        w.type("x");
        w.enter();
        await settle();
        expect(w.section("movie").querySelector(".hoard-result-card__badge")?.textContent).toBe("In library");
    });
});
