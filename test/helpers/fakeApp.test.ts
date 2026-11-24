import { describe, it, expect, vi } from 'vitest';
import { TFile } from 'obsidian';
import { createFakeApp } from './fakeApp';

const fileAt = (f: ReturnType<typeof createFakeApp>, path: string): TFile => {
    const file = f.app.vault.getAbstractFileByPath(path);
    if (!(file instanceof TFile)) throw new Error(`no file at ${path}`);
    return file;
};

describe('fakeApp', () => {
    it('processFrontMatter keeps the body and fires changed', async () => {
        const f = createFakeApp({ 'A/x.md': '---\na: 1\n---\n\n## Notes\nhi\n' });
        const spy = vi.fn();
        f.app.metadataCache.on('changed', spy);
        const file = fileAt(f, 'A/x.md');
        await f.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => { fm.b = 2; });
        await Promise.resolve();
        expect(f.files.get('A/x.md')).toContain('## Notes\nhi');
        expect(f.app.metadataCache.getFileCache(file)?.frontmatter).toMatchObject({ a: 1, b: 2 });
        expect(spy).toHaveBeenCalledTimes(1);
    });

    it('renames and deletes with events', async () => {
        const f = createFakeApp({ 'A/x.md': 'x' });
        const ren = vi.fn(), del = vi.fn();
        f.app.vault.on('rename', ren); f.app.vault.on('delete', del);
        f.externalRename('A/x.md', 'A/y.md'); f.externalDelete('A/y.md');
        await Promise.resolve();
        expect(ren).toHaveBeenCalledWith(expect.objectContaining({ path: 'A/y.md' }), 'A/x.md');
        expect(del).toHaveBeenCalled();
        expect(f.files.size).toBe(0);
    });

    it('creates a missing block, tolerates invalid yaml, offref works', async () => {
        const f = createFakeApp({ 'B/n.md': 'body\n', 'B/bad.md': '---\na: [\n---\nz' });
        const n = fileAt(f, 'B/n.md');
        expect(f.app.vault.getAbstractFileByPath('B')).toBeTruthy();
        await f.app.fileManager.processFrontMatter(n, (fm: Record<string, unknown>) => { fm.k = 'v'; });
        expect(f.files.get('B/n.md')).toBe('---\nk: v\n---\nbody\n');
        expect(f.app.metadataCache.getFileCache(fileAt(f, 'B/bad.md'))?.frontmatter).toBeUndefined();
        const spy = vi.fn();
        const ref = f.app.vault.on('modify', spy);
        f.app.vault.offref(ref);
        f.externalWrite('B/n.md', 'q');
        await Promise.resolve();
        expect(spy).not.toHaveBeenCalled();
        await f.app.vault.adapter.write('.obsidian/plugins/hoard/data.json', '{}');
        expect(f.adapterFiles.get('.obsidian/plugins/hoard/data.json')).toBe('{}');
        expect(await f.app.vault.adapter.exists('.obsidian/plugins/hoard/data.json')).toBe(true);
    });

    it('rejects processFrontMatter on invalid yaml and leaves the note alone', async () => {
        const f = createFakeApp({ 'B/bad.md': '---\na: [\n---\nz' });
        await expect(f.app.fileManager.processFrontMatter(fileAt(f, 'B/bad.md'), () => undefined)).rejects.toThrow();
        expect(f.files.get('B/bad.md')).toBe('---\na: [\n---\nz');
    });

    it('stores plugin data and secrets in memory', async () => {
        const f = createFakeApp();
        await f.plugin.saveData({ a: 1 });
        expect(await f.plugin.loadData()).toEqual({ a: 1 });
        f.app.secretStorage.setSecret('hoard-x', 'v');
        expect(f.app.secretStorage.getSecret('hoard-x')).toBe('v');
    });
});
