export interface InlineEditOptions {
    value: string;
    /** Classes of the input. */
    cls: string;
    /** Already translated; the input's accessible name. */
    label: string;
    /** Called exactly once: with the trimmed text on Enter or blur, with null when Escape discards the edit. */
    onDone(text: string | null): void;
}

/**
 * Click-to-edit text: replaces the content of `host` with a text input holding `value`, focused and selected.
 * Enter and leaving the field commit, Escape discards; the caller decides what an empty or unchanged text means
 * and redraws the host.
 */
export function startInlineEdit(host: HTMLElement, opts: InlineEditOptions): HTMLInputElement {
    host.empty();
    const input = host.createEl("input", { cls: opts.cls, attr: { type: "text", "aria-label": opts.label } });
    input.value = opts.value;
    let done = false;
    const finish = (text: string | null): void => {
        if (done) return;
        done = true;
        opts.onDone(text);
    };
    input.addEventListener("blur", () => finish(input.value.trim()));
    input.addEventListener("keydown", (evt) => {
        if (evt.key === "Enter") {
            evt.preventDefault();
            finish(input.value.trim());
        } else if (evt.key === "Escape") {
            // the dialog around the field would close on the same key
            evt.preventDefault();
            evt.stopPropagation();
            finish(null);
        }
    });
    input.focus();
    input.select();
    return input;
}
