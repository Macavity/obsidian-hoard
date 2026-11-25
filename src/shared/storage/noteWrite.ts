import { TFile, normalizePath } from 'obsidian';
import type { FileManager, Vault } from 'obsidian';
import type { Notify } from './storageTypes';

/** The error Obsidian's `processFrontMatter` throws for properties that are not valid YAML. */
const isYamlError = (e: unknown): boolean => e instanceof Error && e.name === 'YAMLParseError';

/**
 * processFrontMatter that returns false instead of throwing and reports why: unreadable YAML as `invalid-yaml`,
 * any other failure as `write-failed`.
 */
export async function updateFrontMatter(
    fileManager: Pick<FileManager, 'processFrontMatter'>,
    file: TFile,
    notify: Notify,
    fn: (fm: Record<string, unknown>) => void,
): Promise<boolean> {
    try {
        await fileManager.processFrontMatter(file, fn);
        return true;
    } catch (e) {
        console.warn(`Hoard: could not update frontmatter of ${file.path}`, e);
        notify(isYamlError(e) ? 'invalid-yaml' : 'write-failed', file.basename);
        return false;
    }
}

/** The note file at a vault path, or null (a folder, or nothing). */
export function noteFile(vault: Pick<Vault, 'getAbstractFileByPath'>, path: string): TFile | null {
    const f = vault.getAbstractFileByPath(path);
    return f instanceof TFile ? f : null;
}

/** First free `<name>.md`, `<name> 2.md`, … */
export function freeNotePath(vault: Pick<Vault, 'getAbstractFileByPath'>, path: string): string {
    if (!vault.getAbstractFileByPath(path)) return path;
    const base = path.slice(0, -3);
    let n = 2;
    while (vault.getAbstractFileByPath(`${base} ${n}.md`)) n++;
    return `${base} ${n}.md`;
}

export function parentOf(path: string): string {
    const i = path.lastIndexOf('/');
    return i < 0 ? '' : path.slice(0, i);
}

/** Creates the folder when it is missing; one that appeared in the meantime is fine. */
export async function ensureFolder(vault: Pick<Vault, 'getAbstractFileByPath' | 'createFolder'>, path: string): Promise<void> {
    const normalized = normalizePath(path);
    if (!normalized || normalized === '/') return;
    if (vault.getAbstractFileByPath(normalized)) return;
    try {
        await vault.createFolder(normalized);
    } catch {
        // folder may already exist
    }
}

/** Moves the note at the path to the trash, when there is one. */
export async function trashNote(
    vault: Pick<Vault, 'getAbstractFileByPath'>,
    fileManager: Pick<FileManager, 'trashFile'>,
    path: string,
): Promise<void> {
    const file = noteFile(vault, path);
    if (file) await fileManager.trashFile(file);
}
