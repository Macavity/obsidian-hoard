import { describe, expect, it, vi } from "vitest";
import { renderPosterCard, type CardModel, type PosterCardOptions } from "./PosterCard";

vi.mock("obsidian", async (importOriginal) => ({
    ...(await importOriginal<Record<string, unknown>>()),
    setIcon: (el: HTMLElement, icon: string) => el.setAttribute("data-icon", icon),
    setTooltip: () => undefined,
}));

const model = (over: Partial<CardModel> = {}): CardModel => ({
    id: "Series/Severance",
    title: "Severance",
    year: "2022",
    coverUrl: "",
    badge: { text: "Series", color: "#BA7517", colored: true },
    status: { text: "Watching", color: "#3366aa" },
    progress: 50,
    placeholderColor: "#BA7517",
    ...over,
});

const options = (over: Partial<PosterCardOptions> = {}): PosterCardOptions => ({
    textStyle: "inside",
    menuLabel: "More actions",
    onOpen: () => undefined,
    menu: [{ label: "Edit", run: () => undefined }],
    ...over,
});

/** A custom property from the inline style attribute (the card is detached, so nothing is computed). */
const prop = (el: Element | null, name: string): string =>
    new RegExp(`${name}:\\s*([^;]+)`).exec(el?.getAttribute("style") ?? "")?.[1]?.trim() ?? "";
const click = (el: Element | null): void => {
    el?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
};

/** Attaches a card to the document so outside clicks reach the menu's dismiss listener. */
function mounted(el: HTMLElement): HTMLElement {
    document.body.appendChild(el);
    return el;
}

describe("renderPosterCard: content", () => {
    it("shows placeholder letter, title, type badge, year, status and progress (inside mode)", () => {
        const el = renderPosterCard(model(), options());
        expect(el.classList.contains("hoard-card")).toBe(true);
        expect(el.dataset.id).toBe("Series/Severance");
        expect(el.querySelector(".hoard-card__placeholder")?.textContent).toBe("S");
        expect(prop(el.querySelector(".hoard-card__placeholder"), "--hoard-card-placeholder-color")).toBe("#BA7517");
        const overlay = el.querySelector(".hoard-card__overlay");
        expect(overlay?.querySelector(".hoard-card__title")?.textContent).toBe("Severance");
        expect(overlay?.querySelector(".hoard-badge")?.textContent).toBe("Series");
        expect(overlay?.querySelector(".hoard-card__year")?.textContent).toBe("2022");
        expect(el.querySelector(".hoard-card__status")?.textContent).toBe("Watching");
        expect(prop(el.querySelector(".hoard-card__status"), "--hoard-card-status-color")).toBe("#3366aa");
        expect(prop(overlay?.querySelector(".hoard-card__progress-fill") ?? null, "--hoard-card-progress-width")).toBe("50%");
    });

    it("leaves out year, status and progress bar when the model has none", () => {
        const el = renderPosterCard(model({ year: "", status: undefined, progress: undefined }), options());
        expect(el.querySelector(".hoard-card__year")).toBeNull();
        expect(el.querySelector(".hoard-card__status")).toBeNull();
        expect(el.querySelector(".hoard-card__progress")).toBeNull();
        expect(el.querySelector(".hoard-card__title")?.textContent).toBe("Severance");
        expect(el.querySelector(".hoard-badge")?.textContent).toBe("Series");
    });

    it("renders the type badge as plain text when badges are not coloured; the placeholder keeps the colour", () => {
        const el = renderPosterCard(model({ badge: { text: "Series", color: "#BA7517", colored: false } }), options());
        const badge = el.querySelector(".hoard-badge");
        expect(badge?.classList.contains("hoard-badge--colored")).toBe(false);
        expect(prop(badge, "--hoard-badge-color")).toBe("");
        expect(prop(el.querySelector(".hoard-card__placeholder"), "--hoard-card-placeholder-color")).toBe("#BA7517");
    });

    it("uses ? as the letter for a blank title", () => {
        const el = renderPosterCard(model({ title: "  " }), options());
        expect(el.querySelector(".hoard-card__placeholder")?.textContent).toBe("?");
    });

    it("clamps the progress to 0..100", () => {
        const over = renderPosterCard(model({ progress: 140 }), options());
        const under = renderPosterCard(model({ progress: -5 }), options());
        expect(prop(over.querySelector(".hoard-card__progress-fill"), "--hoard-card-progress-width")).toBe("100%");
        expect(prop(under.querySelector(".hoard-card__progress-fill"), "--hoard-card-progress-width")).toBe("0%");
    });
});

describe("renderPosterCard: corner and selection", () => {
    it("shows a corner icon with its accessible label on the poster", () => {
        const el = renderPosterCard(model({ corner: { icon: "heart", label: "Favorite" } }), options({ textStyle: "under" }));
        const corner = el.querySelector(".hoard-card > .hoard-card__corner");
        expect(corner?.getAttribute("data-icon")).toBe("heart");
        expect(corner?.getAttribute("aria-label")).toBe("Favorite");
        expect(corner?.getAttribute("role")).toBe("img");
        expect(el.querySelector(".hoard-card")?.classList.contains("has-corner")).toBe(true);
    });

    it("has no corner without one in the model", () => {
        const el = renderPosterCard(model(), options());
        expect(el.querySelector(".hoard-card__corner")).toBeNull();
        expect(el.classList.contains("has-corner")).toBe(false);
    });

    it("marks a selected card and exposes the state as pressed", () => {
        const on = renderPosterCard(model({ selected: true }), options({ textStyle: "under" }));
        const off = renderPosterCard(model({ selected: false }), options());
        expect(on.classList.contains("is-selected")).toBe(true);
        expect(on.getAttribute("aria-pressed")).toBe("true");
        expect(on.getAttribute("role")).toBe("button");
        expect(off.classList.contains("is-selected")).toBe(false);
        expect(off.getAttribute("aria-pressed")).toBe("false");
    });

    it("has no pressed state outside selection", () => {
        const el = renderPosterCard(model(), options());
        expect(el.hasAttribute("aria-pressed")).toBe(false);
        expect(el.hasAttribute("role")).toBe(false);
    });
});

describe("renderPosterCard: cover", () => {
    it("shows an http cover over the placeholder", () => {
        const el = renderPosterCard(model({ coverUrl: "https://x/y.jpg" }), options());
        const img = el.querySelector("img");
        expect(img?.getAttribute("src")).toBe("https://x/y.jpg");
        expect(img?.alt).toBe("Severance");
        expect(el.classList.contains("has-poster")).toBe(true);
    });

    it("falls back to the letter placeholder when the cover fails", () => {
        const el = renderPosterCard(model({ title: "Dark", coverUrl: "https://x/y.jpg" }), options());
        el.querySelector("img")?.dispatchEvent(new Event("error"));
        expect(el.classList.contains("has-poster")).toBe(false);
        expect(el.querySelector(".hoard-card__placeholder")?.textContent).toBe("D");
    });

    it("keeps the placeholder in the DOM next to the img while the image has not loaded (watchlist-tab G7)", () => {
        const el = renderPosterCard(model({ coverUrl: "https://x/y.jpg" }), options());
        expect(el.querySelector("img.hoard-card__poster")).not.toBeNull();
        expect(el.querySelector(".hoard-card__placeholder")).not.toBeNull();
    });

    it("loads nothing for a cover that is not an http address", () => {
        for (const coverUrl of ["none", "httpx://x/y.jpg", "javascript:alert(1)", "file:///y.jpg", "obsidian://open"]) {
            const el = renderPosterCard(model({ coverUrl }), options());
            expect(el.querySelector("img")).toBeNull();
            expect(el.classList.contains("has-poster")).toBe(false);
        }
    });
});

describe("renderPosterCard: text under the poster", () => {
    it("wraps poster and text block in a cell; status and menu stay on the poster", () => {
        const el = renderPosterCard(model(), options({ textStyle: "under" }));
        expect(el.classList.contains("hoard-card__cell")).toBe(true);
        const card = el.querySelector(".hoard-card");
        const info = el.querySelector(".hoard-card__info");
        expect(info?.parentElement).toBe(el);
        expect(info?.querySelector(".hoard-card__title")?.textContent).toBe("Severance");
        expect(info?.querySelector(".hoard-card__progress")).not.toBeNull();
        expect(card?.querySelector(".hoard-card__status")).not.toBeNull();
        expect(card?.querySelector(".hoard-card__menu-btn")).not.toBeNull();
        expect(el.querySelector(".hoard-card__overlay")).toBeNull();
    });

    it("opens the entry from the text block too", () => {
        const onOpen = vi.fn();
        const el = renderPosterCard(model(), options({ textStyle: "under", onOpen }));
        click(el.querySelector(".hoard-card__title"));
        expect(onOpen).toHaveBeenCalledWith("Series/Severance");
    });
});

describe("renderPosterCard: open and menu", () => {
    it("opens the entry on click and on Enter", () => {
        const onOpen = vi.fn();
        const el = renderPosterCard(model(), options({ onOpen }));
        click(el);
        el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
        expect(onOpen).toHaveBeenCalledTimes(2);
    });

    it("has no menu button without menu items", () => {
        const el = renderPosterCard(model(), options({ menu: [] }));
        expect(el.querySelector(".hoard-card__menu-btn")).toBeNull();
    });

    it("opens the menu from the menu button without opening the entry; an item runs with the id", () => {
        const onOpen = vi.fn();
        const run = vi.fn();
        const el = mounted(renderPosterCard(model(), options({ onOpen, menu: [{ label: "Edit", run }] })));
        const btn = el.querySelector(".hoard-card__menu-btn");
        expect(btn?.getAttribute("aria-label")).toBe("More actions");
        click(btn);
        expect(onOpen).not.toHaveBeenCalled();
        const item = el.querySelector(".hoard-card-menu__item");
        expect(item?.textContent).toBe("Edit");
        click(item);
        expect(run).toHaveBeenCalledWith("Series/Severance");
        expect(onOpen).not.toHaveBeenCalled();
        expect(el.querySelector(".hoard-card-menu")).toBeNull();
        el.remove();
    });

    it("keeps the menu open and the entry closed on a click inside the menu", () => {
        const onOpen = vi.fn();
        const el = mounted(renderPosterCard(model(), options({ onOpen })));
        click(el.querySelector(".hoard-card__menu-btn"));
        click(el.querySelector(".hoard-card-menu"));
        expect(el.querySelector(".hoard-card-menu")).not.toBeNull();
        expect(onOpen).not.toHaveBeenCalled();
        el.remove();
    });

    it("closes the menu on an outside click and when another card opens its menu", () => {
        const a = mounted(renderPosterCard(model({ id: "a" }), options()));
        const b = mounted(renderPosterCard(model({ id: "b" }), options()));
        click(a.querySelector(".hoard-card__menu-btn"));
        click(b.querySelector(".hoard-card__menu-btn"));
        expect(a.querySelector(".hoard-card-menu")).toBeNull();
        expect(b.querySelector(".hoard-card-menu")).not.toBeNull();
        click(document.body);
        expect(b.querySelector(".hoard-card-menu")).toBeNull();
        a.remove();
        b.remove();
    });

    it("takes the menu per card from menuFor instead of menu", () => {
        const run = vi.fn();
        const menuFor = vi.fn((m: CardModel) => [{ label: `Remove ${m.title}`, run }]);
        const el = mounted(renderPosterCard(model(), options({ menuFor })));
        expect(menuFor).toHaveBeenCalledWith(expect.objectContaining({ id: "Series/Severance" }));
        click(el.querySelector(".hoard-card__menu-btn"));
        const items = el.querySelectorAll(".hoard-card-menu__item");
        expect(Array.from(items, (i) => i.textContent)).toEqual(["Remove Severance"]);
        click(items[0] ?? null);
        expect(run).toHaveBeenCalledWith("Series/Severance");
        el.remove();
    });

    it("has no menu button when menuFor gives no items", () => {
        const el = renderPosterCard(model(), options({ menuFor: () => [] }));
        expect(el.querySelector(".hoard-card__menu-btn")).toBeNull();
    });

    it("toggles the menu with its own button", () => {
        const el = mounted(renderPosterCard(model(), options()));
        const btn = el.querySelector(".hoard-card__menu-btn");
        click(btn);
        click(btn);
        expect(el.querySelector(".hoard-card-menu")).toBeNull();
        el.remove();
    });
});

describe("renderPosterCard: an owner without types", () => {
    it("draws no type badge, but a subtitle and a progress text in the meta line", () => {
        const el = renderPosterCard(model({ badge: undefined, year: "", subtitle: "Chugong", progressText: "Ch. 5/10" }), options());
        expect(el.querySelector(".hoard-badge")).toBeNull();
        expect(el.querySelector(".hoard-card__subtitle")?.textContent).toBe("Chugong");
        expect(el.querySelector(".hoard-card__progress-text")?.textContent).toBe("Ch. 5/10");
    });

    it("draws the placeholder icon instead of the letter, and the bar in the progress colour", () => {
        const el = renderPosterCard(model({ placeholderIcon: "book-open", progressColor: "#123456" }), options());
        expect(el.querySelector(".hoard-card__placeholder")?.textContent).toBe("");
        expect(el.querySelector(".hoard-card__placeholder-icon")?.getAttribute("data-icon")).toBe("book-open");
        expect(prop(el.querySelector(".hoard-card__progress-fill"), "--hoard-card-progress-color")).toBe("#123456");
    });
});
