import { AbstractInputSuggest, type App, type TFolder } from "obsidian";

const shown = (folder: TFolder): string => folder.path || "/";

/** Suggests the vault's folders below a text input; picking one fills the input as if typed. */
export class FolderSuggest extends AbstractInputSuggest<TFolder> {
    constructor(private readonly host: App, private readonly input: HTMLInputElement) {
        super(host, input);
    }

    getSuggestions(query: string): TFolder[] {
        const q = query.trim().toLowerCase();
        return this.host.vault.getAllFolders(true).filter((f) => shown(f).toLowerCase().includes(q));
    }

    renderSuggestion(folder: TFolder, el: HTMLElement): void {
        el.setText(shown(folder));
    }

    override selectSuggestion(folder: TFolder): void {
        this.setValue(shown(folder));
        this.input.dispatchEvent(new Event("input"));
        this.close();
    }
}
