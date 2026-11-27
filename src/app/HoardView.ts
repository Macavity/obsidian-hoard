import { ItemView, type Workspace, type WorkspaceLeaf } from "obsidian";
import { renderViewTabs, type ViewTab } from "../design-system/ViewTabs";
import { t } from "../shared/i18n";
import type { LocalStore } from "../shared/storage/LocalStore";

export const HOARD_VIEW_TYPE = "hoard-view";

/** The ribbon's and the view's icon. */
export const HOARD_ICON = "tv";

/** The device key of the tab open last. */
const TAB_KEY = "tab";

/** The id of the tab open last on this device; '' when none was kept (the first tab then opens). */
export function openTabId(local: Pick<LocalStore, "get">): string {
    return local.get(TAB_KEY, (v) => (typeof v === "string" ? v : undefined)) ?? "";
}

/** The Hoard view: one tab of the workspace with a tab per owner; the tab open last reopens on this device. */
export class HoardView extends ItemView {
    private content: { destroy(): void } | null = null;

    constructor(
        leaf: WorkspaceLeaf,
        private readonly tabs: readonly ViewTab[],
        private readonly local: Pick<LocalStore, "get" | "set">,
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
        const active = openTabId(this.local);
        const keep = (id: string): void => {
            this.local.set(TAB_KEY, id).catch((error: unknown) => console.error("[Hoard] could not keep the open tab", error));
        };
        this.content = renderViewTabs(this.contentEl.createDiv({ cls: "hoard-view__content hoard-fill-column" }), this.tabs, active, keep);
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
