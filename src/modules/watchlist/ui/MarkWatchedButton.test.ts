import { describe, expect, it, vi } from "vitest";
import { renderMarkWatchedButton } from "./MarkWatchedButton";

function setup(initial: boolean) {
    let watched = initial;
    const onToggle = vi.fn(() => {
        watched = !watched;
    });
    const parent = document.createElement("div");
    const handle = renderMarkWatchedButton(parent, () => watched, onToggle);
    const button = parent.querySelector<HTMLButtonElement>(".hoard-episodes__mark-watched");
    if (!button) throw new Error("no button");
    return { handle, button, onToggle };
}

describe("renderMarkWatchedButton", () => {
    it("offers Mark as watched for a film not seen yet", () => {
        const { button } = setup(false);
        expect(button.textContent).toBe("Mark as watched");
        expect(button.getAttribute("aria-pressed")).toBe("false");
        expect(button.getAttribute("data-tooltip")).toBe("Mark as watched");
        expect(button.classList.contains("is-watched")).toBe(false);
    });

    it("says Watched for a watched film, with the hint to take it back", () => {
        const { button } = setup(true);
        expect(button.textContent).toBe("Watched");
        expect(button.classList.contains("is-watched")).toBe(true);
        expect(button.getAttribute("data-tooltip")).toBe("Click to unmark as watched");
    });

    it("calls the toggle on every click and repaints on refresh", () => {
        const { button, handle, onToggle } = setup(false);
        button.click();
        expect(onToggle).toHaveBeenCalledTimes(1);
        handle.refresh();
        expect(button.textContent).toBe("Watched");
        button.click();
        handle.refresh();
        expect(button.textContent).toBe("Mark as watched");
    });

    it("is a plain button that submits nothing", () => {
        expect(setup(false).button.getAttribute("type")).toBe("button");
    });
});
