import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { BOOK_PROPS, bookFromProps } from "../modules/books/domain/entryProps";
import { BOOK_STATUSES } from "../modules/books/domain/model";
import { percentOf } from "../shared/domain/progress";
import { bookProgress } from "../modules/books/domain/progress";
import { workIdOf } from "../modules/books/domain/sourceKey";
import { COMIC_PROPS, comicFromProps } from "../modules/comics/domain/entryProps";
import { COMIC_STATUSES } from "../modules/comics/domain/model";
import { trackingMode } from "../modules/comics/domain/progress";
import { defaultSettings } from "../modules/settings/domain/defaults";
import { validateSettings } from "../modules/settings/domain/validate";
import { PROPS, entryFromProps } from "../modules/watchlist/domain/entryProps";
import { WATCH_STATUSES, type WatchType } from "../modules/watchlist/domain/model";
import { SOURCE_KINDS } from "../shared/api/comicTypes";
import { readHoardBlock } from "../shared/storage/baseFile";

const doc = readFileSync("skills/hoard-migrate/references/note-format.md", "utf8");

// Season field names are not exported; kept as literals.
const SEASON_FIELDS = ["Episodes", "MAL ID", "Name", "Release Date", "Skipped", "Watched"];

// Volume field names are not exported; kept as literals.
const VOLUME_FIELDS = ["Name", "Read", "Release Date"];

const section = (heading: string): string => doc.split(/^## /m).find((s) => s.startsWith(heading)) ?? "";

/** First-column backticked names of the table under a `## heading`. */
function tableNames(heading: string): string[] {
    return [...section(heading).matchAll(/^\|\s*`([^`]+)`/gm)].map((m) => m[1] ?? "");
}

const yamlBlocks = (heading: string): string[] =>
    [...section(heading).matchAll(/```yaml\n([\s\S]*?)```/g)].map((m) => m[1] ?? "");

const yamlIO = { parse: (src: string): unknown => parse(src), stringify: (): string => "" };

/** The block's settings (without `version`) validated; ok when the block is readable and no value fell back. */
function readMinimalBase(base: string): { ok: boolean } {
    const block = readHoardBlock(base, yamlIO);
    if (!block || typeof block.version !== "number") return { ok: false };
    const { version: _version, ...stored } = block;
    const settings: Record<string, unknown> = { ...validateSettings(stored) };
    const known = Object.keys(defaultSettings());
    const kept = Object.entries(stored).every(([k, v]) => known.includes(k) && JSON.stringify(settings[k]) === JSON.stringify(v));
    return { ok: kept };
}

/** An example's frontmatter read like a note of its type folder. */
function readExample(block: string) {
    const props: unknown = parse(block.replace(/^---\n/, "").replace(/\n---\s*$/, ""));
    const type = (props as { Type: WatchType }).Type;
    return entryFromProps(`${type}/Example`, type, props);
}

/** A comic example's frontmatter read like a note in `Comics/`. */
function readComicExample(block: string) {
    return comicFromProps("Comics/Example", parse(block.replace(/^---\n/, "").replace(/\n---\s*$/, "")));
}

/** A book example's frontmatter read like a note in `Books/`. */
function readBookExample(block: string) {
    return bookFromProps("Books/Example", parse(block.replace(/^---\n/, "").replace(/\n---\s*$/, "")));
}

describe("note-format.md", () => {
    it("lists exactly the properties the plugin reads", () => {
        expect(tableNames("Properties").sort()).toEqual([...Object.values(PROPS)].sort());
    });
    it("lists exactly the comic properties the plugin reads", () => {
        expect(tableNames("Comic properties").sort()).toEqual([...Object.values(COMIC_PROPS)].sort());
    });
    it("lists exactly the book properties the plugin reads", () => {
        expect(tableNames("Book properties").sort()).toEqual([...Object.values(BOOK_PROPS)].sort());
    });
    it("lists exactly the book statuses", () => {
        const listed = [...section("Book status values").matchAll(/^- `([^`]+)`$/gm)].map((m) => m[1]);
        expect(listed).toEqual([...BOOK_STATUSES]);
    });
    it("lists exactly the volume fields", () => {
        expect(tableNames("Volumes").sort()).toEqual(VOLUME_FIELDS);
    });
    it("lists exactly the comic statuses", () => {
        const listed = [...section("Comic status values").matchAll(/^- `([^`]+)`$/gm)].map((m) => m[1]);
        expect(listed).toEqual([...COMIC_STATUSES]);
    });
    it("lists exactly the watchlist statuses", () => {
        const listed = [...section("Status values").matchAll(/^- `([^`]+)`$/gm)].map((m) => m[1]);
        expect(listed).toEqual([...WATCH_STATUSES]);
    });
    it("names exactly the source kinds a category can be set for", () => {
        const row = section("Base file").split("\n").find((l) => l.startsWith("| `sourceKindCategories`")) ?? "";
        const kinds = [...(/\(([^)]*)\)/.exec(row)?.[1] ?? "").matchAll(/`([^`]+)`/g)].map((m) => m[1]);
        expect(kinds).toEqual([...SOURCE_KINDS]);
    });
    it("lists exactly the season fields", () => {
        expect(tableNames("Seasons").sort()).toEqual(SEASON_FIELDS);
    });
    it("lists exactly the keys of the hoard block", () => {
        expect(tableNames("Base file").sort()).toEqual(["version", ...Object.keys(defaultSettings())].sort());
    });
    it("ships a minimal base the plugin reads without falling back", () => {
        expect(yamlBlocks("Minimal base")).toHaveLength(1);
        expect(readMinimalBase(yamlBlocks("Minimal base")[0] ?? "")).toEqual({ ok: true });
    });
    it("ships examples the entry reader accepts", () => {
        const [movie, series] = yamlBlocks("Examples").map(readExample);
        expect(yamlBlocks("Examples")).toHaveLength(2);
        expect(movie?.status).toBe("Completed");
        expect(movie?.name).toBe("Alien");
        expect(series?.status).toBe("Watching");
        expect(series?.seasons.length).toBeGreaterThan(1);
    });
    it("ships comic examples the comic reader accepts, one per mode", () => {
        const [chapters, volumes] = yamlBlocks("Comic examples").map(readComicExample);
        expect(yamlBlocks("Comic examples")).toHaveLength(2);
        for (const block of yamlBlocks("Comic examples")) expect(block).not.toMatch(/^Type:/m);
        expect(chapters).toMatchObject({ name: "Ember Road", status: "Reading", chaptersRead: 12, totalChapters: 40 });
        expect(chapters && trackingMode(chapters)).toBe("chapters");
        expect(volumes).toMatchObject({ name: "Paper Lanterns", status: "Reading" });
        expect(volumes?.volumes).toHaveLength(4);
        expect(volumes && trackingMode(volumes)).toBe("volumes");
    });
    it("ships a book example the book reader accepts", () => {
        const blocks = yamlBlocks("Book examples");
        expect(blocks).toHaveLength(1);
        for (const block of blocks) expect(block).not.toMatch(/^Type:/m);
        const book = readBookExample(blocks[0] ?? "");
        expect(book).toMatchObject({ name: "Salt and Signal", status: "Reading", pagesRead: 120, totalPages: 380, isbn: "9780000000002" });
        expect(workIdOf(book)).toBe("OL12345W");
        expect(percentOf(bookProgress(book))).toBe(32);
    });
    it("has the fixed headings and stays inside its folder", () => {
        const headings = [...doc.matchAll(/^## (.+)$/gm)].map((m) => m[1]);
        expect(headings).toEqual([
            "Folders and types",
            "Properties",
            "Seasons",
            "Status values",
            "Calculated values",
            "Comic properties",
            "Volumes",
            "Comic status values",
            "Comic calculated values",
            "Book properties",
            "Book status values",
            "Book calculated values",
            "Base file",
            "Minimal base",
            "Examples",
            "Comic examples",
            "Book examples",
        ]);
        expect(doc).not.toMatch(/\bsrc\/|\bdocs\/|\]\(\.\.|\]\(\//);
    });
});
