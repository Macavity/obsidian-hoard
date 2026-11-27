import { describe, expect, it, vi } from "vitest";
import type { WorkspaceLeaf } from "obsidian";
import { click, memStore } from "../../test/helpers/listTabHarness";
import { HOARD_VIEW_TYPE, HoardView, openHoardView } from "./HoardView";

function view() {
    const destroy = vi.fn();
    const mount = vi.fn((host: HTMLElement) => {
        host.createSpan({ text: "tab" });
        return { destroy };
    });
    const tabs = [{ id: "watchlist", label: "Watchlist", icon: "tv", mount }];
    return { view: new HoardView({} as WorkspaceLeaf, tabs, memStore("tab")), mount, destroy };
}

/** A view with both owners' tabs on a device that stored `tab` as the tab open last. */
function openView(stored: { tab?: string }) {
    const local = memStore("tab", stored.tab);
    const tab = (id: string, label: string) => ({ id, label, icon: "tv", mount: (host: HTMLElement) => (host.createSpan({ text: label }), { destroy: () => undefined }) });
    const v = new HoardView({} as WorkspaceLeaf, [tab("watchlist", "Watchlist"), tab("comics", "Comics")], local);
    void v.onOpen();
    return { view: v, local };
}

const tabButtons = (v: HoardView): HTMLElement[] => Array.from(v.contentEl.querySelectorAll<HTMLElement>(".hoard-view-tabs__tab"));
const tabLabels = (v: HoardView): string[] => tabButtons(v).map((b) => b.textContent ?? "");
const activeTab = (v: HoardView): string => v.contentEl.querySelector(".hoard-view-tabs__tab.is-active")?.textContent ?? "";
const clickTab = (v: HoardView, label: string): void => click(tabButtons(v).find((b) => b.textContent === label));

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
        expect(v.contentEl.querySelector(".hoard-view-tabs__panel")?.textContent).toBe("tab");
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

describe("HoardView tabs", () => {
    it("shows both tabs and reopens the one used last", () => {
        const { view: v, local } = openView({ tab: "comics" });
        expect(tabLabels(v)).toEqual(["Watchlist", "Comics"]);
        expect(activeTab(v)).toBe("Comics");
        clickTab(v, "Watchlist");
        expect(local.set).toHaveBeenCalledWith("tab", "watchlist");
    });

    it("opens the first tab on a device that kept none", () => {
        const { view: v, local } = openView({});
        expect(activeTab(v)).toBe("Watchlist");
        expect(local.set).not.toHaveBeenCalled();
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
