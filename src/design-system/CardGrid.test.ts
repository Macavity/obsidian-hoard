import { afterEach, describe, expect, it } from "vitest";
import { CARD_SIZE_WIDTHS, CardGrid, cardSizeToMinWidth, computeGridMetrics } from "./CardGrid";
import { CARD_TEXT_UNDER_HEIGHT, type CardModel } from "./PosterCard";

const hosts: HTMLElement[] = [];

/** A scroll host with a fixed client size; happy-dom does no layout. */
function sizedHost(size: { width: number; height: number }): HTMLElement {
    const host = document.body.createDiv();
    Object.defineProperty(host, "clientWidth", { configurable: true, value: size.width });
    Object.defineProperty(host, "clientHeight", { configurable: true, value: size.height });
    hosts.push(host);
    return host;
}

const models = (count: number, prefix = "Title"): CardModel[] =>
    Array.from({ length: count }, (_, i) => ({
        id: `id-${i}`,
        title: `${prefix} ${i}`,
        year: "",
        coverUrl: "",
        badge: { text: "Movie", color: "#378ADD", colored: true },
        placeholderColor: "#378ADD",
    }));

const render = (m: CardModel): HTMLElement => createDiv({ cls: "hoard-card", text: m.title });
const cards = (host: HTMLElement): HTMLElement[] => Array.from(host.querySelectorAll<HTMLElement>(".hoard-card"));
const gridOf = (host: HTMLElement): HTMLElement => host.querySelector<HTMLElement>(".hoard-card-grid") as HTMLElement;
const px = (el: HTMLElement, name: string): number => parseFloat(getComputedStyle(el).getPropertyValue(name));

function scrollTo(host: HTMLElement, top: number): void {
    host.scrollTop = top;
    host.dispatchEvent(new Event("scroll"));
}

afterEach(() => {
    for (const host of hosts.splice(0)) host.remove();
});

describe("card geometry", () => {
    it("has seven card size steps", () => {
        expect(CARD_SIZE_WIDTHS).toEqual([100, 120, 140, 160, 185, 215, 250]);
    });

    it("maps a card size step to its minimum width, clamped, with 0 for a missing step", () => {
        expect(cardSizeToMinWidth(0)).toBe(160);
        expect(cardSizeToMinWidth(undefined)).toBe(160);
        expect(cardSizeToMinWidth(-3)).toBe(100);
        expect(cardSizeToMinWidth(3)).toBe(250);
        expect(cardSizeToMinWidth(9)).toBe(250);
        expect(cardSizeToMinWidth(-9)).toBe(100);
        expect(cardSizeToMinWidth(0.6)).toBe(185);
    });

    it("splits 700px into 4 columns of 166px with 249px posters", () => {
        expect(computeGridMetrics(700, 160, 0)).toEqual({ cols: 4, cardWidth: 166, cellHeight: 249, rowHeight: 261 });
    });

    it("adds the text block under the poster to the cell height", () => {
        expect(computeGridMetrics(700, 160, CARD_TEXT_UNDER_HEIGHT)).toMatchObject({ cellHeight: 303, rowHeight: 315 });
    });

    it("falls back to one column on a narrow grid", () => {
        expect(computeGridMetrics(90, 160, 0).cols).toBe(1);
    });

    it("gives a phone two columns at the smaller card size", () => {
        expect(computeGridMetrics(360, cardSizeToMinWidth(-2), 0).cols).toBeGreaterThanOrEqual(2);
    });
});

describe("CardGrid", () => {
    it("builds only the visible window and reserves the full height", () => {
        const host = sizedHost({ width: 900, height: 800 });
        const grid = new CardGrid(host, { minCardWidth: 160, render });
        grid.setItems(models(2000));
        // 5 columns, 3 visible rows: (3 + 1 + 2) × 5
        expect(cards(host).length).toBeLessThanOrEqual(30);
        const g = gridOf(host);
        expect(getComputedStyle(g).getPropertyValue("--hoard-card-grid-columns")).toBe("5");
        expect(px(g, "--hoard-card-grid-height")).toBeCloseTo(400 * px(g, "--hoard-card-grid-row-height") + 400 * 12, 0);
        grid.destroy();
    });

    it("keeps surviving cards when scrolling by one row", () => {
        const host = sizedHost({ width: 900, height: 800 });
        const grid = new CardGrid(host, { minCardWidth: 160, render });
        grid.setItems(models(2000));
        const rowHeight = px(gridOf(host), "--hoard-card-grid-row-height") + 12;
        scrollTo(host, rowHeight * 10 + 1);
        const before = cards(host);
        scrollTo(host, rowHeight * 11 + 1);
        const after = cards(host);
        expect(after.length).toBe(before.length);
        expect(after[0]?.textContent).toBe("Title 45");
        // the cards of rows 9..15 were not rebuilt
        expect(after.slice(0, -5)).toEqual(before.slice(5));
        expect(px(gridOf(host), "--hoard-card-grid-offset")).toBeCloseTo(9 * rowHeight, 3);
        grid.destroy();
    });

    it("keeps the scroll position and redraws on setItems", () => {
        const host = sizedHost({ width: 800, height: 600 });
        const grid = new CardGrid(host, { minCardWidth: 160, render });
        grid.setItems(models(500));
        expect(cards(host).length).toBeLessThan(80);
        scrollTo(host, 1200);
        grid.setItems(models(500, "New"));
        expect(host.scrollTop).toBe(1200);
        expect(cards(host)[0]?.textContent).toMatch(/^New /);
        grid.destroy();
    });

    it("applies new options in place and keeps the scroll position", () => {
        const host = sizedHost({ width: 800, height: 600 });
        const grid = new CardGrid(host, { minCardWidth: 160, render });
        grid.setItems(models(500));
        scrollTo(host, 1200);
        grid.setOptions({ minCardWidth: 250, textHeight: CARD_TEXT_UNDER_HEIGHT, render });
        expect(host.scrollTop).toBe(1200);
        expect(getComputedStyle(gridOf(host)).getPropertyValue("--hoard-card-grid-columns")).toBe("3");
        grid.destroy();
    });

    it("renders nothing for an empty list", () => {
        const host = sizedHost({ width: 800, height: 600 });
        const grid = new CardGrid(host, { minCardWidth: 160, render });
        grid.setItems([]);
        expect(cards(host)).toHaveLength(0);
        expect(px(gridOf(host), "--hoard-card-grid-height")).toBe(0);
        grid.destroy();
    });

    it("removes its grid and stops listening on destroy", () => {
        const host = sizedHost({ width: 800, height: 600 });
        const grid = new CardGrid(host, { minCardWidth: 160, render });
        grid.setItems(models(50));
        grid.destroy();
        expect(host.querySelector(".hoard-card-grid")).toBeNull();
        expect(host.classList.contains("hoard-card-grid-host")).toBe(false);
        scrollTo(host, 600);
        expect(cards(host)).toHaveLength(0);
    });
});
