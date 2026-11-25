import { Menu } from "obsidian";

export interface PillOption {
    value: string;
    /** Already translated. */
    label: string;
    /** '' for an option without a colour of its own. */
    color: string;
}

export interface PillSelectOptions {
    /** What the pill shows; the caller resolves it, so a value outside `options` shows as written. */
    text: string;
    /** The pill's colour; '' draws it muted. */
    color: string;
    /** Already translated; the pill's accessible name, e.g. "Status". */
    label: string;
    options: readonly PillOption[];
    /** The option shown as checked in the list. */
    selected: string;
    /** Extra context classes, space separated. */
    cls?: string;
    onPick(value: string): void;
}

/** The option's title in the menu: a dot in its colour, then its label. */
function optionTitle(option: PillOption): DocumentFragment {
    return createFragment((f) => {
        const dot = f.createSpan({ cls: "hoard-pill__dot" });
        if (option.color) dot.setCssProps({ "--hoard-pill-color": option.color });
        f.appendText(option.label);
    });
}

/**
 * A coloured pill that opens Obsidian's menu with the options; a pick calls `onPick`, a click elsewhere closes
 * the menu without one. The pill knows no Type or status: text, colours and options come from the caller.
 */
export function renderPillSelect(host: HTMLElement, opts: PillSelectOptions): HTMLButtonElement {
    const pill = host.createEl("button", {
        cls: opts.cls ? `hoard-pill ${opts.cls}` : "hoard-pill",
        text: opts.text,
        attr: { type: "button", "aria-label": `${opts.label}: ${opts.text}`, "aria-haspopup": "menu" },
    });
    if (opts.color) pill.setCssProps({ "--hoard-pill-color": opts.color });
    else pill.addClass("hoard-pill--muted");
    pill.addEventListener("click", () => {
        // a native menu would drop the colour dots
        const menu = new Menu().setUseNativeMenu(false);
        for (const option of opts.options) {
            menu.addItem((item) =>
                item
                    .setTitle(optionTitle(option))
                    .setChecked(option.value === opts.selected)
                    .onClick(() => opts.onPick(option.value)),
            );
        }
        const rect = pill.getBoundingClientRect();
        menu.showAtPosition({ x: rect.left, y: rect.bottom });
    });
    return pill;
}
