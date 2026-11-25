import { describe, expect, it, vi } from "vitest";
import { season } from "../domain/entryFakes";
import type { Season } from "../domain/model";
import { type EpisodeGridOptions, renderEpisodeGrid } from "./EpisodeGrid";

function setup(over: Partial<Season> = {}, opts: Partial<EpisodeGridOptions> = {}) {
    let current = season({ episodes: 3, ...over });
    const onEpisode = vi.fn();
    const onFill = vi.fn();
    const parent = document.createElement("div");
    const grid = renderEpisodeGrid(parent, { season: () => current, offset: 0, perSeason: false, onEpisode, onFill, ...opts });
    const cells = (): HTMLElement[] => Array.from(parent.querySelectorAll<HTMLElement>(".hoard-episodes__cell"));
    const fill = (): HTMLElement => parent.querySelector<HTMLElement>(".hoard-episodes__fill") ?? parent;
    const set = (next: Partial<Season>): void => {
        current = { ...current, ...next };
    };
    return { parent, grid, cells, fill, onEpisode, onFill, set };
}

describe("renderEpisodeGrid", () => {
    it("renders one cell per episode with a mark-all button", () => {
        const g = setup({ watched: [2] });
        expect(g.cells().map((c) => c.textContent)).toEqual(["1", "✓", "3"]);
        expect(g.cells()[1]?.classList.contains("is-watched")).toBe(true);
        expect(g.cells()[1]?.getAttribute("aria-pressed")).toBe("true");
        expect(g.cells()[0]?.getAttribute("data-tooltip")).toBe("Episode 1");
        expect(g.fill().textContent).toBe("✓");
        expect(g.fill().getAttribute("data-tooltip")).toBe("Mark all episodes in this season as watched");
        expect(g.grid.el.classList.contains("hoard-episodes__grid")).toBe(true);
    });

    it("shows the clear button when all episodes are watched and passes the toggle direction", () => {
        const g = setup({ watched: [1, 2, 3] });
        expect(g.fill().textContent).toBe("✗");
        expect(g.fill().getAttribute("aria-label")).toBe("Clear all episodes in this season");
        expect(g.fill().classList.contains("hoard-episodes__fill--clear")).toBe(true);
        g.fill().click();
        expect(g.onFill).toHaveBeenCalledWith(false);
    });

    it("offers mark-all for a partly watched season and for an empty one", () => {
        const g = setup({ watched: [1] });
        g.fill().click();
        expect(g.onFill).toHaveBeenCalledWith(true);
        const empty = setup({ episodes: 0 });
        expect(empty.cells()).toHaveLength(0);
        expect(empty.fill().textContent).toBe("✓");
    });

    it("uses the offset, per-season numbering and skipped marks; a watched skipped one shows ✓", () => {
        const g = setup({ episodes: 3, skipped: [2, 3], watched: [3] }, { offset: 10, perSeason: true });
        expect(g.cells().map((c) => c.textContent)).toEqual(["1", "—", "✓"]);
        expect(g.cells()[1]?.getAttribute("aria-label")).toBe("Episode 12 (skipped)");
        const absolute = setup({ episodes: 2, skipped: [2] }, { offset: 10 });
        expect(absolute.cells().map((c) => c.textContent)).toEqual(["11", "—"]);
    });

    it("counts watched numbers beyond the season as nothing", () => {
        const g = setup({ episodes: 1, watched: [5] });
        expect(g.cells()[0]?.textContent).toBe("1");
        expect(g.fill().textContent).toBe("✓");
    });

    it("reports the clicked episode and repaints from the live season", () => {
        const g = setup({ episodes: 1 });
        g.cells()[0]?.click();
        expect(g.onEpisode).toHaveBeenCalledWith(1);
        g.set({ watched: [1] });
        g.grid.refresh();
        expect(g.cells()[0]?.textContent).toBe("✓");
        expect(g.fill().textContent).toBe("✗");
    });
});
