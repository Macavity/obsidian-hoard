import { describe, it, expect, vi } from 'vitest';
import { parse, stringify } from 'yaml';
import { createFakeApp } from '../../../test/helpers/fakeApp';
import { VaultLayout } from './VaultLayout';
import { SharedConfigStore } from './SharedConfigStore';
import type { Notify } from './storageTypes';

const yaml = { parse, stringify };
const KEYS = ['statuses', 'halfStarRatings', 'episodeNumbering', 'autoCompleteOnLastEpisode'];
const mk = (files: Record<string, string>, notify?: Notify) => {
    const f = createFakeApp(files);
    const s = new SharedConfigStore(f.app.vault, () => new VaultLayout('W'), yaml, KEYS, undefined, notify);
    return { f, s };
};
const tick = (): Promise<unknown> => new Promise(r => setTimeout(r, 0));

describe('SharedConfigStore', () => {
    it('writes only the shared keys it was given, never secrets', async () => {
        const { f, s } = mk({ 'W/Hoard.base': 'filters:\n  and:\n    - file.inFolder("W")\n' });
        await s.load();
        await s.update({ statuses: [{ name: 'A', color: '#000' }], tmdbApiKey: 'SECRET' });
        expect(f.files.get('W/Hoard.base')).not.toContain('SECRET');
        expect(s.get().settings.statuses).toEqual([{ name: 'A', color: '#000' }]);
    });
    it('ignores keys outside the shared list on read, and keeps them in the file on write', async () => {
        const { f, s } = mk({ 'W/Hoard.base': 'hoard:\n  version: 1\n  futureKey: 1\n' });
        await s.load();
        expect(s.get().settings).not.toHaveProperty('futureKey');
        await s.update({ halfStarRatings: true });
        const out = f.files.get('W/Hoard.base');
        expect(out).toContain('futureKey: 1');
        expect(out).toContain('halfStarRatings: true');
    });
    it('keeps everything around the block byte-identical', async () => {
        const head = 'filters:\n  and:\n    - file.inFolder("W")\n    - status != "Dropped"\n';
        const tail = 'views:\n  - type: table\n    name: All   # user comment\n';
        const { f, s } = mk({ 'W/Hoard.base': `${head}hoard:\n  version: 1\n  halfStarRatings: true\n${tail}` });
        await s.load();
        await s.update({ halfStarRatings: false });
        expect(f.files.get('W/Hoard.base')).toBe(`${head}hoard:\n  version: 1\n  halfStarRatings: false\n${tail}`);
    });
    it('fixes a stale inFolder line', async () => {
        const { f, s } = mk({ 'W/Hoard.base': 'filters:\n  and:\n    - file.inFolder("Old")\n' });
        expect(await s.ensureFilter()).toBe('fixed');
        expect(f.files.get('W/Hoard.base')).toContain('file.inFolder("W")');
        expect(await s.ensureFilter()).toBe('ok');
    });
    it('reports missing base / filter', async () => {
        expect((await mk({}).s.ensureFilter())).toBe('missing');
        expect((await mk({ 'W/Hoard.base': 'views: []\n' }).s.ensureFilter())).toBe('missing');
    });
    it('reloads on external change', async () => {
        const { f, s } = mk({ 'W/Hoard.base': 'hoard:\n  version: 1\n' });
        await s.load(); s.start();
        const cb = vi.fn(); s.onChange(cb);
        f.externalWrite('W/Hoard.base', 'hoard:\n  version: 1\n  halfStarRatings: true\n');
        await tick();
        expect(cb).toHaveBeenCalled();
        expect(s.get().settings.halfStarRatings).toBe(true);
    });
    it('ignores changes to other files and to an unreadable block', async () => {
        const { f, s } = mk({ 'W/Hoard.base': 'hoard:\n  version: 1\n', 'W/Movie/A.md': '' });
        await s.load(); s.start();
        const cb = vi.fn(); s.onChange(cb);
        f.externalWrite('W/Movie/A.md', 'x');
        f.externalWrite('W/Hoard.base', 'hoard:\n  : [\n');
        await tick();
        expect(cb).not.toHaveBeenCalled();
    });
    it('stops listening after stop()', async () => {
        const { f, s } = mk({ 'W/Hoard.base': 'hoard:\n  version: 1\n' });
        await s.load(); s.start(); s.stop();
        const cb = vi.fn(); s.onChange(cb);
        f.externalWrite('W/Hoard.base', 'hoard:\n  version: 1\n  halfStarRatings: true\n');
        await tick();
        expect(cb).not.toHaveBeenCalled();
    });
    it('hands its event refs to register', () => {
        const f = createFakeApp({});
        const register = vi.fn();
        new SharedConfigStore(f.app.vault, () => new VaultLayout('W'), yaml, KEYS, register).start();
        expect(register).toHaveBeenCalledTimes(4);
    });
    it('ignores the echo of its own writes', async () => {
        const { s } = mk({ 'W/Hoard.base': 'hoard:\n  version: 1\n' });
        await s.load(); s.start();
        const cb = vi.fn(); s.onChange(cb);
        await s.update({ halfStarRatings: true });
        await tick();
        expect(cb).not.toHaveBeenCalled();
    });
    it('creates a base with the shared keys only', async () => {
        const { f, s } = mk({});
        await s.createBase({ halfStarRatings: true, steamId: 'X' });
        const out = f.files.get('W/Hoard.base');
        expect(out).toContain('file.inFolder("W")');
        expect(out).toContain('version: 1');
        expect(out).toContain('halfStarRatings: true');
        expect(out).not.toContain('steamId');
        expect(s.get().settings.halfStarRatings).toBe(true);
    });
    it('patches only the given keys and keeps foreign keys of the current block', async () => {
        const { f, s } = mk({ 'W/Hoard.base': 'hoard:\n  version: 1\n  halfStarRatings: true\n  futureKey: 7\n' });
        await s.load();
        // a sync arrived after load: the file holds a newer value for a key we do not touch
        f.externalWrite('W/Hoard.base', 'hoard:\n  version: 1\n  halfStarRatings: false\n  futureKey: 8\n');
        await s.update({ episodeNumbering: 'absolute' });
        const out = f.files.get('W/Hoard.base');
        expect(out).toContain('halfStarRatings: false');
        expect(out).toContain('futureKey: 8');
        expect(out).toContain('episodeNumbering: absolute');
    });
    it('adds a block to a base that has none', async () => {
        const { f, s } = mk({ 'W/Hoard.base': 'views: []\n' });
        await s.load();
        await s.update({ halfStarRatings: true });
        expect(f.files.get('W/Hoard.base')).toBe('views: []\nhoard:\n  version: 1\n  halfStarRatings: true\n');
    });
    it('does not write with an empty patch or an unreadable block, and says so', async () => {
        const src = 'hoard:\n  version: 1\n  statuses: [\n';
        const notify = vi.fn();
        const { f, s } = mk({ 'W/Hoard.base': src }, notify);
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        await s.load();
        await s.update({});
        expect(notify).not.toHaveBeenCalled();
        await s.update({ halfStarRatings: true });
        expect(f.files.get('W/Hoard.base')).toBe(src);
        expect(notify).toHaveBeenCalledWith('config-unreadable', 'Hoard.base');
        warn.mockRestore();
    });
    it('diff returns only changed shared keys', async () => {
        const { s } = mk({ 'W/Hoard.base': 'hoard:\n  version: 1\n  halfStarRatings: true\n  statuses:\n    - color: "#000"\n      name: A\n' });
        await s.load();
        expect(s.diff({ halfStarRatings: true, autoCompleteOnLastEpisode: false, tmdbApiKey: 'x' }))
            .toEqual({ autoCompleteOnLastEpisode: false });
        // key order inside a value does not count as a change
        expect(s.diff({ statuses: [{ name: 'A', color: '#000' }] })).toEqual({});
    });
    it('creates a deferred base on the first write only', async () => {
        const { f, s } = mk({});
        const create = vi.fn(async () => { await s.createBase({}); });
        s.deferBase({ create });
        await s.update({});
        expect(create).not.toHaveBeenCalled();
        await s.update({ halfStarRatings: true });
        expect(create).toHaveBeenCalledTimes(1);
        expect(f.files.has('W/Hoard.base')).toBe(true);
    });
    it('keeps a write without base in memory when nothing is deferred', async () => {
        const { f, s } = mk({});
        await s.update({ halfStarRatings: true });
        expect(s.get().settings.halfStarRatings).toBe(true);
        expect(f.files.size).toBe(0);
    });
    it('adopts a base that syncs in while deferred', async () => {
        const { f, s } = mk({});
        const appeared = vi.fn();
        const create = vi.fn();
        s.onRelocate(appeared); s.deferBase({ create }); s.start();
        f.externalWrite('X/Hoard.base', 'views: []\n');
        f.externalWrite('X/Note.md', 'hoard:\n');
        await tick();
        expect(appeared).not.toHaveBeenCalled();
        f.externalWrite('W/Hoard.base', 'hoard:\n  version: 1\n');
        await tick();
        expect(appeared).toHaveBeenCalledTimes(1);
        await s.update({ halfStarRatings: true });
        expect(create).not.toHaveBeenCalled();
    });
    it('adopts a deferred base that a sync fills in with a modify', async () => {
        const { f, s } = mk({ 'X/Hoard.base': '' });
        const appeared = vi.fn();
        s.onRelocate(appeared); s.deferBase({ create: vi.fn() }); s.start();
        f.externalWrite('X/Hoard.base', 'hoard:\n  version: 1\n');
        await tick();
        expect(appeared).toHaveBeenCalledTimes(1);
    });
    it('adopts instead of failing when the base already exists on create', async () => {
        const { f, s } = mk({});
        const appeared = vi.fn();
        const create = vi.fn(() => {
            f.externalWrite('W/Hoard.base', 'hoard:\n  version: 1\n');
            return Promise.reject(new Error('File already exists.'));
        });
        s.onRelocate(appeared); s.deferBase({ create });
        await s.ensureBase();
        expect(appeared).toHaveBeenCalledTimes(1);
    });
    it('keeps the deferred base when create fails otherwise', async () => {
        const { s } = mk({});
        const create = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce(undefined);
        s.deferBase({ create });
        await expect(s.ensureBase()).rejects.toThrow('boom');
        await s.ensureBase();
        expect(create).toHaveBeenCalledTimes(2);
    });
    it('does not update config when the block is unreadable, and retries on the next save', async () => {
        const bad = 'hoard:\n  : [\n';
        const { f, s } = mk({ 'W/Hoard.base': bad });
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        await s.load();
        await s.update({ halfStarRatings: true });
        expect(s.get().settings.halfStarRatings).toBeUndefined();
        expect(s.diff({ halfStarRatings: true })).toEqual({ halfStarRatings: true });
        f.files.set('W/Hoard.base', 'hoard:\n  version: 1\n');
        await s.update({ halfStarRatings: true });
        expect(f.files.get('W/Hoard.base')).toContain('halfStarRatings: true');
        expect(s.get().settings.halfStarRatings).toBe(true);
        warn.mockRestore();
    });
    it('filters on the whole vault for a base in the vault root', async () => {
        const root = (files: Record<string, string>) => {
            const f = createFakeApp(files);
            return { f, s: new SharedConfigStore(f.app.vault, () => new VaultLayout(''), yaml, KEYS) };
        };
        const created = root({});
        await created.s.createBase({ halfStarRatings: true });
        expect(created.f.files.get('Hoard.base')).toContain('file.inFolder("/")');
        expect(await created.s.ensureFilter()).toBe('ok');
        expect(await root({ 'Hoard.base': 'filters:\n  and:\n    - file.inFolder("")\n' }).s.ensureFilter()).toBe('ok');
        const stale = root({ 'Hoard.base': 'filters:\n  and:\n    - file.inFolder("Old")\n' });
        expect(await stale.s.ensureFilter()).toBe('fixed');
        expect(stale.f.files.get('Hoard.base')).toContain('file.inFolder("/")');
    });
    it('reads, writes and fixes the base the layout names, whatever its name', async () => {
        const f = createFakeApp({ 'M/Movies.base': 'filters:\n  and:\n    - file.inFolder("Old")\nhoard:\n  version: 1\n  halfStarRatings: true\n' });
        const s = new SharedConfigStore(f.app.vault, () => new VaultLayout('M', 'Movies.base'), yaml, KEYS);
        await s.load();
        expect(s.get().settings).toEqual({ halfStarRatings: true });
        await s.update({ episodeNumbering: 'season' });
        expect(f.files.get('M/Movies.base')).toContain('episodeNumbering: season');
        expect(await s.ensureFilter()).toBe('fixed');
        expect(f.files.get('M/Movies.base')).toContain('file.inFolder("M")');
        expect(f.files.has('M/Hoard.base')).toBe(false);
    });
    it('reads only the base the layout names', async () => {
        const { s } = mk({ 'W/Other.base': 'hoard:\n  version: 1\n  halfStarRatings: true\n' });
        await s.load();
        expect(s.baseFile()).toBeNull();
        expect(s.get().settings).toEqual({});
    });
    it('takes the version of the block, and 1 when it has none', async () => {
        expect((await mk({ 'W/Hoard.base': 'hoard:\n  version: 3\n' }).s.load()).version).toBe(3);
        expect((await mk({ 'W/Hoard.base': 'hoard:\n  halfStarRatings: true\n' }).s.load()).version).toBe(1);
    });
    describe('relocate events', () => {
        const base = 'filters:\n  and:\n    - file.inFolder("W")\nhoard:\n  version: 1\n';
        it('fires when the base is renamed', async () => {
            const { f, s } = mk({ 'W/Hoard.base': base });
            const cb = vi.fn(); s.onRelocate(cb); s.start();
            f.externalRename('W/Hoard.base', 'X/Hoard.base'); await tick();
            expect(cb).toHaveBeenCalledTimes(1);
        });
        it('ignores renames of notes', async () => {
            const { f, s } = mk({ 'W/Hoard.base': base, 'W/Movie/A.md': '---\nName: A\n---\n' });
            const cb = vi.fn(); s.onRelocate(cb); s.start();
            f.externalRename('W/Movie/A.md', 'W/Movie/B.md'); await tick();
            expect(cb).not.toHaveBeenCalled();
        });
        it('fires when the current base is deleted, and when a hoard base is then created (sync: delete + create)', async () => {
            const { f, s } = mk({ 'W/Hoard.base': base });
            const cb = vi.fn(); s.onRelocate(cb); s.start();
            f.externalDelete('W/Hoard.base'); await tick();
            expect(cb).toHaveBeenCalledTimes(1);
            f.externalWrite('X/Hoard.base', base); await tick();
            expect(cb).toHaveBeenCalledTimes(2);
        });
        it('does not fire for a deleted base that is not the current one', async () => {
            const { f, s } = mk({ 'W/Hoard.base': base, 'Z/Other.base': 'views: []\n' });
            const cb = vi.fn(); s.onRelocate(cb); s.start();
            f.externalDelete('Z/Other.base'); await tick();
            expect(cb).not.toHaveBeenCalled();
        });
        it('does not fire for a created base without a hoard block', async () => {
            const { f, s } = mk({});
            const cb = vi.fn(); s.onRelocate(cb); s.start();
            f.externalWrite('X/Other.base', 'views: []\n'); await tick();
            expect(cb).not.toHaveBeenCalled();
        });
        it('does not fire for a second hoard base while the current one exists and nothing is deferred', async () => {
            const { f, s } = mk({ 'W/Hoard.base': base });
            const cb = vi.fn(); s.onRelocate(cb); s.start();
            f.externalWrite('Z/Hoard.base', base); await tick();
            expect(cb).not.toHaveBeenCalled();
        });
        it('stops listening on stop', async () => {
            const { f, s } = mk({ 'W/Hoard.base': base });
            const cb = vi.fn(); s.onRelocate(cb); s.start(); s.stop();
            f.externalRename('W/Hoard.base', 'X/Hoard.base'); await tick();
            expect(cb).not.toHaveBeenCalled();
        });
    });
});
