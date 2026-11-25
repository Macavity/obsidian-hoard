import { describe, expect, it } from "vitest";
import { renderTypeBadge } from "./TypeBadge";

/** A custom property from the inline style attribute (the element is detached, so nothing is computed). */
const prop = (el: Element, name: string): string => new RegExp(`${name}:\\s*([^;]+)`).exec(el.getAttribute("style") ?? "")?.[1]?.trim() ?? "";

describe("renderTypeBadge", () => {
    it("is a coloured pill carrying the colour in a variable", () => {
        const badge = renderTypeBadge("Movie", "#336699", true);
        expect(badge.textContent).toBe("Movie");
        expect(badge.className).toBe("hoard-badge hoard-badge--colored");
        expect(prop(badge, "--hoard-badge-color")).toBe("#336699");
    });

    it("is plain text without a colour when badges are not coloured", () => {
        const badge = renderTypeBadge("Movie", "#336699", false);
        expect(badge.textContent).toBe("Movie");
        expect(badge.className).toBe("hoard-badge");
        expect(prop(badge, "--hoard-badge-color")).toBe("");
        expect(badge.getAttribute("style")).toBeNull();
    });
});
