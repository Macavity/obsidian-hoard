import { isRecord } from '../util/isRecord';

/** Tolerant readers for data of unknown shape (API payloads, stored JSON). Pure; never throw. */

export function readString(v: unknown, fallback = ''): string {
    return typeof v === 'string' ? v : fallback;
}

export function readOptionalNumber(v: unknown): number | undefined {
    return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

export function readList<T>(v: unknown, readItem: (item: unknown) => T | undefined): T[] {
    if (!Array.isArray(v)) return [];
    const out: T[] = [];
    const items: unknown[] = v;
    for (const item of items) {
        const read = readItem(item);
        if (read !== undefined) out.push(read);
    }
    return out;
}

export function readStringList(v: unknown): string[] {
    return readList(v, (item) => (typeof item === 'string' ? item : undefined));
}

export function readRecord(v: unknown): Record<string, unknown> {
    return isRecord(v) ? v : {};
}

/** Walks records and arrays along `path`; `undefined` as soon as a step is missing or not a container. */
export function at(v: unknown, ...path: (string | number)[]): unknown {
    let cur: unknown = v;
    for (const step of path) {
        if (typeof step === 'number') {
            if (!Array.isArray(cur)) return undefined;
            const arr: unknown[] = cur;
            cur = arr[step];
        } else {
            if (!isRecord(cur)) return undefined;
            cur = cur[step];
        }
    }
    return cur;
}

/** A text value; one written as a number reads as its text. Anything else is ''. */
export function readText(v: unknown): string {
    if (typeof v === 'string') return v;
    return typeof v === 'number' && Number.isFinite(v) ? String(v) : '';
}

/** A finite number, else 0. */
export const readFinite = (v: unknown): number => readOptionalNumber(v) ?? 0;

/** A whole number from 0, else 0. */
export function readWholeCount(v: unknown): number {
    const n = readFinite(v);
    return Number.isInteger(n) && n >= 0 ? n : 0;
}

/** A list of texts; a single value is one element, an element that is no text or is blank is dropped. */
export function readTexts(v: unknown): string[] {
    const items: unknown[] = Array.isArray(v) ? v : [v];
    return items.flatMap((item) => readText(item).trim() || []);
}
