import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFakeApp } from '../../../test/helpers/fakeApp';
import { ensureFolder, freeNotePath, noteFile, parentOf, trashNote, updateFrontMatter } from './noteWrite';

afterEach(() => {
    vi.restoreAllMocks();
});

describe('noteFile', () => {
    it('finds a file, and neither a folder nor nothing', () => {
        const { app } = createFakeApp({ 'W/Movie/A.md': 'a' });
        expect(noteFile(app.vault, 'W/Movie/A.md')?.path).toBe('W/Movie/A.md');
        expect(noteFile(app.vault, 'W/Movie')).toBeNull();
        expect(noteFile(app.vault, 'W/Movie/B.md')).toBeNull();
    });
});

describe('freeNotePath', () => {
    it('keeps a free path', () => {
        const { app } = createFakeApp({});
        expect(freeNotePath(app.vault, 'W/Movie/A.md')).toBe('W/Movie/A.md');
    });

    it('counts up from 2 past the names that are taken', () => {
        const { app } = createFakeApp({ 'W/Movie/A.md': '', 'W/Movie/A 2.md': '', 'W/Movie/A 4.md': '' });
        expect(freeNotePath(app.vault, 'W/Movie/A.md')).toBe('W/Movie/A 3.md');
    });
});

describe('parentOf', () => {
    it('is the folder part of a path, empty at the top level', () => {
        expect(parentOf('W/Movie/A.md')).toBe('W/Movie');
        expect(parentOf('A.md')).toBe('');
    });
});

describe('ensureFolder', () => {
    it('creates a missing folder with its parents', async () => {
        const { app } = createFakeApp({});
        await ensureFolder(app.vault, 'W/Movie');
        expect(app.vault.getAbstractFileByPath('W/Movie')).not.toBeNull();
        expect(app.vault.getAbstractFileByPath('W')).not.toBeNull();
    });

    it('does not create a folder that exists, nor the vault root', async () => {
        const { app } = createFakeApp({ 'W/Movie/A.md': '' });
        const create = vi.spyOn(app.vault, 'createFolder');
        await ensureFolder(app.vault, 'W/Movie');
        await ensureFolder(app.vault, '');
        await ensureFolder(app.vault, '/');
        expect(create).not.toHaveBeenCalled();
    });

    it('is fine with a folder that appeared in the meantime', async () => {
        const { app } = createFakeApp({});
        vi.spyOn(app.vault, 'createFolder').mockRejectedValueOnce(new Error('Folder already exists.'));
        await expect(ensureFolder(app.vault, 'W/Movie')).resolves.toBeUndefined();
    });
});

describe('trashNote', () => {
    it('trashes the note at the path', async () => {
        const { app, files } = createFakeApp({ 'W/Movie/A.md': 'a', 'W/Movie/B.md': 'b' });
        await trashNote(app.vault, app.fileManager, 'W/Movie/A.md');
        expect([...files.keys()]).toEqual(['W/Movie/B.md']);
    });

    it('does nothing for a path without a note', async () => {
        const { app, files } = createFakeApp({ 'W/Movie/A.md': 'a' });
        await trashNote(app.vault, app.fileManager, 'W/Movie/B.md');
        await trashNote(app.vault, app.fileManager, 'W/Movie');
        expect([...files.keys()]).toEqual(['W/Movie/A.md']);
    });
});

describe('updateFrontMatter', () => {
    it('applies the change and reports success', async () => {
        const f = createFakeApp({ 'W/Movie/A.md': '---\na: 1\n---\nbody\n' });
        const file = noteFile(f.app.vault, 'W/Movie/A.md');
        if (!file) throw new Error('missing note');
        const notices: unknown[] = [];
        expect(await updateFrontMatter(f.app.fileManager, file, (...n) => { notices.push(n); }, (fm) => { fm.b = 2; })).toBe(true);
        expect(f.files.get('W/Movie/A.md')).toBe('---\na: 1\nb: 2\n---\nbody\n');
        expect(notices).toEqual([]);
    });

    it('reports invalid YAML with the note name and leaves the note alone', async () => {
        const bad = '---\na: [\n---\nbody\n';
        const f = createFakeApp({ 'W/Movie/Bad.md': bad });
        const file = noteFile(f.app.vault, 'W/Movie/Bad.md');
        if (!file) throw new Error('missing note');
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const notices: unknown[] = [];
        expect(await updateFrontMatter(f.app.fileManager, file, (...n) => { notices.push(n); }, (fm) => { fm.b = 2; })).toBe(false);
        expect(f.files.get('W/Movie/Bad.md')).toBe(bad);
        expect(notices).toEqual([['invalid-yaml', 'Bad']]);
    });

    it('reports any other failure as a failed write, not as invalid YAML', async () => {
        const f = createFakeApp({ 'W/Movie/A.md': '---\na: 1\n---\n' });
        const file = noteFile(f.app.vault, 'W/Movie/A.md');
        if (!file) throw new Error('missing note');
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        vi.spyOn(f.app.fileManager, 'processFrontMatter').mockRejectedValueOnce(new Error('EBUSY'));
        const notices: unknown[] = [];
        expect(await updateFrontMatter(f.app.fileManager, file, (...n) => { notices.push(n); }, () => undefined)).toBe(false);
        expect(notices).toEqual([['write-failed', 'A']]);
    });
});
