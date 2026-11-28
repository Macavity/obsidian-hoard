import { TFolder, type FileManager, type Vault } from "obsidian";
import type { RootMoveFailure, RootMoveResult } from "../../modules/settings/ui/rootRow";
import { ensureFolder } from "../../shared/storage/noteWrite";
import { TYPE_FOLDERS, VaultLayout } from "../../shared/storage/VaultLayout";

/** A parent segment or a control character: no folder of this vault. */
const isInvalid = (target: string): boolean =>
    target.split("/").includes("..") || [...target].some((c) => c.charCodeAt(0) < 0x20);

const isAtOrBelow = (path: string, folder: string): boolean => path === folder || path.startsWith(folder + "/");

function refusal(vault: Pick<Vault, "getAbstractFileByPath">, from: VaultLayout, to: VaultLayout): RootMoveFailure | null {
    if (to.root === from.root) return "same";
    const existing = to.root ? vault.getAbstractFileByPath(to.root) : null;
    if (existing && !(existing instanceof TFolder)) return "target-is-file";
    if (TYPE_FOLDERS.some((t) => isAtOrBelow(to.root, from.folderFor(t)))) return "inside-type-folder";
    const taken = [...TYPE_FOLDERS.map((t) => to.folderFor(t)), to.basePath];
    if (taken.some((p) => vault.getAbstractFileByPath(p))) return "target-occupied";
    return null;
}

/**
 * Moves the type folders and the base to `target`, the base last: the root follows the base, so until the last
 * step the plugin keeps the old root. Other files in the old root stay. A failing step stops the move.
 */
export class RootMover {
    constructor(
        private readonly vault: Pick<Vault, "getAbstractFileByPath" | "createFolder">,
        private readonly fileManager: Pick<FileManager, "renameFile">,
        private readonly layout: () => VaultLayout,
        /** Writes pending edits, so none is left behind at the old path. */
        private readonly flush: () => Promise<void>,
        /** Without a base: creates it at `root`, which becomes the root. */
        private readonly createBaseAt: (root: string) => Promise<void>,
        /** Finds the root again from the base files. */
        private readonly relocate: () => Promise<void>,
    ) {}

    async move(target: string): Promise<RootMoveResult> {
        const fail = (reason: RootMoveFailure, moved: string[] = []): RootMoveResult => ({ ok: false, reason, moved });
        if (isInvalid(target)) return fail("invalid");
        const from = this.layout();
        const to = new VaultLayout(target);
        const refused = refusal(this.vault, from, to);
        if (refused) return fail(refused);

        const moved: string[] = [];
        try {
            await this.flush();
            const base = this.vault.getAbstractFileByPath(from.basePath);
            if (!base) await this.createBaseAt(to.root);
            await ensureFolder(this.vault, to.root);
            for (const type of TYPE_FOLDERS) {
                const folder = this.vault.getAbstractFileByPath(from.folderFor(type));
                if (!folder) continue;
                const path = folder.path;
                await this.fileManager.renameFile(folder, to.folderFor(type));
                moved.push(path);
            }
            if (base) await this.fileManager.renameFile(base, to.basePath);
            else if (!this.vault.getAbstractFileByPath(to.basePath)) return fail("failed", moved);
            await this.relocate();
        } catch (e) {
            console.error("[Hoard] could not move the root folder", e);
            return fail("failed", moved);
        }
        return { ok: true, root: this.layout().root };
    }
}
