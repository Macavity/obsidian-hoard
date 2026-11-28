import { TFile, type EventRef, type Vault } from 'obsidian';
import type { Notify, SharedConfig, YamlIO } from './storageTypes';
import type { VaultLayout } from './VaultLayout';
import {
    createBaseFile, findInFolderPath, hasHoardKey, readHoardBlock, replaceInFolderPath, writeHoardBlock,
} from './baseFile';
import { isRecord } from '../util/isRecord';

const VERSION = 1;

/** The entries of `src` whose key is in `keys` and whose value is set. */
function pick(src: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const k of keys) {
        if (k in src && src[k] !== undefined) out[k] = src[k];
    }
    return out;
}

/** The block a patch goes into: empty when the base has none yet, null when its block is unreadable. */
function patchableBlock(src: string, yaml: YamlIO): Record<string, unknown> | null {
    if (!hasHoardKey(src)) return {};
    try {
        return readHoardBlock(src, yaml);
    } catch {
        return null;
    }
}

/** Key-order independent serialization, to compare parsed blocks. */
function canon(v: unknown): string {
    if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
    if (isRecord(v)) {
        const e = Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1));
        return `{${e.map(([k, x]) => `${JSON.stringify(k)}:${canon(x)}`).join(',')}}`;
    }
    return JSON.stringify(v) ?? 'null';
}

/** Fresh install without a base: it is created on the first write; a synced one is adopted through `onRelocate`. */
export interface DeferredBase {
    /** Creates the base (folder, file); called at most once. */
    create(): Promise<void>;
}

/** The base may have moved: find the root again and adopt its settings. */
export type Relocate = () => Promise<void> | void;

export class SharedConfigStore {
    private deferred: DeferredBase | null = null;
    private relocate: Relocate = () => undefined;
    private config: SharedConfig = { version: VERSION, settings: {} };
    private listeners: (() => void)[] = [];
    private modifyRef: EventRef | null = null;
    private createRef: EventRef | null = null;
    private renameRef: EventRef | null = null;
    private deleteRef: EventRef | null = null;

    constructor(
        private vault: Vault,
        private layout: () => VaultLayout,
        private yaml: YamlIO,
        /** The settings keys that live in the block; every other key of a patch is dropped. */
        private sharedKeys: readonly string[],
        private register: (ref: EventRef) => void = () => undefined,
        private notify: Notify = () => undefined,
    ) {}

    /** The existing base file at the root, if any. */
    baseFile(): TFile | null {
        const f = this.vault.getAbstractFileByPath(this.layout().basePath);
        return f instanceof TFile ? f : null;
    }

    private parseBlock(src: string): SharedConfig | null {
        let block: Record<string, unknown> | null;
        try {
            block = readHoardBlock(src, this.yaml);
        } catch {
            return null;
        }
        if (!block) return null;
        const { version, ...rest } = block;
        return { version: typeof version === 'number' ? version : VERSION, settings: pick(rest, this.sharedKeys) };
    }

    async load(): Promise<SharedConfig> {
        const f = this.baseFile();
        const parsed = f ? this.parseBlock(await this.vault.read(f)) : null;
        this.config = parsed ?? { version: VERSION, settings: {} };
        return this.config;
    }

    get(): SharedConfig {
        return this.config;
    }

    /** Picked (whitelisted) entries of `patch` that differ from the loaded config. */
    diff(patch: Record<string, unknown>): Record<string, unknown> {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(pick(patch, this.sharedKeys))) {
            if (canon(v) !== canon(this.config.settings[k])) out[k] = v;
        }
        return out;
    }

    /** Patches the given keys into the current `hoard:` block; other keys and the file stay as they are. */
    async update(patch: Record<string, unknown>): Promise<void> {
        const changes = pick(patch, this.sharedKeys);
        if (Object.keys(changes).length === 0) return;
        const next: SharedConfig = { version: this.config.version, settings: { ...this.config.settings, ...changes } };
        const f = this.baseFile();
        if (!f) {
            // no base yet: memory only, until the first write creates it
            this.config = next;
            await this.ensureBase();
            return;
        }
        const version = next.version;
        let written = true;
        await this.vault.process(f, (src) => {
            const current = patchableBlock(src, this.yaml);
            if (!current) {
                written = false;
                return src;
            }
            return writeHoardBlock(src, { version, ...current, ...changes }, this.yaml);
        });
        if (!written) {
            console.warn('[Hoard] unreadable hoard block in the base; settings not written');
            this.notify('config-unreadable', f.name);
            return;
        }
        // only after a successful write, so the next save diffs against the file state and retries
        this.config = next;
    }

    /** Without a base and with a deferred creator: creates the base now (first write). */
    async ensureBase(): Promise<void> {
        const d = this.deferred;
        if (!d || this.baseFile()) return;
        this.deferred = null;
        try {
            await d.create();
        } catch (e) {
            // another device created the base meanwhile (sync): adopt it
            const f = this.baseFile();
            if (f && hasHoardKey(await this.vault.read(f))) {
                await this.relocate();
                return;
            }
            this.deferred = d;
            throw e;
        }
    }

    /** Called whenever the base may have moved: renamed, deleted, or a `hoard:` base appeared while none is current. */
    onRelocate(cb: Relocate): void {
        this.relocate = cb;
    }

    /** Marks the base as missing: created on the first write, or adopted when one syncs in. */
    deferBase(d: DeferredBase): void {
        this.deferred = d;
    }

    async ensureFilter(): Promise<'ok' | 'fixed' | 'missing'> {
        const f = this.baseFile();
        if (!f) return 'missing';
        const src = await this.vault.read(f);
        const current = findInFolderPath(src);
        if (current === null) return 'missing';
        const layout = this.layout();
        if (layout.isFilterFolder(current)) return 'ok';
        const root = layout.filterFolder;
        let result: 'fixed' | 'missing' = 'fixed';
        await this.vault.process(f, (s) => {
            const next = replaceInFolderPath(s, root);
            if (next === null) { result = 'missing'; return s; }
            return next;
        });
        return result;
    }

    async createBase(initial: Record<string, unknown>): Promise<void> {
        const layout = this.layout();
        const settings = pick(initial, this.sharedKeys);
        const content = createBaseFile(layout.filterFolder, { version: VERSION, ...settings }, this.yaml);
        this.config = { version: VERSION, settings };
        await this.vault.create(layout.basePath, content);
    }

    start(): void {
        this.modifyRef = this.vault.on('modify', (file: unknown) => {
            if (!(file instanceof TFile)) return;
            if (this.deferred) void this.checkCreated(file);
            if (file.path !== this.baseFile()?.path) return;
            void this.reload(file);
        });
        this.register(this.modifyRef);
        this.createRef = this.vault.on('create', (file: unknown) => void this.checkCreated(file));
        this.register(this.createRef);
        this.renameRef = this.vault.on('rename', (file: unknown, oldPath: string) => {
            if (!(file instanceof TFile)) return;
            if (file.extension === 'base' || oldPath.endsWith('.base')) void this.relocate();
        });
        this.register(this.renameRef);
        this.deleteRef = this.vault.on('delete', (file: unknown) => {
            if (file instanceof TFile && file.path === this.layout().basePath) void this.relocate();
        });
        this.register(this.deleteRef);
    }

    /**
     * A `.base` with a `hoard:` block shows up while there is no current base: deferred (fresh install), or the
     * current one is gone (a sync delivers a move as delete + create).
     */
    private async checkCreated(file: unknown): Promise<void> {
        if (!(file instanceof TFile) || file.extension !== 'base') return;
        if (!this.deferred && this.baseFile()) return;
        if (!hasHoardKey(await this.vault.read(file))) return;
        if (!this.deferred && this.baseFile()) return;
        this.deferred = null;
        await this.relocate();
    }

    stop(): void {
        for (const ref of [this.modifyRef, this.createRef, this.renameRef, this.deleteRef]) {
            if (ref) this.vault.offref(ref);
        }
        this.modifyRef = null;
        this.createRef = null;
        this.renameRef = null;
        this.deleteRef = null;
    }

    onChange(cb: () => void): void {
        this.listeners.push(cb);
    }

    private async reload(file: TFile): Promise<void> {
        const parsed = this.parseBlock(await this.vault.read(file));
        if (!parsed) return;
        // own writes echo back identical content: no reload
        if (canon(parsed.settings) === canon(this.config.settings)) return;
        this.config = parsed;
        for (const cb of this.listeners) cb();
    }
}
