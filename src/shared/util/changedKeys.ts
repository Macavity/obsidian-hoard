const sameJson = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Keys whose encoded value differs between two frontmatter objects (present in either). */
export function changedKeys(before: Record<string, unknown>, after: Record<string, unknown>): string[] {
    return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => !sameJson(before[k], after[k]));
}

/** `base` with the `keys` whose encoded value differs between `opened` and `draft` taken from `draft`. */
export function withChanged<D extends object>(base: D, opened: D, draft: D, keys: readonly (keyof D)[]): D {
    const out = { ...base };
    for (const key of keys) if (!sameJson(draft[key], opened[key])) out[key] = draft[key];
    return out;
}
