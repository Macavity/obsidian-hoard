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

/** A mount inside `parent` with a fixed client width. */
function sizedMount(parent: HTMLElement, width: number): HTMLElement {
    const mount = parent.createDiv();
    Object.defineProperty(mount, "clientWidth", { configurable: true, value: width });
    return mount;
}

/** Fakes the layout box offsets happy-dom does not compute: `el` sits `top` px into `parent`'s padding box. */
function placeAt(el: HTMLElement, parent: HTMLElement, top: () => number): void {
    Object.defineProperty(el, "offsetTop", { configurable: true, get: top });
    Object.defineProperty(el, "offsetParent", { configurable: true, value: parent });
}

const heightOf = (mount: HTMLElement): number => px(gridOf(mount), "--hoard-card-grid-height");

describe("CardGrid in a shared scroller", () => {
    it("windows two grids inside one scroller independently", () => {
        const scroller = sizedHost({ width: 600, height: 400 });
        const mountA = sizedMount(scroller, 600);
        const mountB = sizedMount(scroller, 600);
        const a = new CardGrid(mountA, { minCardWidth: 160, render }, scroller);
        const b = new CardGrid(mountB, { minCardWidth: 160, render }, scroller);
        placeAt(gridOf(mountA), scroller, () => 0);
        a.setItems(models(200));
        // b sits right under a; the fake keeps that place once a is destroyed
        const aHeight = heightOf(mountA);
        placeAt(gridOf(mountB), scroller, () => aHeight);
        b.setItems(models(200, "B"));
        expect(cards(mountA).length).toBeGreaterThan(0);
        expect(cards(mountA).length).toBeLessThan(60);
        // b lies below the visible area
        expect(cards(mountB)).toHaveLength(0);

        scrollTo(scroller, aHeight + 10);
        expect(cards(mountB)[0]?.textContent).toBe("B 0");
        // only a's two overscan rows above the viewport are left
        expect(cards(mountA).length).toBeLessThanOrEqual(6);
        scrollTo(scroller, aHeight + 1000);
        expect(cards(mountA)).toHaveLength(0);

        a.destroy();
        expect(mountA.querySelector(".hoard-card-grid")).toBeNull();
        scrollTo(scroller, aHeight + heightOf(mountB) / 2);
        expect(cards(mountB).length).toBeGreaterThan(0);
        expect(cards(mountB)[0]?.textContent).not.toBe("B 0");
        b.destroy();
    });

    it("measures its place through every offset parent up to the scroller", () => {
        const scroller = sizedHost({ width: 600, height: 400 });
        const wrapper = scroller.createDiv();
        const mount = sizedMount(wrapper, 600);
        const grid = new CardGrid(mount, { minCardWidth: 160, render }, scroller);
        placeAt(gridOf(mount), wrapper, () => 300);
        placeAt(wrapper, scroller, () => 1100);
        grid.setItems(models(200));
        // 1400px down: beyond the 400px viewport plus two overscan rows of 300px and the partial row
        expect(cards(mount)).toHaveLength(0);
        scrollTo(scroller, 1400);
        expect(cards(mount)[0]?.textContent).toBe("Title 0");
        grid.destroy();
    });

    it("measures against an unpositioned scroller through the common offset root", () => {
        const scroller = sizedHost({ width: 600, height: 400 });
        const mount = sizedMount(scroller, 600);
        const grid = new CardGrid(mount, { minCardWidth: 160, render }, scroller);
        placeAt(gridOf(mount), document.body, () => 1500);
        placeAt(scroller, document.body, () => 100);
        Object.defineProperty(document.body, "offsetParent", { configurable: true, value: null });
        grid.setItems(models(200));
        expect(cards(mount)).toHaveLength(0);
        scrollTo(scroller, 1400);
        expect(cards(mount)[0]?.textContent).toBe("Title 0");
        grid.destroy();
        Reflect.deleteProperty(document.body, "offsetParent");
    });

    it("leaves the scroller's classes alone and keeps the scroller's own content on destroy", () => {
        const scroller = sizedHost({ width: 600, height: 400 });
        scroller.addClass("hoard-card-grid-host");
        const other = scroller.createDiv({ cls: "other" });
        const mount = sizedMount(scroller, 600);
        const grid = new CardGrid(mount, { minCardWidth: 160, render }, scroller);
        grid.setItems(models(10));
        grid.destroy();
        expect(scroller.classList.contains("hoard-card-grid-host")).toBe(true);
        expect(mount.classList.contains("hoard-card-grid-host")).toBe(false);
        expect(scroller.contains(other)).toBe(true);
        expect(scroller.contains(mount)).toBe(true);
    });

    it("uses the mount's width, not the scroller's", () => {
        const scroller = sizedHost({ width: 900, height: 400 });
        const mount = sizedMount(scroller, 360);
        const grid = new CardGrid(mount, { minCardWidth: 160, render }, scroller);
        grid.setItems(models(10));
        expect(getComputedStyle(gridOf(mount)).getPropertyValue("--hoard-card-grid-columns")).toBe("2");
        grid.destroy();
    });
});
