import { TFile } from "obsidian";
import type { EventRef, FileManager, TAbstractFile, Vault } from "obsidian";
import { toIsoDate } from "../domain/date";
import type { EntryBase } from "../domain/entry";
import { safeName } from "../domain/safeName";
import { changedKeys } from "../util/changedKeys";
import { extractNotes, replaceNotesSection } from "./noteBody";
import { ensureFolder, freeNotePath, noteFile, parentOf, trashNote, updateFrontMatter } from "./noteWrite";
import type { Fm, Notify, YamlIO } from "./storageTypes";
import type { TypeFolder, VaultLayout } from "./VaultLayout";

/**
 * What a save did: `id` is the entry's id afterwards; `ok` is false when nothing was written because the note was
 * gone or could not be updated (the writer has reported it). An edit that changes nothing is `ok`.
 */
export interface SaveResult {
    id: string;
    ok: boolean;
}

/**
 * How a write reports a failure. In a bulk run (`bulk`) it shows no notice of its own and only returns the failure
 * as not `ok`: the run counts and names it in one notice, so many broken notes do not flood the screen.
 */
export interface WriteOptions {
    bulk?: boolean;
}

/** Write access to the notes of one owner; every write changes only what the edit changed. */
export interface EntryWrite<E> {
    /**
     * Creates the note of a new entry in its type folder; returns its id (` 2`, ` 3` … when the name is taken), or
     * null when the note could not be created (reported, nothing left behind).
     */
    create(entry: E): Promise<string | null>;
    /**
     * Writes the properties that differ between `before` (the state the edit started from) and `after`, stamps
     * `Date Modified` (and the owner's use stamps), and moves the note when name or folder changed. On success, the
     * next edit of the same copy starts from `after` with the returned id, so nothing is sent twice.
     */
    save(before: E, after: E, opts?: WriteOptions): Promise<SaveResult>;
    /** Like `save`, without the stamps: for writes the sources make, which are not the user's edits. */
    saveQuiet(before: E, after: E): Promise<SaveResult>;
    /**
     * Writes every own property of the note again from what the reader makes of it, the derived ones for Bases
     * included, in one pass and without the `Date Modified` stamp. Values the reader could not read, foreign
     * properties and the text stay as they are. Not `ok` when the entry or its note is gone; never creates a note.
     */
    rewrite(id: string, opts?: WriteOptions): Promise<SaveResult>;
    /** Replaces the text of the `## Notes` section; nothing when it already holds `text`. */
    setNotes(id: string, text: string): Promise<void>;
    readNotes(id: string): Promise<string>;
    /** Moves the note to the trash. */
    remove(id: string): Promise<void>;
    /** Like `save`, but waits for a short pause first, so quick progress clicks end up as one write. */
    queueSave(before: E, after: E): void;
    /** Writes what `queueSave` holds now and waits for writes already running (view closed, plugin unloaded). */
    flush(): Promise<void>;
    /** True when another entry has the same name, ignoring case. */
    nameTaken(name: string, exceptId?: string): boolean;
}

/** What the writer needs to know about an owner's notes; the generic writer knows no Type and no property name. */
export interface EntryWriterSpec<E> {
    /** The owner's type folders; a note renamed out of them is no longer followed. */
    folders: readonly TypeFolder[];
    /** The folder a note of the entry lies in. */
    folderOf(entry: E): TypeFolder;
    /** The note properties of an entry, in the order of a new note. */
    toProps(entry: E, today: string): Fm;
    /** The property that holds `dateModified`; `setNotes` stamps it. */
    dateModifiedProp: string;
    /** Applied to `after` before a stamped save: `Date Modified` and the owner's use stamps. */
    stamp(before: E, after: E, now: Date): E;
    /** The value a changed property gets in the note; by default the new value. Lets an owner patch a list field by field. */
    patchProp?(key: string, current: unknown, next: unknown, before: E, after: E): unknown;
    /** Properties a save of `after` never touches, though they changed: they stay in the note, unread. */
    keptProps?(after: E): readonly string[];
    /** Writes every own property of the note again from what the reader makes of it, in place on `raw` (see `rewrite`). */
    rewriteProps(raw: Fm, entry: E, today: string): void;
}

/** The entries the writer reads names from and hands every own write to. */
export interface WriterEntries<E> {
    list(): readonly E[];
    get(id: string): E | undefined;
    noteOwnWrite(id: string, props: unknown): void;
}

/** Quiet period after the last progress click before the note is written. */
const QUEUED_SAVE_DELAY_MS = 500;

/** A queued or running write; `origin` is the reader's state the edits were made on, when `before` is newer. */
type Pending<E> = { before: E; after: E; origin?: E };

export type WriterVault = Pick<Vault, "getAbstractFileByPath" | "createFolder" | "create" | "read" | "cachedRead" | "process" | "on" | "offref">;

export type WriterFileManager = Pick<FileManager, "processFrontMatter" | "renameFile" | "trashFile">;

/**
 * Writes the notes of an owner's entries. Never shows UI: problems go out as notice codes through `notify`.
 * Every own write is handed to the reader's echo hook inside the write, so the vault's echo changes nothing.
 */
export class EntryWriter<E extends EntryBase> implements EntryWrite<E> {
    private readonly pending = new Map<string, Pending<E>>();
    /** The queued write running or waiting per id; a click on the state it started from builds on what it writes. */
    private readonly inFlight = new Map<string, Pending<E>>();
    /** Every write waits for the one before, so each starts from the note the one before left. */
    private chain: Promise<unknown> = Promise.resolve();
    private timer: number | null = null;
    private renameRef: EventRef | null = null;

    constructor(
        private readonly vault: WriterVault,
        private readonly fileManager: WriterFileManager,
        private readonly layout: () => VaultLayout,
        private readonly entries: WriterEntries<E>,
        private readonly spec: EntryWriterSpec<E>,
        private readonly yaml: Pick<YamlIO, "stringify">,
        private readonly notify: Notify,
        /** Creates the base file on the first real write; idempotent. */
        private readonly ensureBase: () => Promise<void>,
        private readonly now: () => Date = () => new Date(),
    ) {}

    /** Follows notes with a queued edit that are renamed in the vault. */
    start(): void {
        this.renameRef = this.vault.on("rename", (file, oldPath) => this.followRename(file, oldPath));
    }

    stop(): void {
        if (this.renameRef) this.vault.offref(this.renameRef);
        this.renameRef = null;
        this.clearTimer();
    }

    async create(entry: E): Promise<string | null> {
        const path = freeNotePath(this.vault, this.pathFor(entry));
        await ensureFolder(this.vault, parentOf(path));
        const id = this.layout().idFromPath(path);
        const props = this.spec.toProps({ ...entry, id }, toIsoDate(this.now()));
        // index first, so the create event finds nothing new
        this.entries.noteOwnWrite(id, props);
        try {
            await this.vault.create(path, `---\n${this.yaml.stringify(props)}---\n\n## Notes\n\n\n`);
        } catch (e) {
            console.error("[Hoard] could not create the note", e);
            this.entries.noteOwnWrite(id, {});
            this.notify("create-failed", entry.name);
            return null;
        }
        await this.baseReady();
        return id;
    }

    save(before: E, after: E, opts?: WriteOptions): Promise<SaveResult> {
        return this.saveNow(before, after, true, this.reporter(opts));
    }

    saveQuiet(before: E, after: E): Promise<SaveResult> {
        return this.saveNow(before, after, false, this.notify);
    }

    /** Where a write's failure goes: the notice channel, or nowhere in a bulk run, which reports it itself. */
    private reporter(opts: WriteOptions | undefined): Notify {
        return opts?.bulk ? () => undefined : this.notify;
    }

    /** A queued edit of the same entry goes out with this one, from the state it started at. */
    private saveNow(before: E, after: E, stamp: boolean, notify: Notify): Promise<SaveResult> {
        const held = this.pending.get(before.id);
        this.pending.delete(before.id);
        return this.serial({ before: held?.before ?? before, after }, false, stamp, notify);
    }

    rewrite(id: string, opts?: WriteOptions): Promise<SaveResult> {
        const notify = this.reporter(opts);
        const run = this.chain.then(() => this.rewriteNow(id, notify));
        this.chain = run.catch(() => undefined);
        return run;
    }

    /** A missing note is not reported here: the caller counts it as failed. */
    private async rewriteNow(id: string, notify: Notify): Promise<SaveResult> {
        const entry = this.entries.get(id);
        const file = noteFile(this.vault, this.layout().pathOf(id));
        if (!entry || !file) return { id, ok: false };
        const today = toIsoDate(this.now());
        const ok = await updateFrontMatter(this.fileManager, file, notify, (raw) => {
            this.spec.rewriteProps(raw, entry, today);
            this.entries.noteOwnWrite(id, { ...raw });
        });
        if (ok) await this.baseReady();
        return { id, ok };
    }

    async setNotes(id: string, text: string): Promise<void> {
        const file = this.fileOf(id);
        if (!file) return;
        if ((extractNotes(await this.vault.read(file)) ?? "") === text) return;
        const stamp = this.now().toISOString();
        const ok = await updateFrontMatter(this.fileManager, file, this.notify, (raw) => {
            raw[this.spec.dateModifiedProp] = stamp;
            this.entries.noteOwnWrite(id, { ...raw });
        });
        if (!ok) return;
        await this.vault.process(file, (content) => replaceNotesSection(content, text));
        await this.baseReady();
    }

    async readNotes(id: string): Promise<string> {
        const file = noteFile(this.vault, this.layout().pathOf(id));
        return file ? (extractNotes(await this.vault.cachedRead(file)) ?? "") : "";
    }

    async remove(id: string): Promise<void> {
        this.pending.delete(id);
        await trashNote(this.vault, this.fileManager, this.layout().pathOf(id));
        this.entries.noteOwnWrite(id, {});
    }

    queueSave(before: E, after: E): void {
        const held = this.pending.get(before.id) ?? this.buildingOn(before);
        this.pending.set(before.id, { ...held, after });
        this.clearTimer();
        this.timer = window.setTimeout(() => {
            this.timer = null;
            this.flush().catch((e: unknown) => console.error("[Hoard] could not write queued edits", e));
        }, QUEUED_SAVE_DELAY_MS);
    }

    async flush(): Promise<void> {
        this.clearTimer();
        const queued = [...this.pending.values()];
        this.pending.clear();
        for (const edit of queued) await this.serial(edit, true);
        await this.chain;
    }

    nameTaken(name: string, exceptId?: string): boolean {
        const wanted = name.toLowerCase();
        return this.entries.list().some((e) => e.id !== exceptId && e.name.toLowerCase() === wanted);
    }

    private clearTimer(): void {
        if (this.timer !== null) window.clearTimeout(this.timer);
        this.timer = null;
    }

    /** The note path of an entry by its folder and name, before a free name is picked. */
    private pathFor(entry: E): string {
        return this.layout().pathOf(`${this.spec.folderOf(entry)}/${safeName(entry.name)}`);
    }

    /**
     * Where a new queued edit starts: from what the running write of the same entry writes, when the reader still
     * shows the state that write started from (the click was made on the written state); else from `before`.
     */
    private buildingOn(before: E): Pending<E> {
        const flight = this.inFlight.get(before.id);
        const origin = flight?.origin ?? flight?.before;
        if (!flight || (flight.before !== before && origin !== before)) return { before, after: before };
        return { before: flight.after, after: flight.after, origin };
    }

    /**
     * Queues a write behind the running ones. A queued edit (`buildable`) stays marked until it is done, so the next
     * click builds on it; a plain save is not, since a click is never made on its result.
     */
    private serial(edit: Pending<E>, buildable: boolean, stamp = true, notify: Notify = this.notify): Promise<SaveResult> {
        const id = edit.before.id;
        if (buildable) this.inFlight.set(id, edit);
        else this.inFlight.delete(id);
        const run = this.chain.then(() => this.write(edit.before, edit.after, stamp, notify)).finally(() => {
            if (this.inFlight.get(id) === edit) this.inFlight.delete(id);
        });
        this.chain = run.catch(() => undefined);
        return run;
    }

    /** The note of an id; reports a lost edit when it is gone. */
    private fileOf(id: string, notify: Notify = this.notify): TFile | null {
        const file = noteFile(this.vault, this.layout().pathOf(id));
        if (!file) notify("edit-lost", id);
        return file;
    }

    /** The changed keys between two prop sets, without those the owner keeps for `after`. */
    private changed(from: Fm, to: Fm, after: E): string[] {
        const kept = this.spec.keptProps?.(after) ?? [];
        return changedKeys(from, to).filter((k) => !kept.includes(k));
    }

    /** Sets the changed keys the new properties have and removes the ones they lack, patched as the owner says. */
    private apply(raw: Fm, keys: readonly string[], to: Fm, before: E, after: E): void {
        for (const key of keys) {
            if (!(key in to)) delete raw[key];
            else raw[key] = this.spec.patchProp ? this.spec.patchProp(key, raw[key], to[key], before, after) : to[key];
        }
    }

    private async write(before: E, after: E, stamp: boolean, notify: Notify): Promise<SaveResult> {
        const file = this.fileOf(before.id, notify);
        if (!file) return { id: before.id, ok: false };
        const now = this.now();
        const today = toIsoDate(now);
        const unstamped = this.spec.toProps({ ...after, dateModified: before.dateModified }, today);
        const changed = this.changed(this.spec.toProps(before, today), unstamped, after);
        if (changed.length === 0) return { id: before.id, ok: true };
        const to = stamp ? this.spec.toProps(this.spec.stamp(before, after, now), today) : unstamped;
        // the stamps go after the edit's own keys, so a property they add comes last in the note
        const keys = stamp ? [...new Set([...changed, ...this.changed(unstamped, to, after)])] : changed;
        let written: Fm = {};
        const ok = await updateFrontMatter(this.fileManager, file, notify, (raw) => {
            this.apply(raw, keys, to, before, after);
            written = { ...raw };
            this.entries.noteOwnWrite(before.id, written);
        });
        if (!ok) return { id: before.id, ok: false };
        await this.baseReady();
        return { id: await this.moveIfRenamed(file, before, after, written, notify), ok: true };
    }

    /** Moves the note to the path of its new name or folder; a taken target keeps the old name and is reported. */
    private async moveIfRenamed(file: TFile, before: E, after: E, props: Fm, notify: Notify): Promise<string> {
        if (after.name === before.name && this.spec.folderOf(after) === this.spec.folderOf(before)) return before.id;
        const target = this.pathFor(after);
        if (target === file.path) return before.id;
        if (this.vault.getAbstractFileByPath(target)) {
            notify("target-exists", target);
            return before.id;
        }
        await ensureFolder(this.vault, parentOf(target));
        await this.fileManager.renameFile(file, target);
        const id = this.layout().idFromPath(target);
        this.entries.noteOwnWrite(before.id, {});
        this.entries.noteOwnWrite(id, props);
        return id;
    }

    /** A queued edit follows its note when the vault renames it; moved out of the type folders, it stays and is lost on flush. */
    private followRename(file: TAbstractFile, oldPath: string): void {
        const from = this.layout().idOf(oldPath, this.spec.folders);
        const held = from === undefined ? undefined : this.pending.get(from);
        const to = file instanceof TFile ? this.layout().idOf(file.path, this.spec.folders) : undefined;
        if (from === undefined || !held || to === undefined || to === from) return;
        this.pending.delete(from);
        this.pending.set(to, { before: { ...held.before, id: to }, after: { ...held.after, id: to } });
    }

    /** The base file follows the first real write; a failure there must not fail the note write. */
    private async baseReady(): Promise<void> {
        try {
            await this.ensureBase();
        } catch (e) {
            console.error("[Hoard] could not create the base file", e);
        }
    }
}
