// Test helper: drives a watchlist form in a host element the way a user would, by accessible name and button text.

const tick = (): Promise<void> => new Promise((r) => window.setTimeout(r, 0));

export function formDriver(el: HTMLElement) {
    const field = <T extends HTMLElement>(label: string): T => {
        const found = el.querySelector<T>(`[aria-label="${label}"]`);
        if (!found) throw new Error(`no field ${label}`);
        return found;
    };
    const button = (text: string): HTMLButtonElement => {
        const found = Array.from(el.querySelectorAll("button")).find((b) => b.textContent === text);
        if (!found) throw new Error(`no button ${text}`);
        return found;
    };
    const fire = (label: string, value: string, event: string): void => {
        const f = field<HTMLInputElement>(label);
        f.value = value;
        f.dispatchEvent(new Event(event));
    };
    return {
        field,
        button,
        type: (label: string, value: string): void => fire(label, value, "input"),
        pick: (label: string, value: string): void => fire(label, value, "change"),
        date: (label: string, text: string): void => fire(label, text, "change"),
        /** Clicks "Add to hoard" and waits until the save is done. */
        submit: async (): Promise<void> => {
            const btn = button("Add to hoard");
            btn.click();
            for (let i = 0; i < 20 && btn.disabled; i++) await tick();
            await tick();
        },
    };
}
