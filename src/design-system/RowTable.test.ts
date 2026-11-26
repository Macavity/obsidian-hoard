import { afterEach, describe, expect, it, vi } from "vitest";
import { RowTable, type RowColumn, type RowTableOptions } from "./RowTable";

interface Row {
    id: string;
}

const hosts: HTMLElement[] = [];

/** A scroll host with a fixed client size; happy-dom does no layout. */
function sizedHost(size: { width: number; height: number }, parent: HTMLElement = document.body): HTMLElement {
    const host = parent.createDiv();
    Object.defineProperty(host, "clientWidth", { configurable: true, value: size.width });
    Object.defineProperty(host, "clientHeight", { configurable: true, value: size.height });
    if (parent === document.body) hosts.push(host);
    return host;
}

const columns: RowColumn[] = [
    { id: "title", label: "Title", width: "1fr" },
    { id: "year", label: "Year", width: "56px", hideWhenNarrow: true },
    { id: "status", label: "Status", width: "90px" },
];

const rows = (count: number): Row[] => Array.from({ length: count }, (_, i) => ({ id: `row-${i}` }));

function options(over: Partial<RowTableOptions<Row>> = {}): RowTableOptions<Row> {
    return {
        columns,
        rowHeight: 40,
        selecting: false,
        isSelected: () => false,
        renderCell: (row, column, cell) => cell.setText(`${column.id}:${row.id}`),
        onRowClick: () => undefined,
        emptyText: "Nothing here",
        ...over,
    };
}

const rowEls = (host: HTMLElement): HTMLElement[] => Array.from(host.querySelectorAll<HTMLElement>(".hoard-row"));

const rect = (top: number): DOMRect => ({ top, bottom: top, left: 0, right: 0, width: 0, height: 0, x: 0, y: top, toJSON: () => ({}) });

/** Fakes the layout of a table scrolling in its own mount: the body starts `top` px down the content. */
function placeBody(host: HTMLElement, top: number): HTMLElement {
    const body = host.querySelector<HTMLElement>(".hoard-row-table__body") as HTMLElement;
    body.getBoundingClientRect = () => rect(top - host.scrollTop);
    host.getBoundingClientRect = () => rect(0);
    return body;
}

function scrollTo(el: HTMLElement, top: number): void {
    el.scrollTop = top;
    el.dispatchEvent(new Event("scroll"));
}

afterEach(() => {
    for (const host of hosts.splice(0)) host.remove();
});

describe("RowTable", () => {
    it("renders the header from the columns", () => {
        const host = sizedHost({ width: 700, height: 300 });
        const table = new RowTable<Row>(host, options());
        table.setRows(rows(3));
        const labels = Array.from(host.querySelectorAll(".hoard-row-table__header > *")).map((el) => el.textContent);
        expect(labels).toEqual(["Title", "Year", "Status"]);
        table.destroy();
    });

    it("renders only the rows in view and reports a click once", () => {
        const host = sizedHost({ width: 700, height: 300 });
        const onRowClick = vi.fn();
        const table = new RowTable<Row>(host, options({ onRowClick }));
        table.setRows(rows(500));
        expect(rowEls(host).length).toBeLessThan(20);
        expect(rowEls(host)[0]?.textContent).toContain("title:row-0");
        rowEls(host)[0]?.click();
        expect(onRowClick).toHaveBeenCalledTimes(1);
        expect(onRowClick).toHaveBeenCalledWith("row-0");
        table.destroy();
    });

    it("moves the window when the scroller scrolls", () => {
        const host = sizedHost({ width: 700, height: 300 });
        const table = new RowTable<Row>(host, options());
        placeBody(host, 0);
        table.setRows(rows(500));
        scrollTo(host, 4000);
        const texts = rowEls(host).map((el) => el.textContent ?? "");
        expect(texts[0]).toContain("row-96");
        expect(texts.some((t) => t.includes("row-0:"))).toBe(false);
        expect(rowEls(host).length).toBeLessThan(20);
        table.destroy();
    });

    it("computes the window from its place in an outer scroller", () => {
        const scroller = sizedHost({ width: 700, height: 300 });
        const mount = sizedHost({ width: 700, height: 300 }, scroller);
        const table = new RowTable<Row>(mount, options(), scroller);
        // the table starts 1000px down in the scrolled content
        const body = mount.querySelector<HTMLElement>(".hoard-row-table__body") as HTMLElement;
        body.getBoundingClientRect = () => rect(1000 - scroller.scrollTop);
        scroller.getBoundingClientRect = () => rect(0);
        table.setRows(rows(500));
        expect(rowEls(mount)[0]?.textContent).toContain("row-0");
        scrollTo(scroller, 1000 + 4000);
        expect(rowEls(mount)[0]?.textContent).toContain("row-96");
        table.destroy();
        expect(scroller.querySelector(".hoard-row-table")).toBeNull();
    });

    it("places the window by layout, not by offsetTop, when it scrolls in its own mount", () => {
        const host = sizedHost({ width: 700, height: 300 });
        const table = new RowTable<Row>(host, options());
        const body = placeBody(host, 0);
        // offsetTop counts up to the next positioned ancestor, beyond the mount
        Object.defineProperty(body, "offsetTop", { configurable: true, value: 800 });
        table.setRows(rows(500));
        scrollTo(host, 4000);
        expect(rowEls(host)[0]?.textContent).toContain("row-96");
        table.destroy();
    });

    it("touches nothing in the DOM on a scroll that keeps the window", () => {
        const host = sizedHost({ width: 700, height: 300 });
        const table = new RowTable<Row>(host, options({ selecting: true }));
        placeBody(host, 0);
        table.setRows(rows(500));
        scrollTo(host, 4000);
        const before = rowEls(host);
        const observer = new MutationObserver(() => undefined);
        observer.observe(host, { subtree: true, childList: true, attributes: true, characterData: true });
        scrollTo(host, 4010);
        const records = observer.takeRecords();
        observer.disconnect();
        expect(records).toHaveLength(0);
        expect(rowEls(host)).toEqual(before);
        table.destroy();
    });

    it("keeps the rows that stay and inserts the new ones in order", () => {
        const host = sizedHost({ width: 700, height: 300 });
        const table = new RowTable<Row>(host, options());
        placeBody(host, 0);
        table.setRows(rows(500));
        scrollTo(host, 4000);
        const kept = rowEls(host).find((el) => el.dataset["rowId"] === "row-105");
        scrollTo(host, 4200);
        const after = rowEls(host);
        expect(after.find((el) => el.dataset["rowId"] === "row-105")).toBe(kept);
        const ids = after.map((el) => Number(el.dataset["rowId"]?.slice(4)));
        expect(ids).toEqual([...ids].sort((a, b) => a - b));
        expect(ids[0]).toBe(101);
        scrollTo(host, 4000);
        const back = rowEls(host).map((el) => Number(el.dataset["rowId"]?.slice(4)));
        expect(back[0]).toBe(96);
        expect(back).toEqual([...back].sort((a, b) => a - b));
        table.destroy();
    });

    it("adds a checkbox column while selecting", () => {
        const host = sizedHost({ width: 700, height: 300 });
        const table = new RowTable<Row>(host, options({ selecting: true, isSelected: (id) => id === "row-1" }));
        table.setRows(rows(3));
        expect(host.querySelectorAll(".hoard-row input[type=checkbox]").length).toBe(3);
        expect(host.querySelectorAll(".hoard-row input[type=checkbox]:checked").length).toBe(1);
        table.destroy();
    });

    it("reports a checkbox click once", () => {
        const host = sizedHost({ width: 700, height: 300 });
        const onRowClick = vi.fn();
        const table = new RowTable<Row>(host, options({ selecting: true, onRowClick }));
        table.setRows(rows(3));
        host.querySelectorAll<HTMLInputElement>(".hoard-row input[type=checkbox]")[1]?.click();
        expect(onRowClick).toHaveBeenCalledTimes(1);
        expect(onRowClick).toHaveBeenCalledWith("row-1");
        table.destroy();
    });

    it("has no checkbox column outside selecting", () => {
        const host = sizedHost({ width: 700, height: 300 });
        const table = new RowTable<Row>(host, options());
        table.setRows(rows(3));
        expect(host.querySelector("input[type=checkbox]")).toBeNull();
        table.destroy();
    });

    it("marks hideWhenNarrow columns and sets both column templates", () => {
        const host = sizedHost({ width: 700, height: 300 });
        const table = new RowTable<Row>(host, options({ selecting: true }));
        table.setRows(rows(1));
        const tableEl = host.querySelector<HTMLElement>(".hoard-row-table") as HTMLElement;
        const style = getComputedStyle(tableEl);
        expect(style.getPropertyValue("--hoard-row-table-columns").trim()).toBe("24px 1fr 56px 90px");
        expect(style.getPropertyValue("--hoard-row-table-columns-narrow").trim()).toBe("24px 1fr 90px");
        expect(host.querySelectorAll(".hoard-row:first-child [data-narrow-hide]").length).toBe(1);
        expect(host.querySelectorAll(".hoard-row-table__header [data-narrow-hide]").length).toBe(1);
        table.destroy();
    });

    it("shows the empty text without rows", () => {
        const host = sizedHost({ width: 700, height: 300 });
        const table = new RowTable<Row>(host, options());
        table.setRows([]);
        expect(host.querySelector(".hoard-row-table__empty")?.textContent).toBe("Nothing here");
        expect(rowEls(host)).toHaveLength(0);
        table.setRows(rows(2));
        expect(host.querySelector(".hoard-row-table__empty")).toBeNull();
        table.destroy();
    });

    it("applies new options in place and keeps the scroll position", () => {
        const host = sizedHost({ width: 700, height: 300 });
        const table = new RowTable<Row>(host, options());
        table.setRows(rows(500));
        scrollTo(host, 2000);
        table.setOptions(options({ renderCell: (row, _c, cell) => cell.setText(`new:${row.id}`) }));
        expect(host.scrollTop).toBe(2000);
        expect(rowEls(host)[0]?.textContent).toContain("new:row-");
        table.destroy();
    });

    it("removes only its own element and listeners on destroy", () => {
        const host = sizedHost({ width: 700, height: 300 });
        const other = host.createDiv({ cls: "other" });
        const table = new RowTable<Row>(host, options());
        table.setRows(rows(50));
        table.destroy();
        expect(host.querySelector(".hoard-row-table")).toBeNull();
        expect(host.contains(other)).toBe(true);
        scrollTo(host, 500);
        expect(host.querySelector(".hoard-row")).toBeNull();
    });
});
