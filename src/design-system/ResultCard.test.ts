import { describe, expect, it, vi } from "vitest";
import { renderResultCard } from "./ResultCard";

const render = (over: Partial<Parameters<typeof renderResultCard>[1]> = {}) => {
    const host = document.createElement("div");
    const onSelect = vi.fn();
    const card = renderResultCard(host, { title: "Heat", meta: "movie · 1995", onSelect, ...over });
    return { host, card, onSelect };
};

describe("renderResultCard", () => {
    it("is a button in the host, showing title and meta", () => {
        const { host, card } = render();
        expect(card.tagName).toBe("BUTTON");
        expect(card.getAttribute("type")).toBe("button");
        expect(card.parentElement).toBe(host);
        expect(card.querySelector(".hoard-result-card__title")?.textContent).toBe("Heat");
        expect(card.querySelector(".hoard-result-card__meta")?.textContent).toBe("movie · 1995");
    });

    it("selects on a click", () => {
        const { card, onSelect } = render();
        card.click();
        expect(onSelect).toHaveBeenCalledTimes(1);
    });

    it("shows a letter placeholder, and the cover only for a web address", () => {
        const none = render();
        expect(none.card.querySelector(".hoard-result-card__placeholder")?.textContent).toBe("H");
        expect(none.card.querySelector("img")).toBeNull();
        const cover = render({ thumbUrl: "https://img.example/h.jpg" });
        expect(cover.card.querySelector("img")?.getAttribute("src")).toBe("https://img.example/h.jpg");
        expect(render({ thumbUrl: "javascript:alert(1)" }).card.querySelector("img")).toBeNull();
    });

    it("drops a cover that fails to load, leaving the placeholder", () => {
        const { card } = render({ thumbUrl: "https://img.example/h.jpg" });
        const img = card.querySelector("img");
        img?.dispatchEvent(new Event("error"));
        expect(card.querySelector("img")).toBeNull();
        expect(card.querySelector(".hoard-result-card__placeholder")).not.toBeNull();
    });

    it("marks a card with a badge and a class", () => {
        const { card } = render({ marked: "In library" });
        expect(card.classList.contains("is-marked")).toBe(true);
        expect(card.querySelector(".hoard-result-card__badge")?.textContent).toBe("In library");
        expect(render().card.querySelector(".hoard-result-card__badge")).toBeNull();
    });
});
