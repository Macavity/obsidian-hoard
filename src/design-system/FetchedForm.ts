// Step 2 of the add dialog for every owner: the one request for the picked hit, a loading line until it answers, then
// the owner's form with what the sources know. Knows no Type: the owner mounts its form from the answer.

import type { LookupResult } from "../shared/api/lookup";
import { t } from "../shared/i18n";
import type { FormHandle } from "./FormShell";

/** The answer, or null when it is not found, failed or threw; the form then starts from the hit alone. */
async function settled<D>(details: Promise<LookupResult<D>>): Promise<D | null> {
    try {
        const result = await details;
        return result.status === "found" ? result.value : null;
    } catch (e) {
        console.error("[Hoard] could not fetch the details of the title", e);
        return null;
    }
}

/**
 * Mounts step 2 into `host`. Without `details` (an entry by hand) the form starts at once with null; with it a loading
 * line shows until it settles. `inLibrary` puts a hint above the form. A form whose dialog moved on is never mounted.
 */
export function mountFetchedForm<D>(
    host: HTMLElement,
    details: Promise<LookupResult<D>> | null,
    inLibrary: boolean,
    mount: (fetched: D | null) => FormHandle,
): FormHandle {
    let form: FormHandle | null = null;
    let gone = false;
    const start = (fetched: D | null): void => {
        if (gone) return;
        host.empty();
        if (inLibrary) host.createDiv({ cls: "hoard-add-hint", text: t("add.inLibraryHint") });
        form = mount(fetched);
    };
    if (details) {
        host.createDiv({ text: t("common.loading") });
        void settled(details).then(start);
    } else {
        start(null);
    }
    return {
        destroy: () => {
            gone = true;
            form?.destroy();
            host.empty();
        },
    };
}
