import { describe, expect, it } from "vitest";
import { markDetailRoot } from "./detailFrame";

describe("detail frame", () => {
    it("marks the content root of a detail modal, without a theme", () => {
        const contentEl = createDiv();
        markDetailRoot(contentEl);
        expect(contentEl.className).toBe("hoard-detail");
        expect(contentEl.hasAttribute("data-theme")).toBe(false);
    });
});
