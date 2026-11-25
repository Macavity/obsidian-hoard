import { TFile } from "obsidian";
import type { EventRef, FileManager, TAbstractFile, Vault } from "obsidian";
import { toIsoDate } from "../../../shared/domain/date";
import { safeName } from "../../../shared/domain/safeName";
import { extractNotes, replaceNotesSection } from "../../../shared/storage/noteBody";
import { ensureFolder, freeNotePath, noteFile, parentOf, trashNote, updateFrontMatter } from "../../../shared/storage/noteWrite";
import type { Fm, Notify, YamlIO } from "../../../shared/storage/storageTypes";
import type { VaultLayout } from "../../../shared/storage/VaultLayout";
import { changedKeys } from "../../../shared/util/changedKeys";
import { PROPS, entryToProps } from "../domain/entryProps";
import type { Season, WatchEntry } from "../domain/model";
import { patchSeasons } from "../domain/seasonsPatch";
import type { WatchlistReader } from "./WatchlistReader";

/** Write access to the watchlist notes; every write changes only what the edit changed. */
export interface WatchlistWrite {
    /** Creates the note of a new entry in its type folder; returns its id (` 2`, ` 3` … when the name is taken). */
    create(entry: WatchEntry): Promise<string>;
    /**
     * Writes the properties that differ between `before` (the state the edit started from) and `after`, stamps
     * `Date Modified`, and moves the note when name or type changed. Returns the id the entry has afterwards.
     * The next edit of the same copy starts from `after` with that id, so nothing is sent twice.
     */
    save(before: WatchEntry, after: WatchEntry): Promise<string>;
    /** Replaces the text of the `## Notes` section; nothing when it already holds `text`. */
    setNotes(id: string, text: string): Promise<void>;
    readNotes(id: string): Promise<string>;
    /** Moves the note to the trash. */
    remove(id: string): Promise<void>;
    /** Like `save`, but waits for a short pause first, so quick episode clicks end up as one write. */
    queueSave(before: WatchEntry, after: WatchEntry): void;
    /** Writes what `queueSave` holds now (view closed, plugin unloaded). */
    flush(): Promise<void>;
    /** True when another entry has the same name, ignoring case. */
    nameTaken(name: string, exceptId?: string): boolean;
}

/** Quiet period after the last episode click before the note is written. */
const EPISODE_SAVE_DELAY_MS = 500;

type Pending = { before: WatchEntry; after: WatchEntry };

export type WriterVault = Pick<Vault, "getAbstractFileByPath" | "createFolder" | "create" | "read" | "cachedRead" | "process" | "on" | "offref">;

/** Sets the changed keys the new properties have and removes the ones they lack; `Seasons` is patched field by field. */
function applyChanges(raw: Fm, keys: readonly string[], to: Fm, before: readonly Season[], after: readonly Season[]): void {
    for (const key of keys) {
        if (!(key in to)) delete raw[key];
        else raw[key] = key === PROPS.seasons ? patchSeasons(raw[key], before, after) : to[key];
    }
}

/** A film's save never touches `Seasons`: a series that becomes a film keeps them in the note, unread. */
const filmKeepsSeasons = (after: WatchEntry, keys: string[]): string[] => (after.type === "Movie" ? keys.filter((k) => k !== PROPS.seasons) : keys);

/**
 * Writes the notes of the watchlist entries. Never shows UI: problems go out as notice codes through `notify`.
 * Every own write is handed to the reader's echo hook inside the write, so the vault's echo changes nothing.
 */
export class WatchlistWriter implements WatchlistWrite {
    private readonly pending = new Map<string, Pending>();
    private timer: number | null = null;
    private renameRef: EventRef | null = null;

    constructor(
        private readonly vault: WriterVault,
        private readonly fileManager: Pick<FileManager, "processFrontMatter" | "renameFile" | "trashFile">,
        private readonly layout: () => VaultLayout,
        private readonly entries: Pick<WatchlistReader, "list" | "noteOwnWrite">,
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

    async create(entry: WatchEntry): Promise<string> {
        const path = freeNotePath(this.vault, this.layout().pathOf(`${entry.type}/${safeName(entry.name)}`));
        await ensureFolder(this.vault, parentOf(path));
        const id = this.layout().idFromPath(path);
        const props = entryToProps({ ...entry, id }, toIsoDate(this.now()));
        // index first, so the create event finds nothing new
        this.entries.noteOwnWrite(id, props);
        try {
            await this.vault.create(path, `---\n${this.yaml.stringify(props)}---\n\n## Notes\n\n\n`);
        } catch (e) {
            this.entries.noteOwnWrite(id, {});
            throw e;
        }
        await this.baseReady();
        return id;
    }

    save(before: WatchEntry, after: WatchEntry): Promise<string> {
        // a queued edit of the same entry goes out with this one, from the state it started at
        const held = this.pending.get(before.id);
        this.pending.delete(before.id);
        return this.write(held?.before ?? before, after);
    }

    async setNotes(id: string, text: string): Promise<void> {
        const file = this.fileOf(id);
        if (!file) return;
        if ((extractNotes(await this.vault.read(file)) ?? "") === text) return;
        const stamp = this.now().toISOString();
        const ok = await updateFrontMatter(this.fileManager, file, this.notify, (raw) => {
            raw[PROPS.dateModified] = stamp;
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

    queueSave(before: WatchEntry, after: WatchEntry): void {
        const held = this.pending.get(before.id);
        this.pending.set(before.id, { before: held?.before ?? before, after });
        this.clearTimer();
        this.timer = window.setTimeout(() => {
            this.timer = null;
            this.flush().catch((e: unknown) => console.error("[Hoard] could not write queued edits", e));
        }, EPISODE_SAVE_DELAY_MS);
    }

    async flush(): Promise<void> {
        this.clearTimer();
        const queued = [...this.pending.values()];
        this.pending.clear();
        for (const { before, after } of queued) await this.write(before, after);
    }

    nameTaken(name: string, exceptId?: string): boolean {
        const wanted = name.toLowerCase();
        return this.entries.list().some((e) => e.id !== exceptId && e.name.toLowerCase() === wanted);
    }

    private clearTimer(): void {
        if (this.timer !== null) window.clearTimeout(this.timer);
        this.timer = null;
    }

    /** The note of an id; reports a lost edit when it is gone. */
    private fileOf(id: string): TFile | null {
        const file = noteFile(this.vault, this.layout().pathOf(id));
        if (!file) this.notify("edit-lost", id);
        return file;
    }

    private async write(before: WatchEntry, after: WatchEntry): Promise<string> {
        const file = this.fileOf(before.id);
        if (!file) return before.id;
        const now = this.now();
        const today = toIsoDate(now);
        const changed = filmKeepsSeasons(after, changedKeys(entryToProps(before, today), entryToProps({ ...after, dateModified: before.dateModified }, today)));
        if (changed.length === 0) return before.id;
        const to = entryToProps({ ...after, dateModified: now.toISOString() }, today);
        let written: Fm = {};
        const ok = await updateFrontMatter(this.fileManager, file, this.notify, (raw) => {
            applyChanges(raw, [...changed, PROPS.dateModified], to, before.seasons, after.seasons);
            written = { ...raw };
            this.entries.noteOwnWrite(before.id, written);
        });
        if (!ok) return before.id;
        await this.baseReady();
        return this.moveIfRenamed(file, before, after, written);
    }

    /** Moves the note to the path of its new name or type; a taken target keeps the old name and is reported. */
    private async moveIfRenamed(file: TFile, before: WatchEntry, after: WatchEntry, props: Fm): Promise<string> {
        if (after.name === before.name && after.type === before.type) return before.id;
        const target = this.layout().pathOf(`${after.type}/${safeName(after.name)}`);
        if (target === file.path) return before.id;
        if (this.vault.getAbstractFileByPath(target)) {
            this.notify("target-exists", target);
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
        const from = this.layout().idOf(oldPath);
        const held = from === undefined ? undefined : this.pending.get(from);
        const to = file instanceof TFile ? this.layout().idOf(file.path) : undefined;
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
