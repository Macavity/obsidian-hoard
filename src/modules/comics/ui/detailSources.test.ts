import { afterEach, describe, expect, it, vi } from "vitest";
import { Notice } from "../../../../test/__mocks__/obsidian";
import { fakeComic } from "../domain/entryFakes";
import type { ComicEntry } from "../domain/model";
import type { EntryRefreshOutcome } from "../../../shared/services/refreshAll";
import { renderComicSources } from "./detailSources";
import { refreshCoverWithNotice } from "./refreshAction";

afterEach(() => {
    Notice.shown.length = 0;
    document.body.empty();
});

const links = (host: HTMLElement) => Array.from(host.querySelectorAll<HTMLAnchorElement>("a.hoard-comic-sources__link")).map((a) => [a.textContent, a.getAttribute("href"), a.getAttribute("target"), a.getAttribute("rel")]);

describe("renderComicSources", () => {
    it("links every source id over https and opens it outside Obsidian", () => {
        const host = document.body.createDiv();
        renderComicSources(host, () => fakeComic({ malId: 2, url: "https://comicvine.gamespot.com/saga/4050-4/", wikidataId: "Q1" }), vi.fn());
        expect(host.textContent).toContain("Sources");
        expect(links(host)).toEqual([
            ["MyAnimeList", "https://myanimelist.net/manga/2", "_blank", "noopener"],
            ["Comic Vine", "https://comicvine.gamespot.com/volume/4050-4/", "_blank", "noopener"],
            ["Wikidata", "https://www.wikidata.org/wiki/Q1", "_blank", "noopener"],
        ]);
    });

    it("says when a comic has no source id, and offers no refresh", () => {
        const host = document.body.createDiv();
        renderComicSources(host, () => fakeComic(), vi.fn());
        expect(host.querySelector(".hoard-comic-sources__none")?.textContent).toMatch(/by hand/);
        expect(host.querySelector("button")).toBeNull();
    });

    it("refreshes on click with a busy button and a notice, then draws the entry as it is now", async () => {
        let entry: ComicEntry = fakeComic({ id: "Comics/A", malId: 2 });
        let release: (o: EntryRefreshOutcome) => void = () => undefined;
        const refresh = vi.fn(() => new Promise<EntryRefreshOutcome>((resolve) => { release = resolve; }));
        const host = document.body.createDiv();
        const view = renderComicSources(host, () => entry, refresh);
        host.querySelector("button")?.click();
        expect(refresh).toHaveBeenCalledWith("Comics/A");
        view.refresh();
        expect(host.querySelector("button")?.disabled).toBe(true);
        entry = { ...entry, wikidataId: "Q7" };
        release("done");
        await vi.waitFor(() => expect(Notice.shown).toEqual(["Source data updated."]));
        expect(links(host)).toHaveLength(2);
        expect(host.querySelector("button")?.disabled).toBe(false);
        view.destroy();
        expect(host.childElementCount).toBe(0);
    });
});

describe("refreshCoverWithNotice", () => {
    it("says how the cover refresh went, and counts a throw as failed", async () => {
        expect(await refreshCoverWithNotice("Comics/B", () => Promise.resolve("found"))).toBe("found");
        expect(await refreshCoverWithNotice("Comics/B", () => Promise.reject(new Error("x")))).toBe("failed");
        expect(await refreshCoverWithNotice("Comics/B", () => Promise.resolve("noid"))).toBe("noid");
        expect(Notice.shown).toEqual(["Cover updated.", "The request failed. Check your connection and try again.", "This comic has no MAL, Comic Vine or Wikidata id to look it up with."]);
    });
});
