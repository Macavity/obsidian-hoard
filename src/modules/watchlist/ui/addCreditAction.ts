import type { App } from "obsidian";
import { type PoolField, normalizeAddedCredits, searchCreditPool } from "../domain/creditPool";
import type { WatchEntry } from "../domain/model";
import { shownCredits } from "../domain/shown";
import type { WatchlistRead } from "../services/WatchlistReader";
import type { WatchlistWrite } from "../services/WatchlistWriter";
import { AddCreditModal } from "./AddCreditModal";
import type { DetailSources } from "./detailContext";

const ADDED = { director: "addedDirector", cast: "addedCast" } as const;

/** The names of `entry` in `field` that are fetched or overridden, not hand-added. */
function fetchedNames(entry: WatchEntry, field: PoolField, sources: Pick<DetailSources, "data">): string[] {
    return shownCredits(entry, sources.data(entry))[field].filter((c) => !c.manual).map((c) => c.name);
}

/**
 * Opens the dialog that adds director or cast names by hand to entry `id`. It offers every name shown on any entry
 * and saves the staged list as the entry's hand-added names; a missing entry opens nothing.
 */
export function openAddCredit(
    app: App,
    id: string,
    field: PoolField,
    entries: WatchlistRead,
    writer: Pick<WatchlistWrite, "flush" | "save">,
    sources: Pick<DetailSources, "data">,
    phone: boolean,
    onSaved: () => void = () => undefined,
): void {
    const entry = entries.get(id);
    if (!entry) return;
    const fetched = fetchedNames(entry, field, sources);
    const shownByTitle = (): Array<{ director: string[]; cast: string[] }> =>
        entries.list().map((e) => {
            const { director, cast } = shownCredits(e, sources.data(e));
            return { director: director.map((c) => c.name), cast: cast.map((c) => c.name) };
        });
    const save = async (names: string[]): Promise<boolean> => {
        await writer.flush();
        const before = entries.get(id);
        if (!before) return false;
        const after = { ...before, [ADDED[field]]: normalizeAddedCredits(names, fetchedNames(before, field, sources)) };
        const ok = (await writer.save(before, after)).ok;
        if (ok) onSaved();
        return ok;
    };
    new AddCreditModal(app, {
        field,
        staged: entry[ADDED[field]],
        pool: (query, staged) => searchCreditPool(shownByTitle(), field, query, [...fetched, ...staged]),
        onSave: save,
        phone,
    }).open();
}
