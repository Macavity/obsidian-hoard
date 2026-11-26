import { ItemView, type Workspace, type WorkspaceLeaf } from "obsidian";
import { t } from "../shared/i18n";

export const HOARD_VIEW_TYPE = "hoard-view";

/** The ribbon's and the view's icon. */
export const HOARD_ICON = "tv";

/** What the view shows; built on open, destroyed on close. */
export interface ViewContent {
    destroy(): void;
}

/** The Hoard view: one tab of the workspace that hosts the watchlist. */
export class HoardView extends ItemView {
    private content: ViewContent | null = null;

    constructor(
        leaf: WorkspaceLeaf,
        private readonly mount: (host: HTMLElement) => ViewContent,
    ) {
        super(leaf);
    }

    getViewType(): string {
        return HOARD_VIEW_TYPE;
    }

    getDisplayText(): string {
        return t("app.viewTitle");
    }

    override getIcon(): string {
        return HOARD_ICON;
    }

    override onOpen(): Promise<void> {
        this.content?.destroy();
        this.contentEl.empty();
        this.contentEl.addClass("hoard-view");
        this.content = this.mount(this.contentEl.createDiv({ cls: "hoard-view__content hoard-fill-column" }));
        return Promise.resolve();
    }

    override onClose(): Promise<void> {
        this.content?.destroy();
        this.content = null;
        this.contentEl.empty();
        return Promise.resolve();
    }
}

/** Brings the open Hoard view to the front, or opens it in a new tab: there is never a second one. */
export async function openHoardView(workspace: Pick<Workspace, "getLeavesOfType" | "getLeaf" | "revealLeaf">): Promise<void> {
    const existing = workspace.getLeavesOfType(HOARD_VIEW_TYPE)[0];
    if (existing) {
        await workspace.revealLeaf(existing);
        return;
    }
    const leaf = workspace.getLeaf("tab");
    await leaf.setViewState({ type: HOARD_VIEW_TYPE, active: true });
    await workspace.revealLeaf(leaf);
}
