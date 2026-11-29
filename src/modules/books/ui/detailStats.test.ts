import { afterEach, describe, expect, it } from "vitest";
import { fakeBook } from "../domain/entryFakes";
import { paintStats } from "./detailStats";

afterEach(() => document.body.empty());

describe("paintStats", () => {
    it("shows pages, percent and a bar once the total is known", () => {
        const host = document.body.createDiv();
        paintStats(host, fakeBook({ pagesRead: 30, totalPages: 120 }));
        expect(host.querySelector(".hoard-detail__stat-line")?.textContent).toBe("p. 30/120 · 25%");
        expect(host.querySelector(".hoard-detail__bar")).not.toBeNull();
    });

    it("shows only the pages read, without percent or bar, while the total is unknown", () => {
        const host = document.body.createDiv();
        paintStats(host, fakeBook({ pagesRead: 30, totalPages: 0 }));
        expect(host.querySelector(".hoard-detail__stat-line")?.textContent).toBe("p. 30");
        expect(host.querySelector(".hoard-detail__bar")).toBeNull();
    });

    it("redraws instead of adding", () => {
        const host = document.body.createDiv();
        paintStats(host, fakeBook({ pagesRead: 1, totalPages: 2 }));
        paintStats(host, fakeBook({ pagesRead: 2, totalPages: 2 }));
        expect(host.querySelectorAll(".hoard-detail__stat-line")).toHaveLength(1);
        expect(host.textContent).toContain("100%");
    });
});
