import { afterEach, describe, expect, it, vi } from "vitest";
import { click } from "../../test/helpers/listTabHarness";
import { renderViewTabs, type ViewTab } from "./ViewTabs";

const hosts: HTMLElement[] = [];

function tab(id: string, label: string) {
    const destroy = vi.fn();
    const mount = vi.fn((host: HTMLElement) => {
        host.createSpan({ cls: "content", text: label });
        return { destroy };
    });
    const spec: ViewTab = { id, label, icon: "box", mount };
    return { spec, mount, destroy };
}

function render(active: string) {
    const host = document.body.createDiv();
    hosts.push(host);
    const a = tab("watchlist", "Watchlist");
    const b = tab("comics", "Comics");
    const onSwitch = vi.fn();
    const handle = renderViewTabs(host, [a.spec, b.spec], active, onSwitch);
    return { host, a, b, onSwitch, handle };
}

const buttons = (host: HTMLElement): HTMLElement[] => Array.from(host.querySelectorAll<HTMLElement>(".hoard-view-tabs__tab"));
const content = (host: HTMLElement): string => host.querySelector(".hoard-view-tabs__panel")?.textContent ?? "";

afterEach(() => {
    for (const host of hosts.splice(0)) host.remove();
});

describe("renderViewTabs", () => {
    it("shows a tab per view and mounts only the active one", () => {
        const { host, a, b } = render("comics");
        expect(buttons(host).map((el) => el.textContent)).toEqual(["Watchlist", "Comics"]);
        expect(buttons(host).map((el) => el.getAttribute("aria-selected"))).toEqual(["false", "true"]);
        expect(buttons(host)[1]?.classList.contains("is-active")).toBe(true);
        expect(content(host)).toBe("Comics");
        expect(a.mount).not.toHaveBeenCalled();
        expect(b.mount).toHaveBeenCalledOnce();
    });

    it("starts on the first tab when the active one is unknown", () => {
        const { host } = render("gone");
        expect(content(host)).toBe("Watchlist");
    });

    it("switches on a click: destroys the shown view, mounts the other and reports it", () => {
        const { host, a, b, onSwitch } = render("watchlist");
        click(buttons(host)[1]);
        expect(a.destroy).toHaveBeenCalledOnce();
        expect(content(host)).toBe("Comics");
        expect(onSwitch).toHaveBeenCalledWith("comics");
        expect(buttons(host)[1]?.getAttribute("aria-selected")).toBe("true");
        click(buttons(host)[1]);
        expect(b.mount).toHaveBeenCalledOnce();
        expect(onSwitch).toHaveBeenCalledOnce();
    });

    it("destroys the shown view and empties its host on destroy", () => {
        const { host, a, handle } = render("watchlist");
        handle.destroy();
        expect(a.destroy).toHaveBeenCalledOnce();
        expect(host.childElementCount).toBe(0);
    });
});
