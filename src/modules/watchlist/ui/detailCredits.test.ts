import { afterEach, describe, expect, it, vi } from "vitest";
import { Notice } from "../../../../test/__mocks__/obsidian";
import { movie } from "../domain/entryFakes";
import type { WatchEntry } from "../domain/model";
import { type SourceData, emptySourceData } from "../domain/sourceData";
import type { RefreshOutcome } from "../services/SourceRefreshService";
import type { DetailEditor, DetailSettings, DetailSources } from "./detailContext";
import { paintCredits, paintStudio } from "./detailCredits";

const hosts: HTMLElement[] = [];

/** An editor whose saves apply at once, like the detail view's. */
function setup(start: WatchEntry, data?: SourceData, outcome: RefreshOutcome = "found") {
    let entry = start;
    const edit = vi.fn((change: (e: WatchEntry) => WatchEntry) => {
        entry = change(entry);
        return Promise.resolve();
    });
    const editor: DetailEditor = { current: () => entry, settings: () => ({}) as DetailSettings, edit };
    const sources = { data: () => data, onChange: () => () => undefined, refreshDue: vi.fn(), refresh: vi.fn(() => Promise.resolve(outcome)) } satisfies DetailSources;
    const host = document.body.createDiv();
    hosts.push(host);
    return { host, editor, edit, sources, entry: () => entry };
}

function credits(start: WatchEntry, data?: SourceData, opts: { phone?: boolean; outcome?: RefreshOutcome } = {}) {
    const s = setup(start, data, opts.outcome);
    const onAdd = vi.fn();
    const onCredit = vi.fn();
    paintCredits(s.host, s.editor, s.sources, onAdd, onCredit, opts.phone ?? false);
    return { ...s, onAdd, onCredit };
}

const rows = (host: HTMLElement): HTMLElement[] => Array.from(host.querySelectorAll<HTMLElement>(".hoard-credits__row"));
const names = (el: Element | undefined): string[] => Array.from(el?.querySelectorAll(".hoard-credits__name-text") ?? [], (n) => n.textContent ?? "");
const labels = (host: HTMLElement): string[] => rows(host).map((r) => r.querySelector(".hoard-credits__label-text")?.textContent ?? "");
const more = (el: Element | undefined): HTMLButtonElement | null => el?.querySelector<HTMLButtonElement>(".hoard-credits__more") ?? null;

const CAST = ["A One", "B Two", "C Three", "D Four", "E Five", "F Six"];

afterEach(() => {
    for (const h of hosts.splice(0)) h.remove();
    Notice.shown.length = 0;
});

describe("paintCredits", () => {
    it("shows four names and \"+N more\" from the fifth; it opens and closes again", () => {
        const { host } = credits(movie(), { ...emptySourceData(), cast: CAST });
        const cast = (): HTMLElement | undefined => rows(host)[1];
        expect(names(cast())).toEqual(CAST.slice(0, 4));
        expect(more(cast())?.textContent).toBe("+2 more");
        more(cast())?.click();
        expect(names(cast())).toEqual(CAST);
        expect(more(cast())?.textContent).toBe("Show less");
        more(cast())?.click();
        expect(names(cast())).toEqual(CAST.slice(0, 4));
    });

    it("has no toggle for four names, and a dash for none", () => {
        const { host } = credits(movie({ cast: CAST.slice(0, 4) }));
        expect(more(rows(host)[1])).toBeNull();
        expect(rows(host)[0]?.querySelector(".hoard-credits__none")?.textContent).toBe("—");
    });

    it("puts an \"x\" on hand-added names only; it removes the name from Added Cast at once", () => {
        const { host, edit, entry } = credits(movie({ addedCast: ["Carrie-Anne Moss"] }), { ...emptySourceData(), cast: ["Keanu Reeves"] });
        const cast = rows(host)[1];
        expect(cast?.querySelectorAll(".hoard-credits__remove")).toHaveLength(1);
        expect(cast?.querySelector(".hoard-credits__name--manual")?.textContent).toBe("Carrie-Anne Moss");
        cast?.querySelector<HTMLButtonElement>(".hoard-credits__remove")?.click();
        expect(edit).toHaveBeenCalledTimes(1);
        expect(entry().addedCast).toEqual([]);
        expect(entry().cast).toEqual([]);
    });

    it("removes a hand-added director from Added Director", () => {
        const { host, entry } = credits(movie({ addedDirector: ["Lilly Wachowski", "Lana Wachowski"] }));
        rows(host)[0]?.querySelector<HTMLButtonElement>(".hoard-credits__remove")?.click();
        expect(entry().addedDirector).toEqual(["Lana Wachowski"]);
    });

    it("asks to add a name with \"+\" before director and cast", () => {
        const { host, onAdd } = credits(movie());
        const adds = host.querySelectorAll<HTMLButtonElement>(".hoard-credits__add");
        expect(Array.from(adds, (b) => b.getAttribute("aria-label"))).toEqual(["Add director", "Add cast member"]);
        adds[1]?.click();
        expect(onAdd).toHaveBeenCalledWith("cast", expect.any(Function));
    });

    it("shows the row open once the add action reports the name saved", () => {
        const { host, onAdd } = credits(movie({ cast: CAST.slice(0, 4), addedCast: ["Hand Added"] }));
        const cast = (): HTMLElement | undefined => rows(host)[1];
        expect(names(cast())).toEqual(CAST.slice(0, 4));
        host.querySelectorAll<HTMLButtonElement>(".hoard-credits__add")[1]?.click();
        const saved = onAdd.mock.calls[0]![1] as () => void;
        saved();
        expect(names(cast())).toContain("Hand Added");
    });

    it("desktop: refresh button first, then director and cast", async () => {
        const { host, sources } = credits(movie({ id: "Movie/Heat" }), undefined, { outcome: "notfound" });
        expect(labels(host)).toEqual(["Director", "Cast"]);
        expect(host.firstElementChild?.classList.contains("hoard-credits__refresh")).toBe(true);
        host.querySelector<HTMLButtonElement>(".hoard-credits__refresh")?.click();
        expect(sources.refresh).toHaveBeenCalledWith("Movie/Heat", "credits");
        await new Promise((r) => setTimeout(r, 0));
        expect(Notice.shown).toEqual(["No director or cast found for this title."]);
    });

    it("phone: no studio row without a studio", () => {
        const { host } = credits(movie(), undefined, { phone: true });
        expect(labels(host)).toEqual(["Director", "Cast"]);
    });

    it("phone: the studio is the first row, no refresh button here", () => {
        const { host } = credits(movie(), { ...emptySourceData(), studio: ["Warner Bros.", "Village Roadshow"] }, { phone: true });
        expect(labels(host)).toEqual(["Studios", "Director", "Cast"]);
        expect(names(rows(host)[0])).toEqual(["Warner Bros.", "Village Roadshow"]);
        expect(host.querySelector(".hoard-credits__refresh")).toBeNull();
        expect(rows(host)[0]?.querySelector(".hoard-credits__add")).toBeNull();
    });
});

describe("paintStudio", () => {
    it("shows three studios; \"+N more\" shows the rest for good", () => {
        const s = setup(movie({ studio: ["S1", "S2", "S3", "S4", "S5"] }));
        paintStudio(s.host, s.editor, s.sources, vi.fn());
        expect(names(s.host)).toEqual(["S1", "S2", "S3"]);
        more(s.host)?.click();
        expect(names(s.host)).toEqual(["S1", "S2", "S3", "S4", "S5"]);
        expect(more(s.host)).toBeNull();
    });

    it("stays empty without a studio", () => {
        const s = setup(movie());
        paintStudio(s.host, s.editor, s.sources, vi.fn());
        expect(s.host.childElementCount).toBe(0);
    });
});

describe("clickable names", () => {
    it("are buttons that hand kind and name on; a hand-added name too, its \"x\" still removes it", () => {
        const { host, onCredit, entry } = credits(movie({ addedCast: ["Carrie-Anne Moss"], addedDirector: [] }), { ...emptySourceData(), cast: ["Keanu Reeves"], director: ["Lana Wachowski"] });
        const nameButton = (row: number, text: string): HTMLButtonElement | undefined =>
            Array.from(rows(host)[row]?.querySelectorAll<HTMLButtonElement>("button.hoard-credits__name-text") ?? []).find((b) => b.textContent === text);
        nameButton(0, "Lana Wachowski")?.click();
        nameButton(1, "Carrie-Anne Moss")?.click();
        expect(onCredit.mock.calls).toEqual([["director", "Lana Wachowski"], ["cast", "Carrie-Anne Moss"]]);
        rows(host)[1]?.querySelector<HTMLButtonElement>(".hoard-credits__remove")?.click();
        expect(entry().addedCast).toEqual([]);
    });

    it("also work for the studio names", () => {
        const s = setup(movie(), { ...emptySourceData(), studio: ["Warner"] });
        const onCredit = vi.fn();
        paintStudio(s.host, s.editor, s.sources, onCredit);
        s.host.querySelector<HTMLButtonElement>("button.hoard-credits__name-text")?.click();
        expect(onCredit).toHaveBeenCalledWith("studio", "Warner");
    });
});
