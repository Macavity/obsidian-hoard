import { afterEach, describe, expect, it, vi } from "vitest";
import { stringify } from "yaml";
import { stringifyNote, writerFixture } from "../../../test/helpers/writerFixture";
import type { EntryBase } from "../domain/entry";
import { isRecord } from "../util/isRecord";
import { EntryReader } from "../services/EntryReader";
import { EntryWriter, type EntryWriterSpec } from "./EntryWriter";
import type { Fm } from "./storageTypes";
import { VaultLayout } from "./VaultLayout";

const NOW = new Date("2026-11-24T10:00:00.000Z");
const STAMP = NOW.toISOString();
const HEAT = "Hoard/Movie/Heat.md";
const DARK = "Hoard/Series/Dark.md";

const FOLDERS = ["Movie", "Series", "Anime"] as const;
type Folder = (typeof FOLDERS)[number];

/** A minimal entry of a minimal owner: the base contract plus the folder as its type. */
interface TestEntry extends EntryBase {
    type: Folder;
}

const textOf = (v: unknown): string => (typeof v === "string" ? v : "");

function testFromProps(id: string, type: Folder, props: unknown): TestEntry {
    const p: Fm = isRecord(props) ? props : {};
    return {
        id,
        type,
        name: textOf(p.Name) || id.slice(id.indexOf("/") + 1),
        status: textOf(p.Status),
        rating: typeof p.Rating === "number" ? p.Rating : 0,
        dateStarted: "",
        dateFinished: "",
        dateAdded: "",
        dateModified: textOf(p["Date Modified"]),
        releaseDate: "",
        url: textOf(p.URL),
        cover: textOf(p.Cover),
        category: Array.isArray(p.Category) ? p.Category.map(textOf) : [],
        platform: [],
        favorite: false,
        dateFavorited: "",
        history: [],
    };
}

const optional = (key: string, value: string | readonly string[]): Fm => (value.length > 0 ? { [key]: value } : {});

function testToProps(e: TestEntry): Fm {
    return {
        Name: e.name,
        Type: e.type,
        Status: e.status,
        Rating: e.rating,
        ...optional("URL", e.url),
        ...optional("Cover", e.cover),
        ...optional("Category", e.category),
        "Date Modified": e.dateModified,
    };
}

const SPEC: EntryWriterSpec<TestEntry> = {
    folders: FOLDERS,
    folderOf: (e) => e.type,
    toProps: testToProps,
    dateModifiedProp: "Date Modified",
    stamp: (_before, after, now) => ({ ...after, dateModified: now.toISOString() }),
};

/** A test entry of `type` with plain defaults. */
const entry = (type: Folder, part: Partial<TestEntry> = {}): TestEntry => ({ ...testFromProps(`${type}/x`, type, {}), name: "", ...part });

function make(files: Record<string, string> = {}, root = "Hoard") {
    const layout = new VaultLayout(root);
    return writerFixture<TestEntry, EntryReader<TestEntry, Folder>, EntryWriter<TestEntry>>(files, ({ fake, notify, ensureBase }) => {
        const reader = new EntryReader(fake.app.vault, fake.app.metadataCache, () => layout, FOLDERS, testFromProps);
        return { reader, writer: new EntryWriter(fake.app.vault, fake.app.fileManager, () => layout, reader, SPEC, { stringify }, notify, ensureBase, () => NOW) };
    });
}

/** Changes a note the way a sync or a hand edit does. */
async function outside(f: ReturnType<typeof make>, path: string, from: string, to: string): Promise<void> {
    f.fake.externalWrite(path, f.text(path).replace(from, to));
    await f.settle();
}

/** An error named as the one Obsidian's `processFrontMatter` throws for unreadable YAML. */
function yamlError(): Error {
    const error = new Error("bad yaml");
    error.name = "YAMLParseError";
    return error;
}

/** The next frontmatter update fails the way a note with unreadable YAML does, or with `error`. */
function failNextFrontmatterWrite(f: ReturnType<typeof make>, error: Error = yamlError()): void {
    vi.spyOn(f.fake.app.fileManager, "processFrontMatter").mockRejectedValueOnce(error);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe("EntryWriter.save: changed keys only (R1, R7)", () => {
    it("writes only the properties this edit changed and keeps foreign keys, unreadable values, order and body", async () => {
        const f = make({ [HEAT]: "---\nName: Heat\nMood: cozy\nRating: sehr gut\nStatus: Watching\n---\n\n## Mine\n\nkept\n" });
        const before = f.get("Movie/Heat");
        await f.writer.save(before, { ...before, status: "Dropped" });
        expect(f.text(HEAT)).toBe(`---\nName: Heat\nMood: cozy\nRating: sehr gut\nStatus: Dropped\nDate Modified: ${STAMP}\n---\n\n## Mine\n\nkept\n`);
    });

    it("removes the property of a field set back to empty and leaves Category alone", async () => {
        const f = make({ [HEAT]: "---\nName: Heat\nURL: https://example.com\nCategory:\n  - Sci-Fi\n  - Rewatch\nRating: 1\n---\n" });
        const before = f.get("Movie/Heat");
        await f.writer.save(before, { ...before, url: "", rating: 4 });
        expect(f.props(HEAT)).toEqual({ Name: "Heat", Category: ["Sci-Fi", "Rewatch"], Rating: 4, "Date Modified": STAMP });
    });

    it("removes Cover when the cover is emptied (edit-form R5)", async () => {
        const f = make({ [HEAT]: stringifyNote({ Name: "Heat", Cover: "https://example.com/heat.jpg" }) });
        const before = f.get("Movie/Heat");
        await f.writer.save(before, { ...before, cover: "" });
        expect(f.props(HEAT)).not.toHaveProperty("Cover");
    });

    it("saveQuiet leaves a note alone when nothing changed", async () => {
        const f = make({ [HEAT]: "---\nName: Heat\n---\n" });
        const before = f.get("Movie/Heat");
        await f.writer.saveQuiet(before, { ...before });
        expect(f.text(HEAT)).toBe("---\nName: Heat\n---\n");
    });

    it("leaves the note alone when nothing changed: no write, no stamp, no base", async () => {
        const f = make({ [HEAT]: stringifyNote({ Name: "Heat", Rating: 1 }) });
        const before = f.get("Movie/Heat");
        const original = f.text(HEAT);
        expect(await f.writer.save(before, { ...before, dateModified: "ignored" })).toEqual({ id: "Movie/Heat", ok: true });
        expect(f.text(HEAT)).toBe(original);
        expect(await f.modifyCount()).toBe(0);
        expect(f.ensureBase).not.toHaveBeenCalled();
    });

    it("updates the reader inside the write, so the entry is current at once", async () => {
        const f = make({ [HEAT]: stringifyNote({ Name: "Heat" }) });
        const before = f.get("Movie/Heat");
        await f.writer.save(before, { ...before, rating: 5 });
        expect(f.reader.get("Movie/Heat")?.rating).toBe(5);
    });
});

describe("EntryWriter.save: patchProp for a removed key", () => {
    const withPatch = (patchProp: NonNullable<EntryWriterSpec<TestEntry>["patchProp"]>) => {
        const layout = new VaultLayout("Hoard");
        return writerFixture<TestEntry, EntryReader<TestEntry, Folder>, EntryWriter<TestEntry>>({ [HEAT]: stringifyNote({ Name: "Heat", URL: "https://example.com" }) }, ({ fake, notify, ensureBase }) => {
            const reader = new EntryReader(fake.app.vault, fake.app.metadataCache, () => layout, FOLDERS, testFromProps);
            const spec = { ...SPEC, patchProp };
            return { reader, writer: new EntryWriter(fake.app.vault, fake.app.fileManager, () => layout, reader, spec, { stringify }, notify, ensureBase, () => NOW) };
        });
    };

    it("is called with next undefined; a returned value is kept", async () => {
        const patch = vi.fn((key: string, _current: unknown, next: unknown) => (key === "URL" ? "kept" : next));
        const f = withPatch(patch);
        const before = f.get("Movie/Heat");
        await f.writer.save(before, { ...before, url: "" });
        expect(patch).toHaveBeenCalledWith("URL", "https://example.com", undefined, before, expect.anything());
        expect(f.props(HEAT).URL).toBe("kept");
    });

    it("deletes the key when it returns undefined", async () => {
        const f = withPatch((_key, _current, next) => next);
        const before = f.get("Movie/Heat");
        await f.writer.save(before, { ...before, url: "" });
        expect(f.props(HEAT)).not.toHaveProperty("URL");
    });

    it("a spec without patchProp still deletes", async () => {
        const f = make({ [HEAT]: stringifyNote({ Name: "Heat", URL: "https://example.com" }) });
        const before = f.get("Movie/Heat");
        await f.writer.save(before, { ...before, url: "" });
        expect(f.props(HEAT)).not.toHaveProperty("URL");
    });
});

describe("EntryWriter.save: a stale copy (R2)", () => {
    it("does not overwrite an outside change, and a second save of the same copy does not resend", async () => {
        const f = make({ [HEAT]: stringifyNote({ Name: "Heat", Rating: 1, Status: "Watching" }) });
        const stale = f.get("Movie/Heat");
        await outside(f, HEAT, "Status: Watching", "Status: Completed");
        const first = { ...stale, rating: 4 };
        await f.writer.save(stale, first);
        expect(f.props(HEAT)).toMatchObject({ Rating: 4, Status: "Completed" });
        await outside(f, HEAT, "Rating: 4", "Rating: 2");
        await f.writer.save(first, { ...first, url: "https://x.test" });
        expect(f.props(HEAT)).toMatchObject({ Rating: 2, Status: "Completed", URL: "https://x.test" });
    });
});

describe("EntryWriter.save: rename (R4)", () => {
    it("moves the note and writes a field changed in the same edit to it", async () => {
        const f = make({ [DARK]: stringifyNote({ Name: "Dark", Rating: 1 }, "\n## Notes\n\nkeep\n") });
        const before = f.get("Series/Dark");
        const { id } = await f.writer.save(before, { ...before, name: "Dark (2017)", rating: 4 });
        expect(id).toBe("Series/Dark (2017)");
        expect(f.fake.files.has(DARK)).toBe(false);
        expect(f.props("Hoard/Series/Dark (2017).md")).toMatchObject({ Name: "Dark (2017)", Rating: 4 });
        expect(f.text("Hoard/Series/Dark (2017).md")).toContain("keep");
        expect(f.reader.get("Series/Dark")).toBeUndefined();
        expect(f.reader.get("Series/Dark (2017)")?.rating).toBe(4);
    });

    it("renames through the file manager so Obsidian updates links (careful-writing R4)", async () => {
        const f = make({ [DARK]: stringifyNote({ Name: "Dark" }) });
        const viaManager = vi.spyOn(f.fake.app.fileManager, "renameFile");
        const viaVault = vi.spyOn(f.fake.app.vault, "rename");
        const before = f.get("Series/Dark");
        await f.writer.save(before, { ...before, name: "Dark (2017)" });
        expect(viaManager).toHaveBeenCalledTimes(1);
        expect(viaManager.mock.calls[0]?.[1]).toBe("Hoard/Series/Dark (2017).md");
        expect(viaVault).not.toHaveBeenCalled();
    });

    it("moves the note into the folder of a new type and creates it", async () => {
        const f = make({ [HEAT]: stringifyNote({ Name: "Heat", Type: "Movie" }) });
        const before = f.get("Movie/Heat");
        const { id } = await f.writer.save(before, { ...before, type: "Anime" });
        expect(id).toBe("Anime/Heat");
        expect(f.props("Hoard/Anime/Heat.md")).toMatchObject({ Type: "Anime" });
    });

    it("keeps the old file name when the target exists, but still writes the fields", async () => {
        const city = stringifyNote({ Name: "Dark City" });
        const f = make({ [DARK]: stringifyNote({ Name: "Dark" }), "Hoard/Series/Dark City.md": city });
        const before = f.get("Series/Dark");
        const { id } = await f.writer.save(before, { ...before, name: "Dark City", rating: 5 });
        expect(id).toBe("Series/Dark");
        expect(f.props(DARK)).toMatchObject({ Name: "Dark City", Rating: 5 });
        expect(f.text("Hoard/Series/Dark City.md")).toBe(city);
        expect(f.notify).toHaveBeenCalledWith("target-exists", "Hoard/Series/Dark City.md");
    });

    it("does not move when the new name maps to the same file name", async () => {
        const f = make({ "Hoard/Series/A-.md": stringifyNote({ Name: "A?" }) });
        const before = f.get("Series/A-");
        expect(await f.writer.save(before, { ...before, name: "A*" })).toEqual({ id: "Series/A-", ok: true });
        expect(f.props("Hoard/Series/A-.md").Name).toBe("A*");
    });
});

describe("EntryWriter: a note that cannot be updated (R5)", () => {
    it("writes nothing, reports it, and the same save later writes in full", async () => {
        const f = make({ [HEAT]: stringifyNote({ Name: "Heat", Rating: 1 }) });
        const original = f.text(HEAT);
        const before = f.get("Movie/Heat");
        const after = { ...before, rating: 3, name: "Heat 2" };
        failNextFrontmatterWrite(f);
        expect(await f.writer.save(before, after)).toEqual({ id: "Movie/Heat", ok: false });
        expect(f.text(HEAT)).toBe(original);
        expect(await f.modifyCount()).toBe(0);
        expect(f.notify).toHaveBeenCalledWith("invalid-yaml", "Heat");
        expect(f.ensureBase).not.toHaveBeenCalled();
        await f.writer.save(before, after);
        expect(f.props("Hoard/Movie/Heat 2.md")).toMatchObject({ Rating: 3, Name: "Heat 2" });
    });

    it("writes no notes text either", async () => {
        const f = make({ [HEAT]: stringifyNote({ Name: "Heat" }, "\n## Notes\n\nold\n") });
        const original = f.text(HEAT);
        failNextFrontmatterWrite(f);
        await f.writer.setNotes("Movie/Heat", "new");
        expect(f.text(HEAT)).toBe(original);
        expect(f.notify).toHaveBeenCalledWith("invalid-yaml", "Heat");
    });

    it("reports a failed write that is not about YAML as such, and says nothing was written", async () => {
        const f = make({ [HEAT]: stringifyNote({ Name: "Heat", Rating: 1 }) });
        const before = f.get("Movie/Heat");
        failNextFrontmatterWrite(f, new Error("EACCES"));
        expect(await f.writer.save(before, { ...before, rating: 3 })).toEqual({ id: "Movie/Heat", ok: false });
        expect(f.notify).toHaveBeenCalledWith("write-failed", "Heat");
        expect(f.notify).not.toHaveBeenCalledWith("invalid-yaml", "Heat");
    });

    it("in a bulk run, returns a failed save as not ok without a notice", async () => {
        const f = make({ [HEAT]: stringifyNote({ Name: "Heat", Rating: 1 }), [DARK]: stringifyNote({ Name: "Dark", Type: "Series" }) });
        const heat = f.get("Movie/Heat");
        const dark = f.get("Series/Dark");
        failNextFrontmatterWrite(f);
        expect(await f.writer.save(heat, { ...heat, rating: 3 }, { bulk: true })).toEqual({ id: "Movie/Heat", ok: false });
        f.fake.externalDelete(DARK);
        expect(await f.writer.save(dark, { ...dark, rating: 2 }, { bulk: true })).toEqual({ id: "Series/Dark", ok: false });
        expect(f.notify).not.toHaveBeenCalled();
    });

    it("reports an edit of a note that is gone", async () => {
        const f = make({ [HEAT]: stringifyNote({ Name: "Heat" }) });
        const before = f.get("Movie/Heat");
        f.fake.externalDelete(HEAT);
        expect(await f.writer.save(before, { ...before, rating: 2 })).toEqual({ id: "Movie/Heat", ok: false });
        expect(f.notify).toHaveBeenCalledWith("edit-lost", "Movie/Heat");
        expect(f.fake.files.has(HEAT)).toBe(false);
    });
});

describe("EntryWriter: the base file (settings R3)", () => {
    it("asks for the base after a real write", async () => {
        const f = make({ [HEAT]: stringifyNote({ Name: "Heat" }) });
        const before = f.get("Movie/Heat");
        await f.writer.save(before, { ...before, rating: 2 });
        expect(f.ensureBase).toHaveBeenCalledTimes(1);
    });

    it("does not fail the note write when the base cannot be created, and tells the user nothing", async () => {
        const f = make({ [HEAT]: stringifyNote({ Name: "Heat" }) });
        f.ensureBase.mockRejectedValueOnce(new Error("disk full"));
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const before = f.get("Movie/Heat");
        await f.writer.save(before, { ...before, rating: 2 });
        expect(f.props(HEAT).Rating).toBe(2);
        expect(error).toHaveBeenCalled();
        expect(f.notify).not.toHaveBeenCalled();
    });
});

describe("EntryWriter.create (add by hand R5)", () => {
    it("uses a safe file name and the title as Name (R8)", async () => {
        const f = make();
        const id = await f.writer.create(entry("Series", { name: "Fate/Zero: Part 1?" }));
        expect(id).toBe("Series/Fate-Zero- Part 1-");
        expect(f.props("Hoard/Series/Fate-Zero- Part 1-.md").Name).toBe("Fate/Zero: Part 1?");
    });

    it("creates and edits entries in the vault root when the base lies there", async () => {
        const f = make({ "Hoard.base": "hoard:\n  version: 1\n" }, "");
        const id = await f.writer.create(entry("Movie", { name: "Heat", dateAdded: STAMP, dateModified: STAMP }));
        expect(id).toBe("Movie/Heat");
        expect(f.props("Movie/Heat.md").Name).toBe("Heat");
        const before = f.get("Movie/Heat");
        await f.writer.save(before, { ...before, rating: 4 });
        expect(f.props("Movie/Heat.md").Rating).toBe(4);
    });

    it("leaves no entry behind when the note cannot be created", async () => {
        const f = make();
        vi.spyOn(f.fake.app.vault, "create").mockRejectedValueOnce(new Error("disk full"));
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        expect(await f.writer.create(entry("Movie", { name: "New" }))).toBeNull();
        expect(f.notify).toHaveBeenCalledWith("create-failed", "New");
        expect(f.reader.list()).toEqual([]);
        expect(f.fake.files.has("Hoard/Movie/New.md")).toBe(false);
    });
});

describe("EntryWriter: the notes text (R3)", () => {
    const WITH_BODY = stringifyNote({ Name: "Heat" }, "\n## Notes\n\nold\n\n## Mine\n\nForeign section\n");

    it("replaces only the Notes section and stamps Date Modified", async () => {
        const f = make({ [HEAT]: WITH_BODY });
        await f.writer.setNotes("Movie/Heat", "new");
        expect(await f.writer.readNotes("Movie/Heat")).toBe("new");
        expect(f.text(HEAT)).toContain("## Mine\n\nForeign section\n");
        expect(f.props(HEAT)["Date Modified"]).toBe(STAMP);
    });

    it("appends the section once when it is missing", async () => {
        const f = make({ [HEAT]: stringifyNote({ Name: "Heat" }) });
        await f.writer.setNotes("Movie/Heat", "text");
        await f.writer.setNotes("Movie/Heat", "text");
        expect(f.text(HEAT).match(/## Notes/g)).toHaveLength(1);
        expect(f.text(HEAT)).toMatch(/## Notes\n\ntext\n$/);
    });

    it("writes nothing when the section already holds the text", async () => {
        const f = make({ [HEAT]: WITH_BODY, "Hoard/Movie/Bare.md": stringifyNote({ Name: "Bare" }) });
        await f.writer.setNotes("Movie/Heat", "old");
        await f.writer.setNotes("Movie/Bare", "");
        expect(await f.modifyCount()).toBe(0);
    });

    it("is left alone by a save, although it changed outside", async () => {
        const f = make({ [HEAT]: WITH_BODY });
        const before = f.get("Movie/Heat");
        await outside(f, HEAT, "old", "outside");
        await f.writer.save(before, { ...before, rating: 3 });
        expect(await f.writer.readNotes("Movie/Heat")).toBe("outside");
    });

    it("reads an empty text without a note or section, and reports a lost edit", async () => {
        const f = make({ [HEAT]: stringifyNote({ Name: "Heat" }) });
        expect(await f.writer.readNotes("Movie/Heat")).toBe("");
        expect(await f.writer.readNotes("Movie/Gone")).toBe("");
        await f.writer.setNotes("Movie/Gone", "x");
        expect(f.notify).toHaveBeenCalledWith("edit-lost", "Movie/Gone");
    });
});

describe("EntryWriter: remove and names", () => {
    it("moves the note to the trash and drops the entry and a queued edit", async () => {
        const f = make({ [HEAT]: stringifyNote({ Name: "Heat" }) });
        const before = f.get("Movie/Heat");
        f.writer.queueSave(before, { ...before, rating: 2 });
        await f.writer.remove("Movie/Heat");
        await f.writer.flush();
        expect(f.fake.files.has(HEAT)).toBe(false);
        expect(f.reader.get("Movie/Heat")).toBeUndefined();
        expect(f.notify).not.toHaveBeenCalled();
    });

    it("finds a taken name ignoring case, across types, but not the entry itself", () => {
        const f = make({ [DARK]: stringifyNote({ Name: "Dark" }) });
        expect(f.writer.nameTaken("dark")).toBe(true);
        expect(f.writer.nameTaken("DARK", "Series/Dark")).toBe(false);
        expect(f.writer.nameTaken("Heat")).toBe(false);
    });
});
