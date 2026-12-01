import { describe, it, expect } from 'vitest';
import { createFakeApp } from '../../../test/helpers/fakeApp';
import { DEFAULT_ROOT, TYPE_FOLDERS, VaultLayout, detectBase } from './VaultLayout';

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
        expect(VaultLayout.findBase([{ path: 'b/Hoard.base', hasHoardKey: true }, { path: 'a/X.base', hasHoardKey: false },
            { path: 'a/Hoard.base', hasHoardKey: true }])).toBe('a/Hoard.base');
        expect(VaultLayout.findBase([{ path: 'Hoard.base', hasHoardKey: true }])).toBe('Hoard.base');
        expect(VaultLayout.findBase([])).toBeNull();
    });
});

describe('findBase', () => {
    const b = (path: string, hasHoardKey = true) => ({ path, hasHoardKey });

    it('accepts a base of any name', () => {
        expect(VaultLayout.findBase([b('Media/Movies.base')])).toBe('Media/Movies.base');
        expect(VaultLayout.findBase([b('Movies.base')])).toBe('Movies.base');
        expect(VaultLayout.findBase([b('a/X.base', false)])).toBeNull();
    });

    it('prefers Hoard.base in the root over a copy that sorts first', () => {
        expect(VaultLayout.findBase([b('Hoard/Hoard.base'), b('Hoard/Hoard 1.base')])).toBe('Hoard/Hoard.base');
    });

    it('prefers a renamed base over its copy that sorts first (#33)', () => {
        expect(VaultLayout.findBase([b('Hoard/Movies.base'), b('Hoard/Movies 1.base')])).toBe('Hoard/Movies.base');
        expect(VaultLayout.findBase([b('Movies.base'), b('Movies 2.base'), b('Movies 1.base')])).toBe('Movies.base');
    });

    it('takes a numbered name when there is no original next to it', () => {
        expect(VaultLayout.findBase([b('Hoard/Movies 1.base'), b('Hoard/Movies.base', false)])).toBe('Hoard/Movies 1.base');
    });

    it('ignores a Hoard.base without a hoard key', () => {
        expect(VaultLayout.findBase([b('Hoard/Hoard.base', false), b('Hoard/Movies.base')])).toBe('Hoard/Movies.base');
    });

    it('picks the base only from the root folder, not from below it', () => {
        // root = "A": A/Z.base sorts before A/sub/Hoard.base
        expect(VaultLayout.findBase([b('A/sub/Hoard.base'), b('A/Z.base')])).toBe('A/Z.base');
    });
});

describe('fromBasePath', () => {
    it('splits folder and file name', () => {
        const l = VaultLayout.fromBasePath('Media/Movies.base');
        expect(l.root).toBe('Media');
        expect(l.baseName).toBe('Movies.base');
        expect(l.basePath).toBe('Media/Movies.base');
    });

    it('handles the vault root', () => {
        const l = VaultLayout.fromBasePath('Movies.base');
        expect(l.root).toBe('');
        expect(l.basePath).toBe('Movies.base');
    });

    it('defaults to Hoard.base', () => {
        expect(new VaultLayout('Hoard').basePath).toBe('Hoard/Hoard.base');
        expect(new VaultLayout('Hoard').baseName).toBe('Hoard.base');
    });
});

describe('detectBase', () => {
    it('is the first .base with a hoard block', async () => {
        const { app } = createFakeApp({
            'A/Other.base': 'views: []\n',
            'Media/Hoard.base': 'hoard:\n  version: 1\n',
            'Media/Series/Dark.md': '',
        });
        expect(await detectBase(app.vault)).toBe('Media/Hoard.base');
    });

    it('is null without such a base', async () => {
        const { app } = createFakeApp({ 'A/Other.base': 'views: []\n' });
        expect(await detectBase(app.vault)).toBeNull();
    });

    it('accepts any name', async () => {
        const { app } = createFakeApp({ 'Media/Movies.base': 'hoard:\n  version: 1\n' });
        expect(await detectBase(app.vault)).toBe('Media/Movies.base');
    });
});
