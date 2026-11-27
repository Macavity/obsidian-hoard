// Shared pieces of the list tab tests: a changeable source, a device store in memory, DOM clicks and the filter panel.

import { vi } from "vitest";

/** A changeable source with the onChange contract of the readers and the settings service. */
export class Source<T> {
    private readonly listeners = new Set<() => void>();
    constructor(public value: T) {}
    set(value: T): void {
        this.value = value;
        for (const cb of this.listeners) cb();
    }
    onChange(cb: () => void): () => void {
        this.listeners.add(cb);
        return () => this.listeners.delete(cb);
    }
    get count(): number {
        return this.listeners.size;
    }
}

/** A device store in memory holding `stored` under `key`; `stored()` is what the list state wrote. */
export function memStore(key: string, stored?: unknown) {
    const data = new Map<string, unknown>(stored === undefined ? [] : [[key, stored]]);
    return {
        get: <T>(k: string, read: (v: unknown) => T | undefined): T | undefined => (data.has(k) ? read(data.get(k)) : undefined),
        set: vi.fn((k: string, v: unknown) => Promise.resolve(void data.set(k, structuredClone(v)))),
        stored: () => data.get(key) as Record<string, unknown> | undefined,
    };
}

export const click = (el: Element | null | undefined): void => {
    el?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
};

export const cardTitles = (host: HTMLElement): string[] => Array.from(host.querySelectorAll(".hoard-card__title"), (el) => el.textContent ?? "");

const panelRow = (text: string): HTMLInputElement | null =>
    Array.from(document.body.querySelectorAll<HTMLElement>(".hoard-filter-panel__row"))
        .find((row) => row.textContent === text)
        ?.querySelector("input") ?? null;

/** Unticks the filter panel row `text`. */
export const untick = (text: string): void => {
    const box = panelRow(text);
    if (!box) throw new Error(`no filter row ${text}`);
    box.checked = false;
    box.dispatchEvent(new Event("change"));
};

/** happy-dom does no layout: every element reports a 700 x 1000 box, enough for all test cards. */
export function stubLayout(): void {
    Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 700 });
    Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => 1000 });
}

/** Undoes `stubLayout` and removes the popovers left on the body. */
export function unstubLayout(): void {
    for (const panel of Array.from(document.body.querySelectorAll(".hoard-filter-panel, .hoard-sort-popover"))) panel.remove();
    Reflect.deleteProperty(HTMLElement.prototype, "clientWidth");
    Reflect.deleteProperty(HTMLElement.prototype, "clientHeight");
}
