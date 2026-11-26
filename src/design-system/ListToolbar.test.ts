import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderListToolbar } from "./ListToolbar";

const LABELS = { showActions: "Show actions", showSearch: "Show search" };
let host: HTMLElement;
beforeEach(() => {
    host = document.createElement("div");
});

function make(over: { phone: boolean; expanded?: boolean }) {
    const onToggleExpanded = vi.fn();
    const slots = renderListToolbar(host, { expanded: false, onToggleExpanded, toggleLabels: LABELS, ...over });
    return { ...slots, onToggleExpanded, toggle: host.querySelector<HTMLButtonElement>(".hoard-toolbar__toggle") };
}

describe("renderListToolbar on the desktop", () => {
    it("lays search, actions and trailing out in one row without a toggle", () => {
        const { search, actions, trailing, toggle } = make({ phone: false });
        const row = host.querySelector(".hoard-toolbar")!;
        expect(Array.from(row.children)).toEqual([search, actions, trailing]);
        expect(toggle).toBeNull();
        expect(host.querySelector("[inert]")).toBeNull();
    });
});

describe("renderListToolbar on the phone", () => {
    it("keeps the actions pane inert while the search shows", () => {
        const { search, actions, toggle } = make({ phone: true, expanded: false });
        expect(actions.closest("[inert]")).not.toBeNull();
        expect(search.closest("[inert]")).toBeNull();
        expect(toggle?.getAttribute("data-icon")).toBe("sliders-horizontal");
        expect(toggle?.getAttribute("aria-label")).toBe("Show actions");
    });

    it("starts on the actions pane when expanded", () => {
        const { search, actions, toggle } = make({ phone: true, expanded: true });
        expect(search.closest("[inert]")).not.toBeNull();
        expect(actions.closest("[inert]")).toBeNull();
        expect(toggle?.getAttribute("data-icon")).toBe("search");
        expect(toggle?.getAttribute("aria-label")).toBe("Show search");
    });

    it("swaps the panes in place on toggle and reports the next state", () => {
        const { search, actions, toggle, onToggleExpanded } = make({ phone: true, expanded: false });
        toggle!.click();
        expect(onToggleExpanded).toHaveBeenLastCalledWith(true);
        expect(search.closest("[inert]")).not.toBeNull();
        expect(actions.closest("[inert]")).toBeNull();
        expect(toggle!.getAttribute("data-icon")).toBe("search");
        toggle!.click();
        expect(onToggleExpanded).toHaveBeenLastCalledWith(false);
        expect(actions.closest("[inert]")).not.toBeNull();
        expect(toggle!.getAttribute("aria-label")).toBe("Show actions");
    });

    it("keeps trailing outside both panes", () => {
        const { trailing, search, actions } = make({ phone: true });
        expect(trailing.closest(".hoard-toolbar__pane")).toBeNull();
        expect(trailing.closest("[inert]")).toBeNull();
        expect(host.contains(search) && host.contains(actions)).toBe(true);
    });
});
