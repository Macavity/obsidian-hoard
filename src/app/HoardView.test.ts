import { describe, expect, it, vi } from "vitest";
import type { WorkspaceLeaf } from "obsidian";
import { HOARD_VIEW_TYPE, HoardView, openHoardView } from "./HoardView";

function view() {
    const destroy = vi.fn();
    const mount = vi.fn((host: HTMLElement) => {
        host.createSpan({ text: "tab" });
        return { destroy };
    });
    return { view: new HoardView({} as WorkspaceLeaf, mount), mount, destroy };
}

function leaf(type = "") {
    return { type, setViewState: vi.fn((state: { type: string }) => Promise.resolve(void (type = state.type))) };
}

function workspace(open: ReturnType<typeof leaf>[] = []) {
    const fresh = leaf();
    return {
        fresh,
        getLeavesOfType: vi.fn((type: string) => open.filter((l) => l.type === type)),
        getLeaf: vi.fn(() => fresh),
        revealLeaf: vi.fn(() => Promise.resolve()),
    };
}

describe("HoardView", () => {
    it("names itself Hoard with the tv icon", () => {
        const { view: v } = view();
        expect([v.getViewType(), v.getDisplayText(), v.getIcon()]).toEqual([HOARD_VIEW_TYPE, "Hoard", "tv"]);
    });

    it("mounts its content on open and destroys it on close", async () => {
        const { view: v, mount, destroy } = view();
        await v.onOpen();
        expect(mount).toHaveBeenCalledOnce();
        expect(v.contentEl.classList.contains("hoard-view")).toBe(true);
        expect(v.contentEl.querySelector(".hoard-view__content")?.textContent).toBe("tab");
        await v.onClose();
        expect(destroy).toHaveBeenCalledOnce();
        expect(v.contentEl.childElementCount).toBe(0);
    });

    it("replaces earlier content when opened again", async () => {
        const { view: v, destroy } = view();
        await v.onOpen();
        await v.onOpen();
        expect(destroy).toHaveBeenCalledOnce();
        expect(v.contentEl.querySelectorAll(".hoard-view__content")).toHaveLength(1);
    });
});

describe("openHoardView (R1)", () => {
    it("opens the view in a new tab when none is open", async () => {
        const ws = workspace();
        await openHoardView(ws as never);
        expect(ws.getLeaf).toHaveBeenCalledWith("tab");
        expect(ws.fresh.setViewState).toHaveBeenCalledWith({ type: HOARD_VIEW_TYPE, active: true });
        expect(ws.revealLeaf).toHaveBeenCalledWith(ws.fresh);
    });

    it("brings an open view to the front instead of opening a second one", async () => {
        const open = leaf(HOARD_VIEW_TYPE);
        const ws = workspace([open]);
        await openHoardView(ws as never);
        expect(ws.getLeaf).not.toHaveBeenCalled();
        expect(ws.revealLeaf).toHaveBeenCalledWith(open);
    });
});
