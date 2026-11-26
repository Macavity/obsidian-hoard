import { t } from "./index";

/** Notes named in full; the rest are only counted. */
const NAMED = 5;

/**
 * The failed notes of a bulk run as a notice names them: the file names (last path segment of the id) of the first
 * five, then "… and N more".
 */
export function failedNotes(ids: readonly string[]): string {
    const names = ids.slice(0, NAMED).map((id) => id.slice(id.lastIndexOf("/") + 1)).join(", ");
    return ids.length > NAMED ? `${names} ${t("common.andMore", { count: ids.length - NAMED })}` : names;
}
