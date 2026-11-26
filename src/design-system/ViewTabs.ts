// ViewTabs: a row of tabs over one panel; only the active tab's view is mounted, a switch destroys it and mounts
// the other. The caller keeps which tab is open.

import { setIcon } from "obsidian";

export interface ViewTab {
    id: string;
    /** Already translated. */
    label: string;
    icon: string;
    mount(host: HTMLElement): { destroy(): void };
}

/** Renders the tabs into `host` and mounts `active` (the first tab when unknown); `onSwitch` hears every switch. */
export function renderViewTabs(host: HTMLElement, tabs: readonly ViewTab[], active: string, onSwitch: (id: string) => void): { destroy(): void } {
    const bar = host.createDiv({ cls: "hoard-view-tabs", attr: { role: "tablist" } });
    const panel = host.createDiv({ cls: "hoard-view-tabs__panel hoard-fill-column", attr: { role: "tabpanel" } });
    const buttons = new Map<string, HTMLButtonElement>();
    let shown: { id: string; view: { destroy(): void } } | null = null;

    const show = (tab: ViewTab): void => {
        shown?.view.destroy();
        panel.empty();
        shown = { id: tab.id, view: tab.mount(panel) };
        for (const [id, btn] of buttons) {
            btn.toggleClass("is-active", id === tab.id);
            btn.setAttribute("aria-selected", String(id === tab.id));
        }
    };

    for (const tab of tabs) {
        const btn = bar.createEl("button", { cls: "hoard-view-tabs__tab", attr: { type: "button", role: "tab" } });
        setIcon(btn.createSpan({ cls: "hoard-view-tabs__icon" }), tab.icon);
        btn.createSpan({ text: tab.label });
        btn.addEventListener("click", () => {
            if (shown?.id === tab.id) return;
            show(tab);
            onSwitch(tab.id);
        });
        buttons.set(tab.id, btn);
    }
    const first = tabs.find((t) => t.id === active) ?? tabs[0];
    if (first) show(first);

    return {
        destroy: () => {
            shown?.view.destroy();
            shown = null;
            host.empty();
        },
    };
}
