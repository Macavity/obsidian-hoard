import { afterEach, describe, expect, it, vi } from "vitest";
import { type StarRatingOptions, ratingTier, renderStarRating } from "./StarRating";

/** A custom property as set through setCssProps. */
const cssVar = (el: Element | null | undefined, name: string): string => new RegExp(`${name}:\\s*([^;]+)`).exec(el?.getAttribute("style") ?? "")?.[1]?.trim() ?? "";

const TIERS = [
    { label: "Poor", color: "#c1" },
    { label: "Fair", color: "#c2" },
    { label: "Good", color: "#c3" },
    { label: "Great", color: "#c4" },
    { label: "Masterpiece", color: "#c5" },
];

function setup(over: Partial<StarRatingOptions> = {}) {
    const host = document.body.createDiv();
    const onChange = vi.fn();
    renderStarRating(host, { value: 0, half: false, tiers: TIERS, showLabel: true, onChange, ...over });
    const stars = Array.from(host.querySelectorAll<HTMLElement>(".hoard-star-rating__star"));
    return { host, stars, onChange };
}

const filled = (stars: HTMLElement[]): number => stars.filter((s) => s.classList.contains("is-active")).length;
const halves = (stars: HTMLElement[]): number[] => stars.flatMap((s, i) => (s.classList.contains("is-half") ? [i + 1] : []));
const label = (host: HTMLElement): string => host.querySelector(".hoard-star-rating__label")?.textContent ?? "";
const color = (host: HTMLElement): string => cssVar(host, "--hoard-star-rating-color");

/** A pointer click at `x` (the star's box starts at 0 and is 20 wide in these tests). */
function clickAt(star: HTMLElement, x: number): void {
    vi.spyOn(star, "getBoundingClientRect").mockReturnValue({ left: 0, width: 20, top: 0, height: 20, right: 20, bottom: 20, x: 0, y: 0, toJSON: () => ({}) });
    star.dispatchEvent(new MouseEvent("click", { clientX: x, detail: 1, bubbles: true }));
}

afterEach(() => document.body.empty());

describe("ratingTier", () => {
    it("maps 0 to unrated and halves to the next whole star, capped at 5", () => {
        expect([0, -1, Number.NaN, 0.5, 1, 2.5, 3, 4.5, 5, 7].map(ratingTier)).toEqual([0, 0, 0, 1, 1, 3, 3, 5, 5, 5]);
    });
});

describe("renderStarRating", () => {
    it("draws an unrated row with the unrated label in the faint colour", () => {
        const { host, stars } = setup();
        expect(stars).toHaveLength(5);
        expect(stars[2]?.getAttribute("aria-label")).toBe("3 stars");
        expect(filled(stars)).toBe(0);
        expect(label(host)).toBe("Not rated");
        expect(host.querySelector(".hoard-star-rating__label")?.classList.contains("is-unrated")).toBe(true);
        expect(color(host)).toBe("var(--text-faint)");
    });

    it("sets three stars with the third tier's colour and label (R5)", () => {
        const { host, stars, onChange } = setup({ value: 3 });
        expect(filled(stars)).toBe(3);
        expect(label(host)).toBe("Good");
        expect(color(host)).toBe("#c3");
        clickAt(stars[3]!, 15);
        expect(onChange).toHaveBeenCalledWith(4);
    });

    it("clears the rating with a click on the value already set (R5)", () => {
        const { stars, onChange } = setup({ value: 3 });
        clickAt(stars[2]!, 5);
        expect(onChange).toHaveBeenCalledWith(0);
    });

    it("picks the half value with the left half of a star when halves are on (R5)", () => {
        const { stars, onChange } = setup({ half: true });
        clickAt(stars[3]!, 5);
        expect(onChange).toHaveBeenLastCalledWith(3.5);
        clickAt(stars[3]!, 15);
        expect(onChange).toHaveBeenLastCalledWith(4);
    });

    it("takes the whole star from a keyboard press even with halves on", () => {
        const { stars, onChange } = setup({ half: true });
        stars[1]?.dispatchEvent(new MouseEvent("click", { detail: 0, bubbles: true }));
        expect(onChange).toHaveBeenCalledWith(2);
    });

    it("shows a stored half without halves on, unrounded, in the tier of the next star (R5)", () => {
        const { host, stars } = setup({ value: 2.5 });
        expect(filled(stars)).toBe(2);
        expect(halves(stars)).toEqual([3]);
        expect(label(host)).toBe("Good");
    });

    it("previews the hovered value and restores the set one on leaving", () => {
        const { host, stars } = setup({ value: 1 });
        stars[4]?.dispatchEvent(new MouseEvent("mousemove", { clientX: 15 }));
        expect(filled(stars)).toBe(5);
        expect(label(host)).toBe("Masterpiece");
        host.querySelector(".hoard-star-rating__stars")?.dispatchEvent(new MouseEvent("mouseleave"));
        expect(filled(stars)).toBe(1);
        expect(label(host)).toBe("Poor");
    });

    it("reserves the widest label's room, so a hover preview does not move the stars", () => {
        const { host } = setup({ value: 1 });
        const slot = host.querySelector(".hoard-star-rating__label-slot");
        const ghosts = Array.from(slot?.querySelectorAll(".hoard-star-rating__label-ghost") ?? []);
        expect(ghosts.map((g) => g.textContent)).toEqual(["Not rated", ...TIERS.map((tier) => tier.label)]);
        expect(ghosts.every((g) => g.getAttribute("aria-hidden") === "true")).toBe(true);
        expect(slot?.querySelector(".hoard-star-rating__label")?.textContent).toBe("Poor");
    });

    it("draws no label when asked and redraws into the same host", () => {
        const host = document.body.createDiv();
        renderStarRating(host, { value: 2, half: false, tiers: TIERS, showLabel: false, onChange: vi.fn() });
        renderStarRating(host, { value: 2, half: false, tiers: TIERS, showLabel: false, onChange: vi.fn() });
        expect(host.querySelectorAll(".hoard-star-rating__star")).toHaveLength(5);
        expect(host.querySelector(".hoard-star-rating__label")).toBeNull();
    });
});
