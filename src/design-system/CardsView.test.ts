import { afterEach, describe, expect, it } from "vitest";
import type { ShelfSection } from "../shared/listing/shelves";
import { CardsView, type CardsSpec } from "./CardsView";

interface Item {
    id: string;
}

const items = (count: number): Item[] => Array.from({ length: count }, (_, i) => ({ id: `id-${i}` }));

const spec: CardsSpec<Item> = {
    model: (e) => ({ id: e.id, title: e.id, year: "", coverUrl: "", placeholderColor: "#378ADD" }),
    menu: () => [],
    size: () => ({ minCardWidth: 160, textStyle: "inside" }),
    onOpen: () => undefined,
    emptyIcon: "film",
    texts: {
        count: (n) => `${n} titles`,
        rowsCustomize: "Customize rows",
        moreActions: "More actions",
        selectAllIn: (label) => `Select all in ${label}`,
        empty: "Nothing here",
        shelf: (id) => id,
        shelfEmpty: (id) => `${id} is empty`,
        bucket: (_, key) => key,
    },
};

const noSelection = { selecting: false, selected: new Set<string>(), onToggle: () => undefined, onToggleMany: () => undefined };

const parents: HTMLElement[] = [];

afterEach(() => {
    for (const parent of parents.splice(0)) parent.remove();
    Reflect.deleteProperty(HTMLElement.prototype, "clientWidth");
});

/**
 * Fakes what happy-dom does not lay out: the scroller's size, and a scroll position that, as in a browser, cannot pass
 * the end of the content (the grids' reserved heights), so emptying the scroller drops it to 0.
 */
function fakeLayout(scroller: HTMLElement, size: { width: number; height: number }): void {
    // every grid mount spans the scroller
    Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => size.width });
    Object.defineProperty(scroller, "clientHeight", { configurable: true, value: size.height });
    let top = 0;
    const contentHeight = (): number =>
        Array.from(scroller.querySelectorAll<HTMLElement>(".hoard-card-grid")).reduce(
            (sum, grid) => sum + (parseFloat(getComputedStyle(grid).getPropertyValue("--hoard-card-grid-height")) || 0),
            0,
        );
    Object.defineProperty(scroller, "scrollTop", {
        configurable: true,
        get: () => (top = Math.min(top, Math.max(0, contentHeight() - size.height))),
        set: (value: number) => {
            top = Math.max(0, Math.min(value, Math.max(0, contentHeight() - size.height)));
        },
    });
}

describe("CardsView", () => {
    it("redraws the grid rows at the kept scroll position at once, without waiting for a scroll event", () => {
        const parent = document.body.createDiv();
        parents.push(parent);
        const view = new CardsView<Item>(parent, () => false, spec, () => undefined);
        const scroller = parent.querySelector<HTMLElement>(".hoard-list__shelves") as HTMLElement;
        fakeLayout(scroller, { width: 600, height: 400 });
        const sections: ShelfSection<Item>[] = [{ id: "allTitles", kind: "grid", entries: items(300), headed: false }];
        const input = { sections, count: 300, today: "2026-11-26", selection: noSelection };
        view.show(input);
        scroller.scrollTop = 6000;
        scroller.dispatchEvent(new Event("scroll"));
        const ids = (): string[] => Array.from(scroller.querySelectorAll<HTMLElement>(".hoard-card-grid > [data-id]")).map((c) => c.dataset["id"] ?? "");
        const atScroll = ids();
        expect(atScroll).not.toContain("id-0");

        view.show(input);

        expect(scroller.scrollTop).toBe(6000);
        expect(ids()).toEqual(atScroll);
        view.destroy();
    });

    it("sizes the strip cards for the width the shelves leave once drawn (a scrollbar), not for the emptied scroller", () => {
        const parent = document.body.createDiv();
        parents.push(parent);
        const view = new CardsView<Item>(parent, () => false, spec, () => undefined);
        const scroller = parent.querySelector<HTMLElement>(".hoard-list__shelves") as HTMLElement;
        // the shelves overflow the scroller: drawn, they bring up a 12 px scrollbar
        Object.defineProperty(scroller, "clientWidth", { configurable: true, get: () => (scroller.childElementCount > 0 ? 324 : 336) });
        const sections: ShelfSection<Item>[] = [{ id: "recent", kind: "strip", entries: items(10) }];
        const input = { sections, count: 10, today: "2026-11-26", selection: noSelection };
        const stripCardWidth = (): string => { const strip = scroller.querySelector<HTMLElement>(".hoard-shelf__strip"); return strip ? getComputedStyle(strip).getPropertyValue("--hoard-shelf-card-width").trim() : ""; };

        view.show(input);
        const first = stripCardWidth();
        view.show(input);

        expect(first).toBe("324px");
        expect(stripCardWidth()).toBe("324px");
        view.destroy();
    });
});
