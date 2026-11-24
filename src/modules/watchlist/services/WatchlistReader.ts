import { TFile } from "obsidian";
import type { EventRef, MetadataCache, TAbstractFile, Vault, Workspace } from "obsidian";
import { ChangeListeners } from "../../../shared/services/changeListeners";
import { DEFAULT_ROOT, VaultLayout, detectRoot } from "../../../shared/storage/VaultLayout";
import { entryFromProps } from "../domain/entryProps";
import type { WatchEntry } from "../domain/model";

/** Read access to the watchlist entries; what the UI and other services depend on. */
export interface WatchlistRead {
    list(): readonly WatchEntry[];
    get(id: string): WatchEntry | undefined;
    /** Calls `cb` once per batch of changes; the returned function removes it again. */
    onChange(cb: () => void): () => void;
}

/** Several changes within this window lead to a single notification. */
const CHANGE_BATCH_MS = 150;

type EventSource = { offref(ref: EventRef): void };

const sameEntry = (a: WatchEntry | undefined, b: WatchEntry | undefined): boolean =>
    JSON.stringify(a) === JSON.stringify(b);

/** True for a properties block with at least one key; an entry needs one. */
const hasProps = (fm: unknown): boolean => typeof fm === "object" && fm !== null && Object.keys(fm).length > 0;

/**
 * Reads and holds the entries of the type folders `Movie`, `Series` and `Anime` and follows the vault.
 * Never writes and never shows UI. The root is the folder of the base with a `hoard:` block, found at start.
 */
export class WatchlistReader implements WatchlistRead {
    private entries = new Map<string, WatchEntry>();
    private readonly listeners = new ChangeListeners();
    private refs: Array<{ source: EventSource; ref: EventRef }> = [];
    private timer: number | null = null;
    private currentLayout = new VaultLayout(DEFAULT_ROOT);

    constructor(
        private readonly vault: Pick<Vault, "getFiles" | "getMarkdownFiles" | "cachedRead" | "on" | "offref">,
        private readonly metadataCache: Pick<MetadataCache, "getFileCache" | "on" | "offref">,
        private readonly workspace: Pick<Workspace, "onLayoutReady">,
    ) {}

    /** Where the notes live; the writer builds paths from it. */
    get layout(): VaultLayout {
        return this.currentLayout;
    }

    /** Waits for the vault index, finds the root, reads every entry and starts following the vault. */
    async start(): Promise<void> {
        await new Promise<void>((resolve) => this.workspace.onLayoutReady(resolve));
        this.currentLayout = new VaultLayout((await detectRoot(this.vault)) ?? DEFAULT_ROOT);
        this.entries = this.scan();
        this.listen(this.metadataCache, this.metadataCache.on("changed", (file) => this.upsert(file)));
        this.listen(this.vault, this.vault.on("delete", (file) => this.onDelete(file)));
        this.listen(this.vault, this.vault.on("rename", (file, oldPath) => this.onRename(file, oldPath)));
    }

    /** Stops following the vault and drops a pending notification. */
    stop(): void {
        for (const { source, ref } of this.refs) source.offref(ref);
        this.refs = [];
        if (this.timer !== null) window.clearTimeout(this.timer);
        this.timer = null;
    }

    list(): readonly WatchEntry[] {
        return [...this.entries.values()];
    }

    get(id: string): WatchEntry | undefined {
        return this.entries.get(id);
    }

    onChange(cb: () => void): () => void {
        this.listeners.add(cb);
        return () => this.listeners.remove(cb);
    }

    /**
     * Echo hook for the writer: call it with the note's properties as written, inside the frontmatter callback.
     * The entry is updated now and notified once; the vault's echo of the same write then finds no difference.
     */
    noteOwnWrite(id: string, props: unknown): void {
        const c = this.currentLayout.classify(this.currentLayout.pathOf(id));
        if (c) this.put(c.id, hasProps(props) ? entryFromProps(c.id, c.type, props) : undefined);
    }

    private listen(source: EventSource, ref: EventRef): void {
        this.refs.push({ source, ref });
    }

    private scan(): Map<string, WatchEntry> {
        const map = new Map<string, WatchEntry>();
        for (const file of this.vault.getMarkdownFiles()) {
            const entry = this.read(file);
            if (entry) map.set(entry.id, entry);
        }
        return map;
    }

    /** The entry of a note; undefined outside the type folders, without properties or with unreadable YAML. */
    private read(file: TFile): WatchEntry | undefined {
        const c = this.currentLayout.classify(file.path);
        const fm = c ? this.metadataCache.getFileCache(file)?.frontmatter : undefined;
        return c && hasProps(fm) ? entryFromProps(c.id, c.type, fm) : undefined;
    }

    private upsert(file: TFile): void {
        const id = this.currentLayout.idOf(file.path);
        if (id !== undefined) this.put(id, this.read(file));
    }

    private onDelete(file: TAbstractFile): void {
        const id = file instanceof TFile ? this.currentLayout.idOf(file.path) : undefined;
        if (id !== undefined) this.put(id, undefined);
    }

    /** A rename out of the type folders acts as a delete, one into them as a create. */
    private onRename(file: TAbstractFile, oldPath: string): void {
        if (!(file instanceof TFile)) return;
        const oldId = this.currentLayout.idOf(oldPath);
        if (oldId !== undefined) this.put(oldId, undefined);
        this.upsert(file);
    }

    /** Sets or removes the entry of an id and queues a notification when it differs from what is held. */
    private put(id: string, entry: WatchEntry | undefined): void {
        if (sameEntry(this.entries.get(id), entry)) return;
        if (entry) this.entries.set(id, entry);
        else this.entries.delete(id);
        this.queue();
    }

    private queue(): void {
        if (this.timer !== null) window.clearTimeout(this.timer);
        this.timer = window.setTimeout(() => this.flush(), CHANGE_BATCH_MS);
    }

    private flush(): void {
        this.timer = null;
        this.listeners.emit();
    }
}
