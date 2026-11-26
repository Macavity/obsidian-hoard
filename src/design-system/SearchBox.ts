import { createIconButton } from "./IconButton";

const DEFAULT_DEBOUNCE_MS = 250;

export interface SearchBoxOptions {
    /** Initial text. */
    value: string;
    /** Already translated. */
    placeholder: string;
    clearLabel: string;
    helpLabel: string;
    /** Wait after the last keystroke before `onInput` fires; default 250. */
    debounceMs?: number;
    /** Reports the query after the debounce, and at once when cleared. */
    onInput(query: string): void;
    onHelp(): void;
}

export interface SearchBoxHandle {
    el: HTMLElement;
    /** Replaces the text without reporting it. */
    set(query: string): void;
    /** Drops a pending report; call it when the box goes away. */
    destroy(): void;
}

/** A text field with a help button and a clear button that shows only while there is text. */
export function renderSearchBox(parent: HTMLElement, opts: SearchBoxOptions): SearchBoxHandle {
    const el = parent.createDiv({ cls: "hoard-search" });
    const input = el.createEl("input", {
        cls: "hoard-search__input",
        attr: { type: "text", placeholder: opts.placeholder },
    });
    input.value = opts.value;
    const help = createIconButton(el, { icon: "help-circle", label: opts.helpLabel, cls: "hoard-search__help" });
    const clear = createIconButton(el, { icon: "x", label: opts.clearLabel, cls: "hoard-search__clear" });
    const syncClear = (): void => clear.toggleClass("is-visible", input.value.length > 0);
    syncClear();

    let timer: number | undefined;
    const cancel = (): void => window.clearTimeout(timer);

    input.addEventListener("input", () => {
        syncClear();
        cancel();
        timer = window.setTimeout(() => opts.onInput(input.value), opts.debounceMs ?? DEFAULT_DEBOUNCE_MS);
    });
    clear.addEventListener("click", () => {
        cancel();
        input.value = "";
        syncClear();
        input.focus();
        opts.onInput("");
    });
    help.addEventListener("click", () => opts.onHelp());

    return {
        el,
        set(query) {
            cancel();
            input.value = query;
            syncClear();
        },
        destroy: cancel,
    };
}
