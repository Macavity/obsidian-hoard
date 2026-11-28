/** Every name the lists use, once each ignoring case (the first spelling wins), sorted; for suggestions. */
export function usedNames(lists: readonly (readonly string[])[]): string[] {
    const seen = new Map<string, string>();
    for (const list of lists) {
        for (const raw of list) {
            const name = raw.trim();
            const key = name.toLowerCase();
            if (name && !seen.has(key)) seen.set(key, name);
        }
    }
    return [...seen.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}

/** Every category a list uses, once each ignoring case (the first spelling wins), sorted; for suggestions. */
export const usedCategories = (entries: readonly { category: readonly string[] }[]): string[] => usedNames(entries.map((e) => e.category));

/** Every platform a list uses, once each ignoring case (the first spelling wins), sorted; for the filter options. */
export const usedPlatforms = (entries: readonly { platform: readonly string[] }[]): string[] => usedNames(entries.map((e) => e.platform));
