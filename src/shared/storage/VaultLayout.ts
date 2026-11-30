import { normalizePath, type Vault } from 'obsidian';
import { hasHoardKey } from './baseFile';

/** The fixed type folders below the root; the folder of a note is its type. */
export const TYPE_FOLDERS = ['Movie', 'Series', 'Anime', 'Comics', 'Books'] as const;
export type TypeFolder = (typeof TYPE_FOLDERS)[number];

/** Root when no base with a `hoard:` block exists yet. */
export const DEFAULT_ROOT = 'Hoard';

const BASE_FILE = 'Hoard.base';

/** The vault root as Obsidian's `normalizePath` returns it. */
const VAULT_ROOT = '/';

/** Folder structure below the vault root; entry id = note path relative to root, without `.md`. */
export class VaultLayout {
    /** The root folder; `''` for the vault root itself. */
    readonly root: string;

    constructor(root: string) {
        const normalized = normalizePath(root);
        this.root = normalized === VAULT_ROOT ? '' : normalized;
    }

    /** The folder of the base's `file.inFolder` filter: the root, or `/` (the whole vault) for the vault root. */
    get filterFolder(): string { return this.root || VAULT_ROOT; }

    /** Whether a `file.inFolder` value names the root; `''` and `/` both name the vault root. */
    isFilterFolder(folder: string): boolean {
        return new VaultLayout(folder).root === this.root;
    }

    /** Root = folder of the first (path-sorted) `.base` with a `hoard:` key. */
    static findRoot(bases: { path: string; hasHoardKey: boolean }[]): string | null {
        const first = bases.filter((b) => b.hasHoardKey).map((b) => b.path).sort()[0];
        if (first === undefined) return null;
        const i = first.lastIndexOf('/');
        return i < 0 ? '' : first.slice(0, i);
    }

    /** The base file: where it is read from and where a new one is created. */
    get basePath(): string { return this.join(BASE_FILE); }

    folderFor(type: TypeFolder): string {
        return this.join(type);
    }

    /** The id of any path below the root, type folder or not. */
    idFromPath(path: string): string {
        const p = normalizePath(path);
        const rel = this.root && p.startsWith(this.root + '/') ? p.slice(this.root.length + 1) : p;
        return rel.replace(/\.md$/, '');
    }

    /** The id of an entry note in one of `folders`; undefined for any other path. */
    idOf(path: string, folders: readonly TypeFolder[]): string | undefined {
        return this.classify(path, folders)?.id;
    }

    pathOf(id: string): string {
        return this.join(`${id}.md`);
    }

    /**
     * A note directly inside one of `folders`, with its id and type; null for anything else. Each owner passes
     * only its own folders, so it never reads another owner's notes.
     */
    classify<T extends TypeFolder>(path: string, folders: readonly T[]): { id: string; type: T } | null {
        const p = normalizePath(path);
        if (this.root && !p.startsWith(this.root + '/')) return null;
        const parts = (this.root ? p.slice(this.root.length + 1) : p).split('/');
        const [folder, file, ...deeper] = parts;
        if (folder === undefined || file === undefined || deeper.length > 0) return null;
        const type = folders.find((t) => t === folder);
        if (!file.endsWith('.md') || type === undefined) return null;
        return { id: `${folder}/${file.slice(0, -3)}`, type };
    }

    private join(rel: string): string {
        return normalizePath(this.root ? `${this.root}/${rel}` : rel);
    }
}

/** Root of the vault's Hoard data (see `VaultLayout.findRoot`); null when no base has a `hoard:` key. */
export async function detectRoot(vault: Pick<Vault, 'getFiles' | 'cachedRead'>): Promise<string | null> {
    const bases = await Promise.all(
        vault.getFiles()
            .filter((f) => f.extension === 'base')
            .map(async (f) => ({ path: f.path, hasHoardKey: hasHoardKey(await vault.cachedRead(f)) })),
    );
    return VaultLayout.findRoot(bases);
}
