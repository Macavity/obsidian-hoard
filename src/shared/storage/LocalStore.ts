import { isRecord } from '../util/isRecord';

/** The slice of the plugin that reads and writes its data file (plugin folder, not synced with the vault). */
export interface DataPlugin {
    loadData(): Promise<unknown>;
    saveData(d: unknown): Promise<void>;
}

const VERSION = 1;

interface LocalData {
    version: typeof VERSION;
    ui: Record<string, unknown>;
}

/**
 * Device-local key-value store for UI state (e.g. collapsed seasons) and the names of the secrets this
 * device reads its keys from. Settings never live here: they sync through the base file. Data of a newer plugin version is never written over; changes then
 * last for the session only.
 */
export class LocalStore {
    private ui: Record<string, unknown> = {};
    private writable = true;

    constructor(private readonly plugin: DataPlugin) {}

    async load(): Promise<void> {
        const raw = await this.plugin.loadData();
        this.ui = {};
        if (!isRecord(raw)) return;
        if (typeof raw.version === 'number' && raw.version > VERSION) {
            this.writable = false;
            return;
        }
        // anything else that is not ours (missing, foreign, broken) starts empty and is replaced on the next save
        if (raw.version === VERSION && isRecord(raw.ui)) this.ui = raw.ui;
    }

    /** False while the data file belongs to a newer plugin version. */
    get isWritable(): boolean { return this.writable; }

    /** The value under `key` as `read` makes it out; undefined when the key is not stored. */
    get<T>(key: string, read: (v: unknown) => T | undefined): T | undefined {
        return Object.hasOwn(this.ui, key) ? read(this.ui[key]) : undefined;
    }

    async set(key: string, value: unknown): Promise<void> {
        this.ui[key] = structuredClone(value);
        await this.save();
    }

    async delete(key: string): Promise<void> {
        if (!Object.hasOwn(this.ui, key)) return;
        delete this.ui[key];
        await this.save();
    }

    /** Moves the value to a new key, e.g. when the id it belongs to changed. */
    async renameKey(from: string, to: string): Promise<void> {
        if (from === to || !Object.hasOwn(this.ui, from)) return;
        this.ui[to] = this.ui[from];
        delete this.ui[from];
        await this.save();
    }

    private async save(): Promise<void> {
        if (!this.writable) return;
        const data: LocalData = { version: VERSION, ui: this.ui };
        await this.plugin.saveData(data);
    }
}
