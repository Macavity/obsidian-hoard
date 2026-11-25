import { afterEach, describe, expect, it, vi } from "vitest";
import { Notice } from "../../../../test/__mocks__/obsidian";
import { movie } from "../domain/entryFakes";
import type { WatchEntry } from "../domain/model";
import { type SourceData, emptySourceData } from "../domain/sourceData";
import type { RefreshOutcome } from "../services/SourceRefreshService";
import type { DetailEditor, DetailSettings, DetailSources } from "./detailContext";
import { paintRatings } from "./detailSources";

const hosts: HTMLElement[] = [];

function paint(entry: WatchEntry, data?: SourceData, opts: { phone?: boolean; outcome?: Promise<RefreshOutcome> } = {}) {
    const editor: DetailEditor = { current: () => entry, settings: () => ({}) as DetailSettings, edit: vi.fn(() => Promise.resolve()) };
    const sources = {
        data: vi.fn(() => data),
        onChange: vi.fn(() => () => undefined),
        refreshDue: vi.fn(),
        refresh: vi.fn(() => opts.outcome ?? Promise.resolve<RefreshOutcome>("found")),
    } satisfies DetailSources;
    const host = document.body.createDiv();
    hosts.push(host);
    paintRatings(host, editor, sources, opts.phone ?? false);
    return { host, sources };
}

const q = (host: HTMLElement, sel: string): HTMLButtonElement => {
    const el = host.querySelector<HTMLButtonElement>(sel);
    if (!el) throw new Error(`missing ${sel}`);
    return el;
};
const badges = (host: HTMLElement): string[] => Array.from(host.querySelectorAll(".hoard-rating-badge"), (b) => b.textContent ?? "");
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

const cached = (over: Partial<SourceData> = {}): SourceData => ({ ...emptySourceData(), ...over });

afterEach(() => {
    for (const h of hosts.splice(0)) h.remove();
    Notice.shown.length = 0;
    vi.restoreAllMocks();
});

describe("paintRatings: badges", () => {
    it("shows IMDb with its votes, Rotten Tomatoes and MAL from the cache", () => {
        const data = cached({
            ratings: [
                { kind: "mal", value: 8.62, votes: 0 },
                { kind: "rt", value: 83, votes: 0 },
                { kind: "imdb", value: 8.7, votes: 2_134_567 },
            ],
        });
        const { host } = paint(movie(), data);
        expect(badges(host)).toEqual(["IMDb8.7(2.1M)", "RT83%", "MAL8.6"]);
        expect(host.querySelector(".hoard-rating-badge--imdb")).not.toBeNull();
    });

    it("leaves out votes of zero and writes thousands short", () => {
        const { host } = paint(movie(), cached({ ratings: [{ kind: "imdb", value: 7, votes: 0 }] }));
        expect(badges(host)).toEqual(["IMDb7.0"]);
        const { host: other } = paint(movie(), cached({ ratings: [{ kind: "imdb", value: 7, votes: 1500 }] }));
        expect(badges(other)).toEqual(["IMDb7.0(1.5K)"]);
    });

    it("shows the note's community rating alone, as one neutral badge", () => {
        const { host } = paint(movie({ communityRating: 9.1 }), cached({ ratings: [{ kind: "imdb", value: 8, votes: 10 }] }));
        expect(badges(host)).toEqual(["Community9.1"]);
        expect(host.querySelector(".hoard-rating-badge--note")).not.toBeNull();
    });

    it('says "No community rating" without one', () => {
        const { host } = paint(movie());
        expect(host.querySelector(".hoard-community__empty")?.textContent).toBe("No community rating");
        expect(badges(host)).toEqual([]);
    });
});

describe("paintRatings: refresh", () => {
    it("spins while it runs, then repaints and says the rating was updated", async () => {
        let finish: (o: RefreshOutcome) => void = () => undefined;
        const { host, sources } = paint(movie({ id: "Movie/Heat" }), undefined, { outcome: new Promise((r) => (finish = r)) });
        q(host, ".hoard-community__refresh").click();
        expect(sources.refresh).toHaveBeenCalledWith("Movie/Heat", "rating");
        expect(q(host, ".hoard-community__refresh").classList.contains("is-loading")).toBe(true);
        expect(q(host, ".hoard-community__refresh").disabled).toBe(true);
        finish("found");
        await settle();
        expect(q(host, ".hoard-community__refresh").classList.contains("is-loading")).toBe(false);
        expect(Notice.shown).toEqual(["Community rating updated."]);
    });

    it.each<[RefreshOutcome, string]>([
        ["notfound", "No community rating found for this title."],
        ["failed", "The request failed. Check your connection and try again."],
        ["nokey", "This needs an API key. Add one in the settings."],
        ["noid", "This title has no IMDb, TMDB or MAL id to look it up with."],
    ])("says so when the result is %s", async (outcome, message) => {
        const { host } = paint(movie(), undefined, { outcome: Promise.resolve(outcome) });
        q(host, ".hoard-community__refresh").click();
        await settle();
        expect(Notice.shown).toEqual([message]);
    });

    it("counts a thrown request as failed", async () => {
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        const { host } = paint(movie(), undefined, { outcome: Promise.reject(new Error("boom")) });
        q(host, ".hoard-community__refresh").click();
        await settle();
        expect(Notice.shown).toEqual(["The request failed. Check your connection and try again."]);
    });
});

describe("paintRatings: trailer", () => {
    it("opens only an https trailer, the note's link before the fetched one", () => {
        const open = vi.spyOn(window, "open").mockReturnValue(null);
        const { host } = paint(movie({ trailer: "https://example.org/mine" }), cached({ trailer: "https://www.youtube.com/watch?v=abc" }));
        q(host, ".hoard-trailer-btn").click();
        expect(open).toHaveBeenCalledWith("https://example.org/mine", "_blank", "noopener");
    });

    it("never opens a javascript: link; the button fetches instead", () => {
        const open = vi.spyOn(window, "open").mockReturnValue(null);
        const { host, sources } = paint(movie({ trailer: "javascript:alert(1)" }), cached({ trailer: "https://www.youtube.com/watch?v=abc" }));
        expect(host.querySelector(".hoard-trailer-btn--fetch")).not.toBeNull();
        q(host, ".hoard-trailer-btn").click();
        expect(open).not.toHaveBeenCalled();
        expect(sources.refresh).toHaveBeenCalledWith(expect.any(String), "trailer");
    });

    it("is muted without a trailer and says so when none is found", async () => {
        const { host } = paint(movie(), undefined, { outcome: Promise.resolve("notfound") });
        expect(host.querySelector(".hoard-trailer-btn--fetch")?.getAttribute("aria-label")).toBe("Fetch trailer");
        q(host, ".hoard-trailer-btn").click();
        await settle();
        expect(Notice.shown).toEqual(["No trailer found for this title."]);
    });

    it("turns red without a notice when a trailer is found", async () => {
        const data = cached();
        const { host } = paint(movie(), data, { outcome: Promise.resolve("found") });
        q(host, ".hoard-trailer-btn").click();
        data.trailer = "https://www.youtube.com/watch?v=new";
        await settle();
        expect(host.querySelector(".hoard-trailer-btn--play")).not.toBeNull();
        expect(Notice.shown).toEqual([]);
    });

    it('carries the word "Trailer" on the phone only', () => {
        expect(paint(movie(), undefined, { phone: true }).host.querySelector(".hoard-trailer-btn--labeled")?.textContent).toBe("Trailer");
        expect(paint(movie()).host.querySelector(".hoard-trailer-btn__text")).toBeNull();
    });
});
