import { describe, expect, it } from "vitest";
import { isInside } from "./isInside";

describe("isInside", () => {
    it("is true for the element and its descendants", () => {
        const el = document.body.createDiv();
        const child = el.createSpan();
        expect(isInside(el, el)).toBe(true);
        expect(isInside(el, child)).toBe(true);
    });

    it("is false for a node outside, a non-node target and null", () => {
        const el = document.body.createDiv();
        expect(isInside(el, document.body)).toBe(false);
        expect(isInside(el, window)).toBe(false);
        expect(isInside(el, null)).toBe(false);
    });
});
