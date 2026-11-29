import { afterEach, describe, expect, it, vi } from "vitest";
import { Notice } from "../../../../test/__mocks__/obsidian";
import { fakeBook } from "../domain/entryFakes";
import type { BookEntry } from "../domain/model";
import type { EntryRefreshOutcome } from "../../../shared/services/refreshAll";
import { renderBookSources } from "./detailSources";
import { refreshCoverWithNotice } from "./refreshAction";

afterEach(() => {
    Notice.shown.length = 0;
    document.body.empty();
});

const links = (host: HTMLElement) => Array.from(host.querySelectorAll<HTMLAnchorElement>("a")).map((a) => [a.textContent, a.getAttribute("href"), a.getAttribute("target"), a.getAttribute("rel")]);

describe("renderBookSources", () => {
    it("links the Open Library work over https and opens it outside Obsidian", () => {
        const host = document.body.createDiv();
        renderBookSources(host, () => fakeBook({ openLibraryId: "OL45804W" }), vi.fn());
        expect(host.textContent).toContain("Sources");
        expect(links(host)).toEqual([["Open Library", "https://openlibrary.org/works/OL45804W", "_blank", "noopener"]]);
        expect(host.querySelector("a")?.getAttribute("aria-label")).toBe("Open Open Library");
    });

    it("says when a book has no source id, and offers no refresh", () => {
        const host = document.body.createDiv();
        renderBookSources(host, () => fakeBook(), vi.fn());
        expect(host.querySelector("[data-field='no-source']")?.textContent).toMatch(/by hand/);
        expect(host.querySelector("button")).toBeNull();
    });

    it("refreshes on click with a busy button and a notice, then draws the entry as it is now", async () => {
        let entry: BookEntry = fakeBook({ id: "Books/A", openLibraryId: "OL1W" });
        let release: (o: EntryRefreshOutcome) => void = () => undefined;
        const refresh = vi.fn(() => new Promise<EntryRefreshOutcome>((resolve) => { release = resolve; }));
        const host = document.body.createDiv();
        const view = renderBookSources(host, () => entry, refresh);
        host.querySelector("button")?.click();
        expect(refresh).toHaveBeenCalledWith("Books/A");
        view.refresh();
        expect(host.querySelector("button")?.disabled).toBe(true);
        entry = { ...entry, openLibraryId: "OL2W" };
        release("done");
        await vi.waitFor(() => expect(Notice.shown).toEqual(["Source data updated."]));
        expect(links(host)[0]?.[1]).toBe("https://openlibrary.org/works/OL2W");
        expect(host.querySelector("button")?.disabled).toBe(false);
        view.destroy();
        expect(host.childElementCount).toBe(0);
    });
});

describe("refreshCoverWithNotice", () => {
    it("says how the cover refresh went, and counts a throw as failed", async () => {
        expect(await refreshCoverWithNotice("Books/B", () => Promise.resolve("found"))).toBe("found");
        expect(await refreshCoverWithNotice("Books/B", () => Promise.reject(new Error("x")))).toBe("failed");
        expect(await refreshCoverWithNotice("Books/B", () => Promise.resolve("noid"))).toBe("noid");
        expect(await refreshCoverWithNotice("Books/B", () => Promise.resolve("notfound"))).toBe("notfound");
        expect(Notice.shown).toEqual(["Cover updated.", "The request failed. Check your connection and try again.", "This book has no ISBN or Open Library id to look it up with.", "No cover found for this book."]);
    });
});
