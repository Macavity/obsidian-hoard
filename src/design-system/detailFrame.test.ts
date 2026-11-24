import { afterEach, describe, expect, it, vi } from "vitest";
import { Platform } from "obsidian";
import { markDetailRoot, phoneRowClass } from "./detailFrame";

// the shared Obsidian mock has no Platform yet; a mutable stand-in lets each case pick the device
vi.mock("obsidian", async (importOriginal) => ({
    ...(await importOriginal<Record<string, unknown>>()),
    Platform: { isPhone: false },
}));

const platform = Platform as { isPhone: boolean };

describe("detail frame", () => {
    afterEach(() => {
        platform.isPhone = false;
    });

    it("adds the phone modifier to a row on a phone only", () => {
        platform.isPhone = false;
        expect(phoneRowClass("row", "row--phone")).toBe("row");
        platform.isPhone = true;
        expect(phoneRowClass("row", "row--phone")).toBe("row row--phone");
    });

    it("marks the content root of a detail modal, without a theme", () => {
        const contentEl = createDiv();
        markDetailRoot(contentEl);
        expect(contentEl.className).toBe("hoard-detail");
        expect(contentEl.hasAttribute("data-theme")).toBe(false);
    });
});
