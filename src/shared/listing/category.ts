/** Every category a list uses, once each ignoring case (the first spelling wins), sorted; for suggestions. */
export function usedCategories(entries: readonly { category: readonly string[] }[]): string[] {
    const seen = new Map<string, string>();
    for (const e of entries) {
        for (const raw of e.category) {
            const name = raw.trim();
            const key = name.toLowerCase();
            if (name && !seen.has(key)) seen.set(key, name);
        }
    }
    return [...seen.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}
