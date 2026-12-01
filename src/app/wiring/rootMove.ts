import { TFolder, type App, type FileManager, type TAbstractFile, type Vault } from "obsidian";
import { confirmAction } from "../../design-system/ConfirmModal";
import type { RootActions } from "../../modules/settings/ui/rootRow";
import { t } from "../../shared/i18n";
import { ensureFolder } from "../../shared/storage/noteWrite";
import { TYPE_FOLDERS, VaultLayout } from "../../shared/storage/VaultLayout";
import { showRootMoveResult } from "../notices";

/** Why a move of the root folder did not happen, or stopped. */
export type RootMoveFailure =
    | "invalid" | "same" | "case-only" | "inside-type-folder" | "target-occupied" | "target-is-file" | "other-base" | "failed";

/** The outcome of a move; `moved` names the folders that already went before a move stopped. */
export type RootMoveResult = { ok: true; root: string } | { ok: false; reason: RootMoveFailure; moved: string[] };

/**
 * No folder Hoard can live in: a control character, or, after normalizing (`\\` is a separator too), a parent
 * segment or a hidden folder (the config dir among them), which the vault index does not see.
 */
function isInvalid(target: string, to: VaultLayout): boolean {
    if ([...target].some((c) => c.charCodeAt(0) < 0x20)) return true;
    return to.root.split("/").some((segment) => segment === ".." || segment.startsWith("."));
}

const lower = (path: string): string => path.toLowerCase();
const isAtOrBelow = (path: string, folder: string): boolean => lower(path) === lower(folder) || lower(path).startsWith(lower(folder) + "/");

type FolderLookup = Pick<Vault, "getAbstractFileByPath" | "getAllLoadedFiles">;

/** The file or folder at `path`, ignoring case: on macOS and Windows `library` and `Library` are one folder. */
function lookup(vault: FolderLookup, path: string): TAbstractFile | null {
    return vault.getAbstractFileByPath(path) ?? vault.getAllLoadedFiles().find((f) => lower(f.path) === lower(path)) ?? null;
}

function refusal(vault: FolderLookup, from: VaultLayout, to: VaultLayout): RootMoveFailure | null {
    if (to.root === from.root) return "same";
    if (lower(to.root) === lower(from.root)) return "case-only";
    const existing = to.root ? lookup(vault, to.root) : null;
    if (existing && !(existing instanceof TFolder)) return "target-is-file";
    if (TYPE_FOLDERS.some((t) => isAtOrBelow(to.root, from.folderFor(t)))) return "inside-type-folder";
    // a new base there would be Hoard.base, so that name is taken too
    const taken = [...TYPE_FOLDERS.map((t) => to.folderFor(t)), to.basePath, new VaultLayout(to.root).basePath];
    if (taken.some((p) => lookup(vault, p))) return "target-occupied";
    return null;
}

/**
 * Moves the type folders and the base to `target`, the base last: the root follows the base, so until the last
 * step the plugin keeps the old root. Other files in the old root stay. A failing step stops the move.
 */
export class RootMover {
    constructor(
        private readonly vault: Pick<Vault, "getAbstractFileByPath" | "getAllLoadedFiles" | "createFolder">,
        private readonly fileManager: Pick<FileManager, "renameFile">,
        private readonly layout: () => VaultLayout,
        /** Writes pending edits, so none is left behind at the old path. */
        private readonly flush: () => Promise<void>,
        /** Without a base: creates it at `root`, which becomes the root. */
        private readonly createBaseAt: (root: string) => Promise<void>,
        /** Finds the root again from the base files. */
        private readonly relocate: () => Promise<void>,
    ) {}

    /** Why `target` cannot take the root; null when it can. Changes nothing. */
    check(target: string): RootMoveFailure | null {
        const to = new VaultLayout(target, this.layout().baseName);
        if (isInvalid(target, to)) return "invalid";
        return refusal(this.vault, this.layout(), to);
    }

    async move(target: string): Promise<RootMoveResult> {
        const fail = (reason: RootMoveFailure, moved: string[] = []): RootMoveResult => ({ ok: false, reason, moved });
        const refused = this.check(target);
        if (refused) return fail(refused);
        const from = this.layout();
        const to = new VaultLayout(target, from.baseName);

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
            // without a base, createBaseAt made the target the root with a new Hoard.base, whatever the old one was called
            if (base) {
                await this.fileManager.renameFile(base, to.basePath);
                moved.push(from.basePath);
            } else if (!this.vault.getAbstractFileByPath(this.layout().basePath)) return fail("failed", moved);
            await this.relocate();
        } catch (e) {
            console.error("[Hoard] could not move the root folder", e);
            return fail("failed", moved);
        }
        // another hoard base that sorts first takes the root: everything moved, but the root is elsewhere
        if (this.layout().root !== to.root) return fail("other-base", moved);
        return { ok: true, root: to.root };
    }
}

/** How a root is shown: the vault root as `/`. */
const shownRoot = (root: string): string => root || "/";

/**
 * The settings row's actions: a target that cannot take the root is reported at once; otherwise the user confirms
 * the move with the number of entries, and the result is shown.
 */
export function rootActions(app: App, mover: RootMover, layout: () => VaultLayout, entryCount: () => number): RootActions {
    return {
        root: () => layout().root,
        move: async (target) => {
            const refused = mover.check(target);
            if (refused) {
                showRootMoveResult({ ok: false, reason: refused, moved: [] });
                return;
            }
            const yes = await confirmAction(app, {
                title: t("settings.root.confirmTitle"),
                body: t("settings.root.confirm", {
                    count: entryCount(), base: layout().baseName, from: shownRoot(layout().root), to: shownRoot(new VaultLayout(target).root),
                }),
                confirmLabel: t("settings.root.button"),
            });
            if (!yes) return;
            showRootMoveResult(await mover.move(target));
        },
    };
}
