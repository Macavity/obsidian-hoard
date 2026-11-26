import { afterEach, describe, expect, it, vi } from "vitest";
import { renderShelfEmpty, renderShelfHeader, renderShelfStrip, type SelectState } from "./Shelf";

const hosts: HTMLElement[] = [];
function host(): HTMLElement {
    const el = document.body.createDiv();
    hosts.push(el);
    return el;
}

afterEach(() => {
    for (const el of hosts.splice(0)) el.remove();
});

describe("renderShelfHeader", () => {
    it("shows the label with its count", () => {
        const parent = host();
        const h = renderShelfHeader(parent, { label: "Favorites", count: 3 });
        expect(h.parentElement).toBe(parent);
        expect(h.classList.contains("hoard-shelf__header")).toBe(true);
        expect(h.textContent).toBe("Favorites (3)");
        expect(h.querySelector(".hoard-shelf__count")?.textContent).toBe(" (3)");
        expect(h.querySelector("button")).toBeNull();
    });

    it("shows the count and the tri-state box", () => {
        const onToggle = vi.fn();
        const h = renderShelfHeader(host(), {
            label: "Favorites",
            count: 3,
            select: { state: "some", label: "Select all in Favorites", onToggle },
        });
        expect(h.textContent).toContain("Favorites (3)");
        const box = h.querySelector("button");
        expect(box?.textContent).toBe("–");
        expect(box?.getAttribute("aria-label")).toBe("Select all in Favorites");
        expect(box?.getAttribute("aria-pressed")).toBe("mixed");
        // the box comes before the label
        expect(h.firstElementChild).toBe(box);
    });

    it.each<[SelectState, string, string, string]>([
        ["none", "", "false", ""],
        ["some", "–", "mixed", "is-partial"],
        ["all", "✓", "true", "is-all"],
    ])("draws the %s state", (state, text, pressed, cls) => {
        const box = renderShelfHeader(host(), { label: "L", count: 1, select: { state, label: "x", onToggle: () => undefined } }).querySelector("button");
        expect(box?.textContent).toBe(text);
        expect(box?.getAttribute("aria-pressed")).toBe(pressed);
        if (cls) expect(box?.classList.contains(cls)).toBe(true);
        else expect(box?.classList.contains("is-all") || box?.classList.contains("is-partial")).toBe(false);
    });

    it("toggles on click without the click reaching the header's parent", () => {
        const onToggle = vi.fn();
        const parent = host();
        const outer = vi.fn();
        parent.addEventListener("click", outer);
        const h = renderShelfHeader(parent, { label: "L", count: 1, select: { state: "none", label: "x", onToggle } });
        h.querySelector("button")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        expect(onToggle).toHaveBeenCalledTimes(1);
        expect(outer).not.toHaveBeenCalled();
    });
});

describe("renderShelfStrip", () => {
    it("puts the cards in one strip at the given card width", () => {
        const parent = host();
        const cards = [createDiv({ cls: "hoard-card" }), createDiv({ cls: "hoard-card" })];
        const strip = renderShelfStrip(parent, cards, 140);
        expect(strip.parentElement).toBe(parent);
        expect(strip.classList.contains("hoard-shelf__strip")).toBe(true);
        expect(Array.from(strip.children)).toEqual(cards);
        expect(getComputedStyle(strip).getPropertyValue("--hoard-shelf-card-width")).toBe("140px");
    });
});

describe("renderShelfEmpty", () => {
    it("shows the muted hint text", () => {
        const parent = host();
        const el = renderShelfEmpty(parent, "No favorites yet");
        expect(el.parentElement).toBe(parent);
        expect(el.classList.contains("hoard-shelf__empty")).toBe(true);
        expect(el.textContent).toBe("No favorites yet");
    });
});
