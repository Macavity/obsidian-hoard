/** `{ key: value }` when the value is set, else `{}`: optional properties stay out of the note. */
export function optional(key: string, value: unknown): Record<string, unknown> {
    return value ? { [key]: value } : {};
}

/** Drops keys whose value is undefined, so an optional field is absent instead of present-and-undefined. */
export function defined<T extends object>(o: T): { [K in keyof T]?: Exclude<T[K], undefined> };
export function defined(o: object): object {
    return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
}
