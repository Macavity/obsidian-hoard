// In-memory stand-in for Obsidian's App, mimicking vault/metadataCache semantics for tests.
import type { App } from 'obsidian';
import { parse, stringify } from 'yaml';
import { TAbstractFile, TFile, TFolder } from 'obsidian';

type Cb = (...args: unknown[]) => unknown;

// Runs fn synchronously and settles with its result or throw, like an async function without awaits.
const settle = <T>(fn: () => T): Promise<T> => new Promise((resolve) => resolve(fn()));

interface Ref { emitter: Emitter; name: string; cb: Cb }

class Emitter {
    private handlers = new Map<string, Set<Cb>>();
    on(name: string, cb: Cb): Ref {
        let set = this.handlers.get(name);
        if (!set) {
            set = new Set();
            this.handlers.set(name, set);
        }
        set.add(cb);
        return { emitter: this, name, cb };
    }
    off(name: string, cb: Cb): void { this.handlers.get(name)?.delete(cb); }
    offref(ref: Ref): void { ref.emitter.off(ref.name, ref.cb); }
    // Async like Obsidian; handlers resolved at fire time, skipped if removed meanwhile.
    fire(name: string, ...args: unknown[]): void {
        const cbs = [...(this.handlers.get(name) ?? [])];
        queueMicrotask(() => {
            for (const cb of cbs) if (this.handlers.get(name)?.has(cb)) cb(...args);
        });
    }
}

const FM_RE = /^---\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(\r?\n|$)/;

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
    typeof v === 'object' && v !== null && !Array.isArray(v);

function parseFrontmatter(content: string): Record<string, unknown> | undefined {
    const m = FM_RE.exec(content);
    if (!m) return undefined;
    try {
        const v: unknown = parse(m[1] ?? '');
        return isPlainObject(v) ? v : undefined;
    } catch {
        return undefined;
    }
}

function dirOf(path: string): string {
    const i = path.lastIndexOf('/');
    return i < 0 ? '' : path.slice(0, i);
}

export function createFakeApp(initial: Record<string, string> = {}) {
    const files = new Map<string, string>();
    const nodes = new Map<string, TAbstractFile>();
    const vaultEvents = new Emitter();
    const cacheEvents = new Emitter();

    const root = new TFolder();
    nodes.set('', root);

    function ensureFolder(path: string): TFolder {
        const existing = nodes.get(path);
        if (existing instanceof TFolder) return existing;
        const folder = new TFolder();
        folder.path = path;
        folder.name = path.slice(path.lastIndexOf('/') + 1);
        const parent = ensureFolder(dirOf(path));
        folder.parent = parent;
        parent.children.push(folder);
        nodes.set(path, folder);
        return folder;
    }

    function place(file: TFile, path: string): void {
        file.path = path;
        file.name = path.slice(path.lastIndexOf('/') + 1);
        const dot = file.name.lastIndexOf('.');
        file.extension = dot < 0 ? '' : file.name.slice(dot + 1);
        file.basename = dot < 0 ? file.name : file.name.slice(0, dot);
        const parent = ensureFolder(dirOf(path));
        file.parent = parent;
        parent.children.push(file);
        nodes.set(path, file);
    }

    function unplace(file: TFile): void {
        const parent = file.parent;
        if (parent) parent.children = parent.children.filter((c) => c !== file);
        nodes.delete(file.path);
    }

    function touch(file: TFile): void {
        const c = files.get(file.path) ?? '';
        file.stat = { ctime: file.stat.ctime, mtime: Date.now(), size: c.length };
    }

    function createFile(path: string, content: string): TFile {
        if (files.has(path)) throw new Error('File already exists.');
        const file = new TFile();
        files.set(path, content);
        place(file, path);
        file.stat.ctime = Date.now();
        touch(file);
        vaultEvents.fire('create', file);
        cacheEvents.fire('changed', file, content, fileCache(file));
        return file;
    }

    function writeFile(file: TFile, content: string): void {
        if (!files.has(file.path)) throw new Error('File does not exist.');
        files.set(file.path, content);
        touch(file);
        vaultEvents.fire('modify', file);
        cacheEvents.fire('changed', file, content, fileCache(file));
    }

    function deleteFile(file: TFile): void {
        files.delete(file.path);
        unplace(file);
        vaultEvents.fire('delete', file);
        cacheEvents.fire('deleted', file, fileCache(file));
    }

    function renameFile(file: TFile, newPath: string): void {
        if (files.has(newPath)) throw new Error('Destination file already exists!');
        const oldPath = file.path;
        const content = files.get(oldPath) ?? '';
        files.delete(oldPath);
        unplace(file);
        files.set(newPath, content);
        place(file, newPath);
        vaultEvents.fire('rename', file, oldPath);
    }

    /** Like Obsidian: moves every file below the folder (one `rename` each), then the folder itself. */
    function renameFolder(folder: TFolder, newPath: string): void {
        if (nodes.has(newPath)) throw new Error('Destination file already exists!');
        const oldPath = folder.path;
        const below = [...nodes.entries()].filter(([p]) => p.startsWith(oldPath + '/'));
        for (const [p, node] of below) {
            if (node instanceof TFile) renameFile(node, newPath + p.slice(oldPath.length));
        }
        for (const [p, node] of below) {
            if (node instanceof TFolder) nodes.delete(p);
        }
        const parent = folder.parent;
        if (parent) parent.children = parent.children.filter((c) => c !== folder);
        nodes.delete(oldPath);
        const moved = ensureFolder(newPath);
        vaultEvents.fire('rename', moved, oldPath);
    }

    function renameAny(file: TAbstractFile, newPath: string): void {
        if (file instanceof TFolder) renameFolder(file, newPath);
        else renameFile(file as TFile, newPath);
    }

    function fileCache(file: TFile): { frontmatter?: Record<string, unknown> } {
        const fm = parseFrontmatter(files.get(file.path) ?? '');
        return fm ? { frontmatter: fm } : {};
    }

    function need(path: string): TFile {
        const f = nodes.get(path);
        if (!(f instanceof TFile)) throw new Error(`File not found: ${path}`);
        return f;
    }

    for (const [path, content] of Object.entries(initial)) {
        const file = new TFile();
        files.set(path, content);
        place(file, path);
        touch(file);
    }

    const vault = {
        configDir: '.obsidian',
        on: (name: string, cb: Cb) => vaultEvents.on(name, cb),
        off: (name: string, cb: Cb) => vaultEvents.off(name, cb),
        offref: (ref: Ref) => vaultEvents.offref(ref),
        getRoot: () => root,
        getAbstractFileByPath: (path: string) => nodes.get(path) ?? null,
        getAllLoadedFiles: () => [...nodes.values()],
        getAllFolders: (includeRoot = false) => [...nodes.values()].filter((n): n is TFolder => n instanceof TFolder && (includeRoot || n !== root)),
        getFiles: () => [...nodes.values()].filter((n): n is TFile => n instanceof TFile),
        getMarkdownFiles: () => vault.getFiles().filter((f) => f.extension === 'md'),
        read: (file: TFile) => settle(() => files.get(file.path) ?? ''),
        cachedRead: (file: TFile) => settle(() => files.get(file.path) ?? ''),
        create: (path: string, content: string) => settle(() => createFile(path, content)),
        createFolder: (path: string) => settle(() => { ensureFolder(path); }),
        modify: (file: TFile, content: string) => settle(() => writeFile(file, content)),
        rename: (file: TFile, newPath: string) => settle(() => renameFile(file, newPath)),
        process: (file: TFile, fn: (data: string) => string) => settle(() => {
            const next = fn(files.get(file.path) ?? '');
            writeFile(file, next);
            return next;
        }),
    };

    const metadataCache = {
        resolved: true,
        on: (name: string, cb: Cb) => cacheEvents.on(name, cb),
        off: (name: string, cb: Cb) => cacheEvents.off(name, cb),
        offref: (ref: Ref) => cacheEvents.offref(ref),
        getFileCache: (file: TFile) => (files.has(file.path) ? fileCache(file) : null),
    };

    const fileManager = {
        processFrontMatter: (file: TFile, fn: (fm: Record<string, unknown>) => void) => settle(() => {
            const content = files.get(file.path) ?? '';
            const m = FM_RE.exec(content);
            let fm: Record<string, unknown> = {};
            if (m) {
                const v: unknown = parse(m[1] ?? ''); // invalid YAML throws, like Obsidian
                if (isPlainObject(v)) fm = v;
            }
            fn(fm);
            const yaml = Object.keys(fm).length ? stringify(fm) : '';
            const head = `---\n${yaml}---${m ? m[2] || '\n' : '\n'}`;
            writeFile(file, head + (m ? content.slice(m[0].length) : content));
        }),
        renameFile: (file: TAbstractFile, newPath: string) => settle(() => renameAny(file, newPath)),
        trashFile: (file: TAbstractFile) => settle(() => deleteFile(file as TFile)),
    };

    const app = {
        vault,
        metadataCache,
        fileManager,
        workspace: { onLayoutReady: (cb: () => void) => cb() },
    } as unknown as App;

    return {
        app: app as App & { vault: typeof vault; metadataCache: typeof metadataCache; fileManager: typeof fileManager },
        files,
        externalWrite(path: string, content: string): void {
            const f = nodes.get(path);
            if (f instanceof TFile) writeFile(f, content);
            else createFile(path, content);
        },
        externalDelete(path: string): void { deleteFile(need(path)); },
        /** Obsidian finished indexing: fires the metadata cache's `resolved`. */
        indexed(): void { cacheEvents.fire('resolved'); },
        externalRename(from: string, to: string): void { renameFile(need(from), to); },
    };
}
