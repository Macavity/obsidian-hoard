import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSectionedResults } from "./SectionedResults";

interface Item { name: string }

let parent: HTMLElement;
beforeEach(() => {
    parent = document.createElement("div");
    document.body.replaceChildren(parent);
});

function make(over: { list?: boolean } = {}) {
    const onSelect = vi.fn();
    const results = createSectionedResults<Item>({
        ...over,
        renderItem: (host, item, select) => {
            const el = host.createEl("button", { text: item.name });
            el.addEventListener("click", () => select(el));
            return el;
        },
        onSelect,
    });
    results.mount(parent);
    results.setSections([{ key: "a", label: "Alpha" }, { key: "b", label: "Beta" }]);
    return { results, onSelect };
}

const section = (key: string): HTMLElement => {
    const el = parent.querySelector<HTMLElement>(`[data-section="${key}"]`);
    if (!el) throw new Error(`no section ${key}`);
    return el;
};
const visible = (key: string): boolean => getComputedStyle(section(key)).display !== "none";

describe("createSectionedResults", () => {
    it("builds the sections in order and keeps them hidden until they get a state", () => {
        make();
        expect(Array.from(parent.querySelectorAll(".hoard-result-sections__label")).map((l) => l.textContent)).toEqual(["Alpha", "Beta"]);
        expect(visible("a")).toBe(false);
        expect(visible("b")).toBe(false);
    });

    it("shows searching while a section loads", () => {
        const { results } = make();
        results.setLoading("a");
        expect(visible("a")).toBe(true);
        expect(section("a").textContent).toContain("Searching");
    });

    it("lists results, hides a section with none and selects an item", () => {
        const { results, onSelect } = make();
        results.setResults("a", [{ name: "One" }, { name: "Two" }]);
        results.setResults("b", []);
        expect(visible("a")).toBe(true);
        expect(visible("b")).toBe(false);
        section("a").querySelectorAll("button")[1]?.click();
        expect(onSelect).toHaveBeenCalledWith("a", { name: "Two" });
        expect(section("a").querySelectorAll(".is-selected")).toHaveLength(1);
    });

    it("lets one section fail while the others stay", () => {
        const { results } = make();
        results.setResults("a", [{ name: "One" }]);
        results.setError("b", "TMDB did not answer");
        expect(section("b").textContent).toContain("TMDB did not answer");
        expect(section("a").querySelectorAll("button")).toHaveLength(1);
    });

    it("collapses a section from its header, by click and by Enter or Space", () => {
        const { results } = make();
        results.setResults("a", [{ name: "One" }]);
        const header = section("a").querySelector<HTMLElement>(".hoard-result-sections__header");
        header?.click();
        expect(section("a").classList.contains("is-collapsed")).toBe(true);
        expect(header?.getAttribute("aria-expanded")).toBe("false");
        header?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
        expect(section("a").classList.contains("is-collapsed")).toBe(false);
        header?.dispatchEvent(new KeyboardEvent("keydown", { key: " " }));
        expect(section("a").classList.contains("is-collapsed")).toBe(true);
        header?.dispatchEvent(new KeyboardEvent("keydown", { key: "x" }));
        expect(section("a").classList.contains("is-collapsed")).toBe(true);
    });

    it("resets every section when the sections are set again", () => {
        const { results } = make();
        results.setResults("a", [{ name: "One" }]);
        results.setSections([{ key: "a", label: "Alpha" }]);
        expect(visible("a")).toBe(false);
        expect(section("a").querySelectorAll("button")).toHaveLength(0);
    });

    it("lays the list out as one column when asked", () => {
        make({ list: true });
        expect(parent.querySelector(".hoard-result-sections--list")).not.toBeNull();
        parent.replaceChildren();
        make();
        expect(parent.querySelector(".hoard-result-sections--list")).toBeNull();
    });

    it("ignores a state for an unknown section and clears on destroy", () => {
        const { results } = make();
        results.setLoading("zzz");
        results.setResults("zzz", [{ name: "x" }]);
        results.setError("zzz", "x");
        results.destroy();
        expect(parent.querySelector(".hoard-result-sections")).toBeNull();
    });
});
