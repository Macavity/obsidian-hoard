import type { App } from "obsidian";
import type { AddKind, AddProvider } from "../../modules/add/exports";
import { AddWizardModal } from "../../modules/add/ui/AddWizardModal";

const TAB_KINDS: Readonly<Record<string, AddKind>> = { comics: "comic", books: "book" };

/** The kind whose section goes on top of the add dialog while `tab` is the open tab; none for the watchlist. */
export const kindOfTab = (tab: string): AddKind | undefined => (Object.hasOwn(TAB_KINDS, tab) ? TAB_KINDS[tab] : undefined);

/**
 * The one add dialog of all owners. `first` puts a kind's section on top; once something is added, the detail view
 * of the owner of its kind opens (`detailOf` is asked then, so the owners may be built after the dialog).
 */
export function addDialog(
    app: App,
    providers: readonly AddProvider[],
    detailOf: (kind: AddKind) => (id: string) => void,
    isPhone: () => boolean,
): (first?: AddKind) => void {
    return (first) => new AddWizardModal(app, providers, { ...(first ? { first } : {}), onAdded: (done) => detailOf(done.kind)(done.id) }, isPhone).open();
}
