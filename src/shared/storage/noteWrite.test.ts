import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFakeApp } from '../../../test/helpers/fakeApp';
import { VaultLayout } from './VaultLayout';
import { getBaseline } from './baseline';
import type { StorageNotice } from './storageTypes';
import {
    deleteEntryNote, dropOldId, ensureFolder, freeNotePath, noteFile, parentOf, registerRenameFollow, rewriteOwnedKeys, setChangedKeys, trashNote, updateFrontMatter, writeEntry,
    type EntryWriteHooks, type NoteIo,
} from './noteWrite';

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

interface Entry { id: string; title: string; rating: number }

const encodeEntry = (x: Entry): Record<string, unknown> => ({ Name: x.title, ...(x.rating ? { Rating: x.rating } : {}) });

/** A fake vault with one kind of entry under W/Books, and hooks that record what the pipeline asks of them. */
function harness(files: Record<string, string>, opts: { baseline?: Entry; live?: boolean; hooks?: Partial<EntryWriteHooks<Entry>> } = {}) {
    const f = createFakeApp(files);
    const layout = new VaultLayout('W');
    const notices: [StorageNotice, string?][] = [];
    const calls: string[] = [];
    const written: { fm: Record<string, unknown>; noteAtThatMoment: string | undefined }[] = [];
    const hooks: EntryWriteHooks<Entry> = {
        baselineOf: () => { calls.push('baselineOf'); return opts.baseline; },
        movedPath: (src, entry) => { calls.push('movedPath'); return entry.title !== src.title ? `W/Books/${entry.title}.md` : null; },
        moveId: (from, to) => { calls.push(`moveId ${from} -> ${to}`); },
        prepare: () => { calls.push('prepare'); return encodeEntry; },
        afterWrite: (entry, fm) => {
            calls.push('afterWrite');
            written.push({ fm, noteAtThatMoment: f.files.get(layout.pathOf(entry.id)) });
        },
        isLiveCopy: () => opts.live ?? false,
        unchanged: () => { calls.push('unchanged'); },
        create: () => { calls.push('create'); return Promise.resolve(); },
        ...opts.hooks,
    };
    const io: NoteIo = { vault: f.app.vault, fileManager: f.app.fileManager, layout: () => layout, notify: (code, detail) => { notices.push([code, detail]); } };
    return { f, io, hooks, calls, written, notices, write: (entry: Entry) => writeEntry(io, hooks, entry) };
}

const A = '---\nName: A\nRating: 1\nmyKey: 1\n---\nbody\n';
const stored = (): Entry => ({ id: 'Books/A', title: 'A', rating: 1 });

describe('setChangedKeys', () => {
    it('sets the changed keys the encoded entry has and deletes the ones it lacks', () => {
        const raw: Record<string, unknown> = { Name: 'A', Rating: 1, Review: 'old', myKey: 1 };
        setChangedKeys(raw, ['Rating', 'Review', 'Status'], { Name: 'other', Rating: 3, Status: 'x' });
        expect(raw).toEqual({ Name: 'A', Rating: 3, myKey: 1, Status: 'x' });
    });
});

describe('writeEntry', () => {
    it('lets the manager create the note of an entry that has none', async () => {
        const h = harness({});
        expect(await h.write({ id: 'Books/New', title: 'New', rating: 0 })).toBe('created');
        expect(h.calls).toEqual(['create']);
    });

    it('writes the keys that differ from the baseline and leaves the rest of the note alone', async () => {
        const h = harness({ 'W/Books/A.md': A }, { baseline: stored() });
        expect(await h.write({ id: 'Books/A', title: 'A', rating: 3 })).toBe('written');
        expect(h.f.files.get('W/Books/A.md')).toBe('---\nName: A\nRating: 3\nmyKey: 1\n---\nbody\n');
        expect(h.calls).toEqual(['baselineOf', 'movedPath', 'prepare', 'afterWrite']);
    });

    it('deletes a key the entry no longer encodes', async () => {
        const h = harness({ 'W/Books/A.md': A }, { baseline: stored() });
        await h.write({ id: 'Books/A', title: 'A', rating: 0 });
        expect(h.f.files.get('W/Books/A.md')).toBe('---\nName: A\nmyKey: 1\n---\nbody\n');
    });

    it('runs the bookkeeping before the note changes, with a copy of the new properties', async () => {
        const h = harness({ 'W/Books/A.md': A }, {
            baseline: stored(),
            hooks: {
                afterWrite: (entry, fm) => {
                    h.written.push({ fm: { ...fm }, noteAtThatMoment: h.f.files.get('W/Books/A.md') });
                    fm.Smuggled = true;
                },
            },
        });
        await h.write({ id: 'Books/A', title: 'A', rating: 3 });
        expect(h.written).toEqual([{ fm: { Name: 'A', Rating: 3, myKey: 1 }, noteAtThatMoment: A }]);
        expect(h.f.files.get('W/Books/A.md')).not.toContain('Smuggled');
    });

    it('writes every encoded key when no baseline is known, and asks for no move', async () => {
        const h = harness({ 'W/Books/A.md': '---\nmyKey: 1\n---\n' });
        expect(await h.write({ id: 'Books/A', title: 'A', rating: 2 })).toBe('written');
        expect(h.f.files.get('W/Books/A.md')).toBe('---\nmyKey: 1\nName: A\nRating: 2\n---\n');
        expect(h.calls).toEqual(['baselineOf', 'prepare', 'afterWrite']);
    });

    it('writes nothing when nothing differs and hands the copy to the manager', async () => {
        const h = harness({ 'W/Books/A.md': A }, { baseline: stored() });
        let modifies = 0;
        h.f.app.vault.on('modify', () => { modifies++; });
        const entry = stored();
        expect(await h.write(entry)).toBe('unchanged');
        await new Promise((r) => setTimeout(r, 20));
        expect(modifies).toBe(0);
        expect(h.f.files.get('W/Books/A.md')).toBe(A);
        expect(h.calls).toEqual(['baselineOf', 'movedPath', 'prepare', 'unchanged']);
        expect(getBaseline(entry)).toBeUndefined();
    });

    it('reports a note it cannot update and leaves the copy without a baseline', async () => {
        const h = harness({ 'W/Books/A.md': A }, { baseline: stored() });
        vi.spyOn(h.f.app.fileManager, 'processFrontMatter').mockRejectedValueOnce(Object.assign(new Error('bad yaml'), { name: 'YAMLParseError' }));
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const entry = { id: 'Books/A', title: 'A', rating: 3 };
        expect(await h.write(entry)).toBe('unreadable');
        expect(h.f.files.get('W/Books/A.md')).toBe(A);
        expect(h.notices).toEqual([['invalid-yaml', 'A']]);
        expect(h.calls).toEqual(['baselineOf', 'movedPath', 'prepare']);
        expect(getBaseline(entry)).toBeUndefined();
    });

    it('gives a copy that is not the live one a baseline of what it just wrote', async () => {
        const h = harness({ 'W/Books/A.md': A }, { baseline: stored(), live: false });
        const entry = { id: 'Books/A', title: 'A', rating: 3 };
        await h.write(entry);
        expect(getBaseline(entry)).toEqual({ id: 'Books/A', title: 'A', rating: 3 });
        expect(getBaseline(entry)).not.toBe(entry);
    });

    it('leaves the baseline of the live copy to the manager', async () => {
        const h = harness({ 'W/Books/A.md': A }, { baseline: stored(), live: true });
        const entry = { id: 'Books/A', title: 'A', rating: 3 };
        await h.write(entry);
        expect(getBaseline(entry)).toBeUndefined();
    });
});

describe('writeEntry: a move', () => {
    it('renames the note, re-keys, then gives the entry its new id and writes to the moved note', async () => {
        const idsAtMove: string[] = [];
        const entry = { id: 'Books/A', title: 'B', rating: 2 };
        const h = harness({ 'W/Books/A.md': A }, {
            baseline: stored(),
            hooks: { moveId: (from, to) => { idsAtMove.push(`${from} -> ${to} while the entry is ${entry.id}`); } },
        });
        expect(await h.write(entry)).toBe('written');
        expect(idsAtMove).toEqual(['Books/A -> Books/B while the entry is Books/A']);
        expect(entry.id).toBe('Books/B');
        expect(h.f.files.has('W/Books/A.md')).toBe(false);
        expect(h.f.files.get('W/Books/B.md')).toBe('---\nName: B\nRating: 2\nmyKey: 1\n---\nbody\n');
        expect(h.calls).toEqual(['baselineOf', 'movedPath', 'prepare', 'afterWrite']);
        expect(h.written[0]?.noteAtThatMoment).toBe(A);
    });

    it('creates the folder of the target first', async () => {
        const h = harness({ 'W/Books/A.md': A }, { baseline: stored(), hooks: { movedPath: () => 'W/Shelf/B.md' } });
        const createFolder = vi.spyOn(h.f.app.vault, 'createFolder');
        const entry = { id: 'Books/A', title: 'B', rating: 1 };
        await h.write(entry);
        expect(createFolder).toHaveBeenCalledWith('W/Shelf');
        expect(h.f.files.has('W/Shelf/B.md')).toBe(true);
        expect(entry.id).toBe('Shelf/B');
    });

    it('keeps the note where it is when the target is taken, reports it, and still writes', async () => {
        const h = harness({ 'W/Books/A.md': A, 'W/Books/B.md': 'other' }, { baseline: stored() });
        const entry = { id: 'Books/A', title: 'B', rating: 1 };
        expect(await h.write(entry)).toBe('written');
        expect(entry.id).toBe('Books/A');
        expect(h.f.files.get('W/Books/B.md')).toBe('other');
        expect(h.f.files.get('W/Books/A.md')).toContain('Name: B');
        expect(h.notices).toEqual([['target-exists', 'W/Books/B.md']]);
        expect(h.calls).toEqual(['baselineOf', 'movedPath', 'prepare', 'afterWrite']);
    });

    it('does nothing for a target that is where the note already is', async () => {
        const h = harness({ 'W/Books/A.md': A }, { baseline: stored(), hooks: { movedPath: () => 'W/Books/A.md' } });
        const rename = vi.spyOn(h.f.app.fileManager, 'renameFile');
        await h.write({ id: 'Books/A', title: 'A', rating: 3 });
        expect(rename).not.toHaveBeenCalled();
        expect(h.notices).toEqual([]);
    });
});

describe('rewriteOwnedKeys', () => {
    const OWNED = ['Name', 'Rating', 'Review', 'Status'];

    it('sets what the encoder gives and deletes the owned keys it omits', () => {
        const raw: Record<string, unknown> = { Name: 'old', Review: 'stale', myKey: 1 };
        rewriteOwnedKeys(raw, OWNED, { Name: 'A', Rating: 3 }, new Set());
        expect(raw).toEqual({ Name: 'A', myKey: 1, Rating: 3 });
    });

    it('never touches a key it does not own, whatever the encoder gives', () => {
        const raw: Record<string, unknown> = { myKey: 1, 'Custom F': 'x' };
        rewriteOwnedKeys(raw, OWNED, { Name: 'A', myKey: 2, 'Custom F': 'y' }, new Set());
        expect(raw).toEqual({ myKey: 1, 'Custom F': 'x', Name: 'A' });
    });

    it('leaves a kept key that the note has as it is, given or omitted', () => {
        const raw: Record<string, unknown> = { Rating: 'great', Review: 'unreadable' };
        rewriteOwnedKeys(raw, OWNED, { Rating: 3 }, new Set(['Rating', 'Review']));
        expect(raw).toEqual({ Rating: 'great', Review: 'unreadable' });
    });

    it('fills a kept key that the note lacks, and does not invent one the encoder omits', () => {
        const raw: Record<string, unknown> = {};
        rewriteOwnedKeys(raw, OWNED, { Rating: 3 }, new Set(['Rating', 'Review']));
        expect(raw).toEqual({ Rating: 3 });
    });
});

describe('dropOldId', () => {
    interface Slot { src: { id: string }; view: { id: string } }
    const slot = (id: string): Slot => ({ src: { id }, view: { id } });
    const state = (pending: string[]) => {
        const removed: string[] = [];
        return {
            removed,
            index: { removeLocal: (id: string) => { removed.push(id); } },
            views: new Map<string, Slot>([['Books/A', slot('Books/A')], ['Books/C', slot('Books/C')]]),
            dirty: new Set(pending),
        };
    };

    it('drops the index entry and the view of the old id', () => {
        const s = state([]);
        dropOldId(s, 'Books/A', 'Books/B');
        expect(s.removed).toEqual(['Books/A']);
        expect([...s.views.keys()]).toEqual(['Books/C']);
        expect([...s.dirty]).toEqual([]);
    });

    it('moves a pending id to the new id and leaves other pending ids alone', () => {
        const s = state(['Books/A', 'Books/C']);
        dropOldId(s, 'Books/A', 'Books/B');
        expect([...s.dirty].sort()).toEqual(['Books/B', 'Books/C']);
    });

    it('moves the view of a pending id to the new id, same object, carrying the new id', () => {
        const s = state(['Books/A']);
        const view = s.views.get('Books/A')!.view;
        dropOldId(s, 'Books/A', 'Books/B');
        expect(s.views.has('Books/A')).toBe(false);
        expect(s.views.get('Books/B')!.view).toBe(view);
        expect(view.id).toBe('Books/B');
        expect(s.views.get('Books/B')!.src.id).toBe('Books/B');
    });
});

describe('registerRenameFollow', () => {
    interface Slot { src: { id: string }; view: { id: string } }
    const slot = (id: string): Slot => ({ src: { id }, view: { id } });

    function follow(pending: string[]) {
        const f = createFakeApp({ 'W/Series/A.md': '', 'W/Series/C.md': '' });
        const removed: string[] = [];
        const held = {
            index: { removeLocal: (id: string) => { removed.push(id); } },
            views: new Map<string, Slot>([['Series/A', slot('Series/A')], ['Series/C', slot('Series/C')]]),
            dirty: new Set(pending),
        };
        const refs: unknown[] = [];
        registerRenameFollow(f.app.vault, (ref) => { refs.push(ref); }, held, () => new VaultLayout('W'));
        return { f, held, removed, refs };
    }

    it('re-keys a renamed note with a pending edit', async () => {
        const r = follow(['Series/A']);
        expect(r.refs).toHaveLength(1);
        r.f.externalRename('W/Series/A.md', 'W/Anime/A.md');
        await Promise.resolve();
        expect([...r.held.dirty]).toEqual(['Anime/A']);
        expect(r.held.views.get('Anime/A')?.view.id).toBe('Anime/A');
        expect(r.removed).toEqual(['Series/A']);
    });

    it('ignores notes without a pending edit and moves out of the type folders', async () => {
        const r = follow(['Series/C']);
        r.f.externalRename('W/Series/A.md', 'W/Series/B.md');
        r.f.externalRename('W/Series/C.md', 'W/Elsewhere/C.md');
        await Promise.resolve();
        expect([...r.held.dirty]).toEqual(['Series/C']);
        expect(r.removed).toEqual([]);
    });
});

describe('deleteEntryNote', () => {
    it('trashes the note and forgets the id', async () => {
        const f = createFakeApp({ 'W/Movie/A.md': 'a', 'W/Movie/B.md': 'b' });
        const removed: string[] = [];
        const held = {
            index: { removeLocal: (id: string) => { removed.push(id); } },
            views: new Map([['Movie/A', { src: { id: 'Movie/A' }, view: { id: 'Movie/A' } }]]),
            dirty: new Set(['Movie/A']),
        };
        await deleteEntryNote(f.app.vault, f.app.fileManager, new VaultLayout('W'), held, 'Movie/A');
        expect([...f.files.keys()]).toEqual(['W/Movie/B.md']);
        expect(removed).toEqual(['Movie/A']);
        expect(held.views.size).toBe(0);
        expect(held.dirty.size).toBe(0);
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
