import { describe, it, expect } from 'vitest';
import { createFakeApp } from '../../../test/helpers/fakeApp';
import { DEFAULT_ROOT, TYPE_FOLDERS, VaultLayout, detectRoot } from './VaultLayout';

const makeLayout = ({ root }: { root: string }): VaultLayout => new VaultLayout(root);
const l = makeLayout({ root: 'Journal/Hoard' });
const WATCH = ['Movie', 'Series', 'Anime'] as const;

describe('VaultLayout', () => {
    it('maps the three fixed type folders to ids', () => {
        const layout = makeLayout({ root: 'Hoard' });
        expect(layout.idOf('Hoard/Series/Dark.md', WATCH)).toBe('Series/Dark');
        expect(layout.pathOf('Movie/Heat')).toBe('Hoard/Movie/Heat.md');
        expect(layout.idOf('Hoard/TV Show/Dark.md', WATCH)).toBeUndefined();
    });

    it('has exactly the folders Movie, Series, Anime and Comics, below the default root Hoard', () => {
        expect(TYPE_FOLDERS).toEqual(['Movie', 'Series', 'Anime', 'Comics', 'Books']);
        expect(DEFAULT_ROOT).toBe('Hoard');
    });

    it('classifies entries of the type folders', () => {
        expect(l.classify('Journal/Hoard/Movie/Hocus Pocus.md', WATCH)).toEqual({ id: 'Movie/Hocus Pocus', type: 'Movie' });
        expect(l.classify('Journal/Hoard/Anime/Frieren.md', WATCH)).toEqual({ id: 'Anime/Frieren', type: 'Anime' });
    });

    it('classifies only into the folders asked for', () => {
        const layout = new VaultLayout('Hoard');
        expect(layout.classify('Hoard/Comics/Solo.md', ['Comics'])).toEqual({ id: 'Comics/Solo', type: 'Comics' });
        expect(layout.classify('Hoard/Comics/Solo.md', ['Movie', 'Series', 'Anime'])).toBeNull();
        expect(layout.idOf('Hoard/Comics/Solo.md', WATCH)).toBeUndefined();
        expect(layout.idOf('Hoard/Comics/Solo.md', ['Comics'])).toBe('Comics/Solo');
    });

    it('ignores non-entries', () => {
        for (const p of ['Journal/Hoard/Hoard.base', 'Journal/Hoard/History.md', 'Journal/Hoard/Books/Dune.md',
            'Journal/Hoard/Movie/sub/X.md', 'Journal/Hoard/Movie/x.png', 'Journal/Hoard/Unknown/X.md', 'Other/Movie/X.md'])
            expect(l.classify(p, WATCH)).toBeNull();
    });

    it('maps ids and paths', () => {
        expect(l.pathOf('Movie/Hocus Pocus')).toBe('Journal/Hoard/Movie/Hocus Pocus.md');
        expect(l.idFromPath('Journal/Hoard/Movie/Hocus Pocus.md')).toBe('Movie/Hocus Pocus');
        expect(l.idFromPath('Journal/Hoard/Shelf/X.md')).toBe('Shelf/X');
        expect(l.folderFor('Series')).toBe('Journal/Hoard/Series');
        expect(l.basePath).toBe('Journal/Hoard/Hoard.base');
    });

    it('works with the vault root as root', () => {
        const top = makeLayout({ root: '' });
        expect(top.idOf('Series/Dark.md', WATCH)).toBe('Series/Dark');
        expect(top.pathOf('Series/Dark')).toBe('Series/Dark.md');
        expect(top.idFromPath('Series/Dark.md')).toBe('Series/Dark');
        expect(top.basePath).toBe('Hoard.base');
        expect(top.folderFor('Movie')).toBe('Movie');
        expect(top.classify('Anime/Frieren.md', WATCH)).toEqual({ id: 'Anime/Frieren', type: 'Anime' });
        expect(top.classify('Notes/Frieren.md', WATCH)).toBeNull();
        expect(top.classify('Hoard.base', WATCH)).toBeNull();
    });

    it('takes "/" (what normalizePath makes of the vault root) as the vault root', () => {
        const top = makeLayout({ root: '/' });
        expect(top.root).toBe('');
        expect(top.idOf('Series/Dark.md', WATCH)).toBe('Series/Dark');
        expect(top.pathOf('Movie/Heat')).toBe('Movie/Heat.md');
    });

    it('finds the first hoard base', () => {
        expect(VaultLayout.findRoot([{ path: 'b/Hoard.base', hasHoardKey: true }, { path: 'a/X.base', hasHoardKey: false },
            { path: 'a/Hoard.base', hasHoardKey: true }])).toBe('a');
        expect(VaultLayout.findRoot([{ path: 'Hoard.base', hasHoardKey: true }])).toBe('');
        expect(VaultLayout.findRoot([])).toBeNull();
    });
});

describe('detectRoot', () => {
    it('is the folder of the first .base with a hoard block', async () => {
        const { app } = createFakeApp({
            'A/Other.base': 'views: []\n',
            'Media/Hoard.base': 'hoard:\n  version: 1\n',
            'Media/Series/Dark.md': '',
        });
        expect(await detectRoot(app.vault)).toBe('Media');
    });

    it('is null without such a base', async () => {
        const { app } = createFakeApp({ 'A/Other.base': 'views: []\n' });
        expect(await detectRoot(app.vault)).toBeNull();
    });
});
