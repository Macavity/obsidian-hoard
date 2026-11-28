import { describe, expect, it, vi } from "vitest";
import { renderBadgeTail } from "./DetailHeader";

describe("renderBadgeTail", () => {
    it("renders platforms as coloured pills before categories", () => {
        const host = document.createElement("div");
        renderBadgeTail(host, { platforms: [{ label: "Netflix", color: "#E50914" }], categories: ["Drama"], url: "", linkLabel: "", noteLabel: "", onOpenNote: vi.fn() });
        const pill = host.querySelector(".hoard-detail__platform") as HTMLElement;
        expect(pill.textContent).toBe("Netflix");
        expect(pill.getAttribute("style")).toContain("--hoard-pill-color: #E50914");
        expect(host.firstElementChild).toBe(pill);
    });
});
