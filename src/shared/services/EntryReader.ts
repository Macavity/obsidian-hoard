import { TFile } from "obsidian";
import type { EventRef, MetadataCache, TAbstractFile, Vault } from "obsidian";
import { ChangeListeners } from "./changeListeners";
import type { TypeFolder, VaultLayout } from "../storage/VaultLayout";

/** Read access to the entries of one owner; what the UI and other services depend on. */
export interface EntryRead<E> {
    list(): readonly E[];
    get(id: string): E | undefined;
    /** Calls `cb` once per batch of changes; the returned function removes it again. */
    onChange(cb: () => void): () => void;
}

/** Several changes within this window lead to a single notification. */
const CHANGE_BATCH_MS = 150;

type EventSource = { offref(ref: EventRef): void };

export type ReaderVault = Pick<Vault, "getMarkdownFiles" | "on" | "offref">;
export type ReaderCache = Pick<MetadataCache, "getFileCache" | "on" | "offref">;

/** Turns a note's properties into the owner's entry; `type` is the folder the note lies in. */
export type FromProps<E, T extends TypeFolder> = (id: string, type: T, props: unknown) => E;

const sameEntry = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** True for a properties block with at least one key; an entry needs one. */
const hasProps = (fm: unknown): boolean => typeof fm === "object" && fm !== null && Object.keys(fm).length > 0;

/**
 * Reads and holds the entries of an owner's type folders and follows the vault. Never writes and never shows UI.
 * The root comes from `layout`, which the settings wiring owns; `folders` and `fromProps` come from the owner.
 */
export class EntryReader<E extends { id: string }, T extends TypeFolder> implements EntryRead<E> {
    private entries = new Map<string, E>();
    private readonly listeners = new ChangeListeners();
    private refs: Array<{ source: EventSource; ref: EventRef }> = [];
    private timer: number | null = null;

    constructor(
        private readonly vault: ReaderVault,
        private readonly metadataCache: ReaderCache,
        private readonly layout: () => VaultLayout,
        private readonly folders: readonly T[],
        private readonly fromProps: FromProps<E, T>,
    ) {}

    /** Reads every entry and starts following the vault; call once the vault index is ready. */
    start(): void {
        this.entries = this.scan();
        this.listen(this.metadataCache, this.metadataCache.on("changed", (file) => this.upsert(file)));
        this.listen(this.vault, this.vault.on("delete", (file) => this.onDelete(file)));
        this.listen(this.vault, this.vault.on("rename", (file, oldPath) => this.onRename(file, oldPath)));
    }

    /** Reads every entry again, e.g. after the root moved to a synced base, and notifies once. */
    rescan(): void {
        this.entries = this.scan();
        this.queue();
    }

    /** Stops following the vault and drops a pending notification. */
    stop(): void {
        for (const { source, ref } of this.refs) source.offref(ref);
        this.refs = [];
        if (this.timer !== null) window.clearTimeout(this.timer);
        this.timer = null;
    }

    list(): readonly E[] {
        return [...this.entries.values()];
    }

    get(id: string): E | undefined {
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
        const c = this.layout().classify(this.layout().pathOf(id), this.folders);
        if (c) this.put(c.id, hasProps(props) ? this.fromProps(c.id, c.type, props) : undefined);
    }

    private listen(source: EventSource, ref: EventRef): void {
        this.refs.push({ source, ref });
    }

    private scan(): Map<string, E> {
        const map = new Map<string, E>();
        for (const file of this.vault.getMarkdownFiles()) {
            const entry = this.read(file);
            if (entry) map.set(entry.id, entry);
        }
        return map;
    }

    /** The entry of a note; undefined outside the type folders, without properties or with unreadable YAML. */
    private read(file: TFile): E | undefined {
        const c = this.layout().classify(file.path, this.folders);
        const fm = c ? this.metadataCache.getFileCache(file)?.frontmatter : undefined;
        return c && hasProps(fm) ? this.fromProps(c.id, c.type, fm) : undefined;
    }

    private upsert(file: TFile): void {
        const id = this.layout().idOf(file.path, this.folders);
        if (id !== undefined) this.put(id, this.read(file));
    }

    private onDelete(file: TAbstractFile): void {
        const id = file instanceof TFile ? this.layout().idOf(file.path, this.folders) : undefined;
        if (id !== undefined) this.put(id, undefined);
    }

    /** A rename out of the type folders acts as a delete, one into them as a create. */
    private onRename(file: TAbstractFile, oldPath: string): void {
        if (!(file instanceof TFile)) return;
        const oldId = this.layout().idOf(oldPath, this.folders);
        if (oldId !== undefined) this.put(oldId, undefined);
        this.upsert(file);
    }

    /** Sets or removes the entry of an id and queues a notification when it differs from what is held. */
    private put(id: string, entry: E | undefined): void {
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
