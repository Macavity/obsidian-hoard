import { normalizePath, type Vault } from 'obsidian';
import { hasHoardKey } from './baseFile';

/** The fixed type folders below the root; the folder of a note is its type. */
export const TYPE_FOLDERS = ['Movie', 'Series', 'Anime', 'Comics', 'Books'] as const;
export type TypeFolder = (typeof TYPE_FOLDERS)[number];

/** Root when no base with a `hoard:` block exists yet. */
export const DEFAULT_ROOT = 'Hoard';

/** Name of a newly created base; an existing base may have any name. */
const BASE_FILE = 'Hoard.base';

/** The path an Obsidian copy was made from: `Movies 1.base` → `Movies.base`; null for any other name. */
function copiedFrom(path: string): string | null {
    const m = /^(.*) \d+\.base$/.exec(path);
    return m ? `${m[1]}.base` : null;
}

/** The folder of a path; `''` for the vault root. */
function folderOf(path: string): string {
    const i = path.lastIndexOf('/');
    return i < 0 ? '' : path.slice(0, i);
}

/** The vault root as Obsidian's `normalizePath` returns it. */
const VAULT_ROOT = '/';

/** Folder structure below the vault root; entry id = note path relative to root, without `.md`. */
export class VaultLayout {
    /** The root folder; `''` for the vault root itself. */
    readonly root: string;
    /** File name of the base in the root; it holds the settings. */
    readonly baseName: string;

    constructor(root: string, baseName: string = BASE_FILE) {
        const normalized = normalizePath(root);
        this.root = normalized === VAULT_ROOT ? '' : normalized;
        this.baseName = baseName;
    }

    /** The layout whose base is the file at `path`. */
    static fromBasePath(path: string): VaultLayout {
        const p = normalizePath(path);
        return new VaultLayout(folderOf(p), p.slice(p.lastIndexOf('/') + 1));
    }

    /** The folder of the base's `file.inFolder` filter: the root, or `/` (the whole vault) for the vault root. */
    get filterFolder(): string { return this.root || VAULT_ROOT; }

    /** Whether a `file.inFolder` value names the root; `''` and `/` both name the vault root. */
    isFilterFolder(folder: string): boolean {
        return new VaultLayout(folder).root === this.root;
    }

    /**
     * The base: root = folder of the first (path-sorted) `.base` with a `hoard:` key; in that folder
     * `Hoard.base` wins if it has the key, else the first such base there that is not an Obsidian copy
     * (`Movies 1.base`) of another one: a copy sorts before its original and must not take over.
     */
    static findBase(bases: { path: string; hasHoardKey: boolean }[]): string | null {
        const paths = bases.filter((b) => b.hasHoardKey).map((b) => b.path).sort();
        const first = paths[0];
        if (first === undefined) return null;
        const root = folderOf(first);
        const preferred = root ? `${root}/${BASE_FILE}` : BASE_FILE;
        if (paths.includes(preferred)) return preferred;
        const inRoot = paths.filter((p) => folderOf(p) === root);
        return inRoot.find((p) => !inRoot.includes(copiedFrom(p) ?? '')) ?? first;
    }

    /** The base file: where the settings are read from and written to. */
    get basePath(): string { return this.join(this.baseName); }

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

/** Path of the vault's base (see `VaultLayout.findBase`); null when no base has a `hoard:` key. */
export async function detectBase(vault: Pick<Vault, 'getFiles' | 'cachedRead'>): Promise<string | null> {
    const bases = await Promise.all(
        vault.getFiles()
            .filter((f) => f.extension === 'base')
            .map(async (f) => ({ path: f.path, hasHoardKey: hasHoardKey(await vault.cachedRead(f)) })),
    );
    return VaultLayout.findBase(bases);
}
