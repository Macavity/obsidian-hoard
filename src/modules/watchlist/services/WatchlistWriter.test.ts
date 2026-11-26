import { afterEach, describe, expect, it, vi } from "vitest";
import { parse, stringify } from "yaml";
import { createFakeApp } from "../../../../test/helpers/fakeApp";
import { detailsOf, hitOf } from "../../../shared/api/fields";
import { found } from "../../../shared/api/lookup";
import type { MediaDetails } from "../../../shared/api/mediaTypes";
import { VaultLayout } from "../../../shared/storage/VaultLayout";
import { movie, season, series } from "../domain/entryFakes";
import type { WatchEntry } from "../domain/model";
import { SourceCache } from "./SourceCache";
import { SourceRefreshService } from "./SourceRefreshService";
import { WatchlistReader } from "./WatchlistReader";
import { WatchlistWriter } from "./WatchlistWriter";

const NOW = new Date("2026-11-24T10:00:00.000Z");
const STAMP = NOW.toISOString();
const HEAT = "Hoard/Movie/Heat.md";
const DARK = "Hoard/Series/Dark.md";

function make(files: Record<string, string> = {}, root = "Hoard") {
    const fake = createFakeApp(files);
    const layout = new VaultLayout(root);
    const reader = new WatchlistReader(fake.app.vault, fake.app.metadataCache, () => layout);
    reader.start();
    const notify = vi.fn();
    const ensureBase = vi.fn(() => Promise.resolve());
    const writer = new WatchlistWriter(fake.app.vault, fake.app.fileManager, () => layout, reader, { stringify }, notify, ensureBase, () => NOW);
    writer.start();
    const get = (id: string): WatchEntry => {
        const e = reader.get(id);
        if (!e) throw new Error(`no entry ${id}`);
        return e;
    };
    const text = (path: string): string => fake.files.get(path) ?? "";
    const props = (path: string): Record<string, unknown> => {
        const yaml = /^---\n([\s\S]*?)---/.exec(text(path))?.[1] ?? "";
        return parse(yaml) as Record<string, unknown>;
    };
    let modifies = 0;
    fake.app.vault.on("modify", () => { modifies++; });
    /** Lets the fake's queued vault events run. */
    const settle = async (): Promise<void> => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
    const modifyCount = async (): Promise<number> => { await settle(); return modifies; };
    return { fake, reader, writer, notify, ensureBase, get, text, props, modifyCount, settle };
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

/** Holds the next frontmatter update until the returned function is called, like a slow disk. */
function holdNextFrontmatterWrite(f: ReturnType<typeof make>): () => void {
    const fileManager = f.fake.app.fileManager;
    const original = fileManager.processFrontMatter.bind(fileManager);
    let release = (): void => undefined;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    vi.spyOn(fileManager, "processFrontMatter").mockImplementationOnce(async (file, fn) => {
        await gate;
        return original(file, fn);
    });
    return release;
}

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe("WatchlistWriter.save: changed keys only (R1, R7)", () => {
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

    it("removes Priority when a completed entry loses its priority (progress R8)", async () => {
        const f = make({ [HEAT]: stringifyNote({ Name: "Heat", Status: "Watching", Priority: "High" }) });
        const before = f.get("Movie/Heat");
        await f.writer.save(before, { ...before, status: "Completed", priority: "" });
        expect(f.props(HEAT)).not.toHaveProperty("Priority");
        expect(f.props(HEAT).Status).toBe("Completed");
    });

    it("removes Cover when the cover is emptied (edit-form R5)", async () => {
        const f = make({ [HEAT]: stringifyNote({ Name: "Heat", Cover: "https://example.com/heat.jpg" }) });
        const before = f.get("Movie/Heat");
        await f.writer.save(before, { ...before, cover: "" });
        expect(f.props(HEAT)).not.toHaveProperty("Cover");
    });

    it("keeps an unreadable range text of a season the edit did not touch", async () => {
        const f = make({
            [DARK]: stringifyNote({
                Name: "Dark",
                Seasons: [
                    { Name: "Season 1", Episodes: 10, Skipped: "5, x" },
                    { Name: "Season 2", Episodes: 8, Watched: "1-3" },
                ],
            }),
        });
        const before = f.get("Series/Dark");
        const [s1, s2] = before.seasons;
        await f.writer.save(before, { ...before, seasons: [s1!, { ...s2!, watched: [1, 2, 3, 4] }] });
        expect(f.props(DARK).Seasons).toEqual([
            { Name: "Season 1", Episodes: 10, Skipped: "5, x" },
            { Name: "Season 2", Episodes: 8, Watched: "1-4" },
        ]);
    });

    it("saveQuiet writes source data without stamping Date Modified", async () => {
        const note = { Name: "Heat", Mood: "cozy", "Date Modified": "2026-01-01T00:00:00.000Z" };
        const f = make({ [HEAT]: stringifyNote(note) });
        const before = f.get("Movie/Heat");
        const result = await f.writer.saveQuiet(before, { ...before, cover: "https://img.example/p.jpg", imdbId: "tt1" });
        expect(result).toEqual({ id: "Movie/Heat", ok: true });
        expect(f.props(HEAT)).toEqual({ ...note, Cover: "https://img.example/p.jpg", "IMDb ID": "tt1" });
    });

    it("saveQuiet toggles exactly Favorite and Date Favorited and leaves Date Modified", async () => {
        const note = { Name: "Heat", "Date Modified": "2026-01-01T00:00:00.000Z" };
        const f = make({ [HEAT]: stringifyNote(note) });
        const before = f.get("Movie/Heat");
        await f.writer.saveQuiet(before, { ...before, favorite: true, dateFavorited: STAMP });
        expect(f.props(HEAT)).toEqual({ ...note, Favorite: true, "Date Favorited": STAMP });
        const fav = f.get("Movie/Heat");
        await f.writer.saveQuiet(fav, { ...fav, favorite: false, dateFavorited: "" });
        expect(f.props(HEAT)).toEqual(note);
    });

    it("writes Last Watched with a stamped episode tick", async () => {
        const f = make({ [DARK]: stringifyNote({ Name: "Dark", Seasons: [{ Name: "Season 1", Episodes: 10, Watched: "1" }] }) });
        const before = f.get("Series/Dark");
        await f.writer.save(before, { ...before, seasons: [{ ...before.seasons[0]!, watched: [1, 2] }], lastWatched: STAMP });
        expect(f.props(DARK)["Last Watched"]).toBe(STAMP);
    });

    it("saveQuiet leaves a note alone when nothing changed", async () => {
        const f = make({ [HEAT]: "---\nName: Heat\n---\n" });
        const before = f.get("Movie/Heat");
        await f.writer.saveQuiet(before, { ...before });
        expect(f.text(HEAT)).toBe("---\nName: Heat\n---\n");
    });

    it("ticking an episode changes exactly Seasons, Progress and Date Modified", async () => {
        const note = { Name: "Dark", Type: "Series", Status: "Watching", Rating: 0, Progress: 16, "Total Episodes": 19, Runtime: 0, "Date Modified": "old", Seasons: [{ Name: "Season 1", Episodes: 19, Watched: "1-3" }] };
        const f = make({ [DARK]: stringifyNote(note) });
        const before = f.get("Series/Dark");
        await f.writer.save(before, { ...before, seasons: [{ ...before.seasons[0]!, watched: [1, 2, 3, 4] }] });
        expect(f.props(DARK)).toEqual({ ...note, Progress: 21, "Date Modified": STAMP, Seasons: [{ Name: "Season 1", Episodes: 19, Watched: "1-4" }] });
    });

    it("writes the implicit season of Total Episodes only with the first progress write", async () => {
        const f = make({ [DARK]: stringifyNote({ Name: "Dark", "Total Episodes": 24 }) });
        const before = f.get("Series/Dark");
        const { id } = await f.writer.save(before, { ...before, rating: 3 });
        expect(f.props(DARK).Seasons).toBeUndefined();
        const next = { ...before, rating: 3, id };
        await f.writer.save(next, { ...next, seasons: [season({ episodes: 24, watched: [1] })] });
        expect(f.props(DARK).Seasons).toEqual([{ Name: "Season 1", Episodes: 24, Watched: "1" }]);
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

describe("WatchlistWriter.save: a stale copy (R2)", () => {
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

describe("WatchlistWriter.save: rename (R4)", () => {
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

    it("leaves the Seasons of a series that becomes a film in the note (edit form A2)", async () => {
        const seasons = [{ Name: "Season 1", Episodes: 3, Watched: "1-2" }];
        const f = make({ [DARK]: stringifyNote({ Name: "Dark", Type: "Series", "Total Episodes": 3, Seasons: seasons }) });
        const before = f.get("Series/Dark");
        const { id } = await f.writer.save(before, { ...before, type: "Movie", seasons: [] });
        expect(id).toBe("Movie/Dark");
        expect(f.props("Hoard/Movie/Dark.md")).toMatchObject({ Type: "Movie", Seasons: seasons });
        expect(f.props("Hoard/Movie/Dark.md")).not.toHaveProperty("Total Episodes");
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

describe("WatchlistWriter: a note that cannot be updated (R5)", () => {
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

describe("WatchlistWriter: the base file (settings R3)", () => {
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

describe("WatchlistWriter.queueSave: quick episode clicks (R6)", () => {
    const clicks = (f: ReturnType<typeof make>): WatchEntry => {
        const start = f.get("Series/Dark");
        let current = start;
        for (const ep of [4, 5, 6]) {
            const next = { ...current, seasons: [{ ...current.seasons[0]!, watched: [...current.seasons[0]!.watched, ep] }] };
            f.writer.queueSave(current, next);
            current = next;
        }
        return current;
    };
    const SERIES = stringifyNote({ Name: "Dark", Seasons: [{ Name: "Season 1", Episodes: 10, Watched: "1-3" }] });

    it("bundles quick clicks into one write after the pause", async () => {
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        const f = make({ [DARK]: SERIES });
        clicks(f);
        vi.advanceTimersByTime(499);
        expect(await f.modifyCount()).toBe(0);
        vi.advanceTimersByTime(1);
        await f.settle();
        expect(await f.modifyCount()).toBe(1);
        expect(f.props(DARK).Seasons).toEqual([{ Name: "Season 1", Episodes: 10, Watched: "1-6" }]);
    });

    it("writes at once on flush", async () => {
        const f = make({ [DARK]: SERIES });
        clicks(f);
        await f.writer.flush();
        expect(await f.modifyCount()).toBe(1);
        expect(f.props(DARK).Seasons).toEqual([{ Name: "Season 1", Episodes: 10, Watched: "1-6" }]);
        await f.writer.flush();
        expect(await f.modifyCount()).toBe(1);
    });

    it("takes queued clicks along with a save of the same entry", async () => {
        const f = make({ [DARK]: SERIES });
        const last = clicks(f);
        await f.writer.save(last, { ...last, status: "Completed" });
        expect(f.props(DARK)).toMatchObject({ Status: "Completed", Seasons: [{ Name: "Season 1", Episodes: 10, Watched: "1-6" }] });
        await f.writer.flush();
        expect(await f.modifyCount()).toBe(1);
    });

    it("keeps a click made while the queued write is still running", async () => {
        const f = make({ [DARK]: SERIES });
        const start = f.get("Series/Dark");
        const on4 = { ...start, seasons: [{ ...start.seasons[0]!, watched: [1, 2, 3, 4] }] };
        const release = holdNextFrontmatterWrite(f);
        f.writer.queueSave(start, on4);
        const first = f.writer.flush();
        await f.settle();
        // the reader still holds the start state; the click takes episode 4 back off the shown state
        f.writer.queueSave(start, { ...on4, seasons: [{ ...on4.seasons[0]!, watched: [1, 2, 3] }] });
        release();
        await first;
        await f.writer.flush();
        expect(f.props(DARK).Seasons).toEqual([{ Name: "Season 1", Episodes: 10, Watched: "1-3" }]);
    });

    it("keeps clicks made while two queued writes are still running", async () => {
        const f = make({ [DARK]: SERIES });
        const start = f.get("Series/Dark");
        const watched = (list: number[]): WatchEntry => ({ ...start, seasons: [{ ...start.seasons[0]!, watched: list }] });
        const releaseFirst = holdNextFrontmatterWrite(f);
        f.writer.queueSave(start, watched([1, 2, 3, 4]));
        const first = f.writer.flush();
        await f.settle();
        f.writer.queueSave(start, watched([1, 2, 3, 4, 5]));
        const second = f.writer.flush();
        // back to the state the reader still shows: only a diff against what is being written sees a change
        f.writer.queueSave(start, watched([1, 2, 3]));
        releaseFirst();
        await Promise.all([first, second, f.writer.flush()]);
        expect(f.props(DARK).Seasons).toEqual([{ Name: "Season 1", Episodes: 10, Watched: "1-3" }]);
    });

    it("lets flush wait for a write that is already running, so a save starts from what it wrote", async () => {
        const f = make({ [DARK]: SERIES });
        const start = f.get("Series/Dark");
        const release = holdNextFrontmatterWrite(f);
        f.writer.queueSave(start, { ...start, seasons: [{ ...start.seasons[0]!, watched: [1, 2, 3, 4] }] });
        void f.writer.flush();
        await f.settle();
        let flushed = false;
        const second = f.writer.flush().then(() => { flushed = true; });
        await f.settle();
        expect(flushed).toBe(false);
        release();
        await second;
        const current = f.get("Series/Dark");
        await f.writer.save(current, { ...current, rating: 4 });
        expect(f.props(DARK)).toMatchObject({ Rating: 4, Seasons: [{ Name: "Season 1", Episodes: 10, Watched: "1-4" }] });
    });

    it("does not build a click on a running save: the click was made on the reader's state", async () => {
        const f = make({ [DARK]: SERIES });
        const start = f.get("Series/Dark");
        const release = holdNextFrontmatterWrite(f);
        const rated = f.writer.save(start, { ...start, rating: 4 });
        await f.settle();
        f.writer.queueSave(start, { ...start, seasons: [{ ...start.seasons[0]!, watched: [1, 2, 3, 4] }] });
        release();
        await rated;
        await f.writer.flush();
        expect(f.props(DARK)).toMatchObject({ Rating: 4, Seasons: [{ Name: "Season 1", Episodes: 10, Watched: "1-4" }] });
    });

    it("writes two saves of the same entry one after the other", async () => {
        const f = make({ [DARK]: SERIES });
        const start = f.get("Series/Dark");
        const release = holdNextFrontmatterWrite(f);
        const first = f.writer.save(start, { ...start, rating: 2 });
        await f.settle();
        const second = f.writer.save(start, { ...start, status: "Dropped" });
        release();
        await Promise.all([first, second]);
        expect(f.props(DARK)).toMatchObject({ Rating: 2, Status: "Dropped" });
    });

    it("follows a note renamed outside while a click is pending", async () => {
        const f = make({ [DARK]: SERIES });
        clicks(f);
        f.fake.externalRename(DARK, "Hoard/Series/Dark 2017.md");
        await f.settle();
        await f.writer.flush();
        expect(f.props("Hoard/Series/Dark 2017.md").Seasons).toEqual([{ Name: "Season 1", Episodes: 10, Watched: "1-6" }]);
        expect(f.notify).not.toHaveBeenCalled();
    });

    it("drops the pending write with a notice when the note left the type folders", async () => {
        const f = make({ [DARK]: SERIES });
        clicks(f);
        f.fake.externalRename(DARK, "Hoard/Archive/Dark.md");
        await f.settle();
        await f.writer.flush();
        expect(f.notify).toHaveBeenCalledWith("edit-lost", "Series/Dark");
        expect(f.text("Hoard/Archive/Dark.md")).toBe(SERIES);
    });

    it("drops the timer on stop", async () => {
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        const f = make({ [DARK]: SERIES });
        clicks(f);
        f.writer.stop();
        vi.advanceTimersByTime(1000);
        expect(await f.modifyCount()).toBe(0);
    });
});

describe("WatchlistWriter with a source write", () => {
    it("keeps a queued episode click when the sources write the same note", async () => {
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        const f = make({ [DARK]: stringifyNote({ Name: "Dark", "IMDb ID": "tt5753856", Seasons: [{ Name: "Season 1", Episodes: 10, Watched: "1-2" }] }) });
        const start = f.get("Series/Dark");
        const details: MediaDetails = detailsOf(hitOf("cinemeta", "series", { imdbId: "tt5753856", posterUrl: "https://img.example/dark.jpg" }), {});
        const cache = new SourceCache({ get: () => undefined, set: () => Promise.resolve() }, () => NOW.getTime());
        const gateway = { details: () => Promise.resolve(found(details)), hasKey: () => false };
        const refresh = new SourceRefreshService(f.reader, f.writer, cache, gateway, { enqueue: (task) => task() });
        f.writer.queueSave(start, { ...start, seasons: [{ ...start.seasons[0]!, watched: [1, 2, 3] }] });
        expect(await refresh.refreshEntry("Series/Dark")).toBe("done");
        await f.writer.flush();
        expect(f.props(DARK)).toMatchObject({ Cover: "https://img.example/dark.jpg", Seasons: [{ Watched: "1-3" }] });
    });
});

describe("WatchlistWriter.create (add by hand R5)", () => {
    it("creates the type folder with the first entry, with the property set in order and a Notes section", async () => {
        const f = make();
        const id = await f.writer.create(movie({ name: "Heat", priority: "Medium", dateAdded: STAMP, dateModified: STAMP }));
        expect(id).toBe("Movie/Heat");
        expect(f.fake.app.vault.getAbstractFileByPath("Hoard/Movie")).not.toBeNull();
        expect(Object.keys(f.props(HEAT))).toEqual([
            "Name", "Type", "Status", "Priority", "Rating", "Progress", "Runtime", "Date Started", "Date Finished", "Date Added", "Date Modified",
        ]);
        expect(f.text(HEAT)).toMatch(/---\n\n## Notes\n\n\n$/);
        expect(f.reader.get("Movie/Heat")?.priority).toBe("Medium");
        expect(f.ensureBase).toHaveBeenCalledTimes(1);
    });

    it("suffixes a taken path and keeps the name", async () => {
        const f = make({ [DARK]: stringifyNote({ Name: "Dark" }) });
        const id = await f.writer.create(series([{ episodes: 24 }], { name: "Dark" }));
        expect(id).toBe("Series/Dark 2");
        expect(f.props("Hoard/Series/Dark 2.md")).toMatchObject({ Name: "Dark", Seasons: [{ Name: "Season 1", Episodes: 24 }] });
    });

    it("uses a safe file name and the title as Name (R8)", async () => {
        const f = make();
        const id = await f.writer.create(series([], { name: "Fate/Zero: Part 1?" }));
        expect(id).toBe("Series/Fate-Zero- Part 1-");
        expect(f.props("Hoard/Series/Fate-Zero- Part 1-.md").Name).toBe("Fate/Zero: Part 1?");
    });

    it("creates and edits entries in the vault root when the base lies there", async () => {
        const f = make({ "Hoard.base": "hoard:\n  version: 1\n" }, "");
        const id = await f.writer.create(movie({ name: "Heat", dateAdded: STAMP, dateModified: STAMP }));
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
        expect(await f.writer.create(movie({ name: "New" }))).toBeNull();
        expect(f.notify).toHaveBeenCalledWith("create-failed", "New");
        expect(f.reader.list()).toEqual([]);
        expect(f.fake.files.has("Hoard/Movie/New.md")).toBe(false);
    });
});

describe("WatchlistWriter: the notes text (R3)", () => {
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

describe("WatchlistWriter: remove and names", () => {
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

describe("WatchlistWriter.rewrite: every own property from what was read", () => {
    it("rewrites the own properties and leaves the rest of the note alone", async () => {
        const f = make({ [HEAT]: "---\nName: Heat\nStatus: Completed\nMine: keep\nRating: \"oops\"\nDate Modified: 2026-01-01T00:00:00.000Z\n---\n\nbody\n" });
        expect(await f.writer.rewrite("Movie/Heat")).toEqual({ id: "Movie/Heat", ok: true });
        const fm = f.props(HEAT);
        expect(fm.Mine).toBe("keep");
        expect(fm.Rating).toBe("oops");
        expect(fm["Date Modified"]).toBe("2026-01-01T00:00:00.000Z");
        expect(fm.Type).toBe("Movie");
        expect(fm.Progress).toBe(100);
        expect(fm.Runtime).toBe(0);
        expect(f.text(HEAT).slice(f.text(HEAT).indexOf("---\n", 4) + 4)).toBe("\nbody\n");
        expect(f.notify).not.toHaveBeenCalled();
    });

    it("writes the derived properties from the seasons and normalizes readable values", async () => {
        const note = { Name: "Dark", "TMDB ID": "42", Progress: "oops", "Total Episodes": 3, Seasons: [{ Name: "Season 1", Episodes: 10, Watched: "1-5" }] };
        const f = make({ [DARK]: stringifyNote(note) });
        await f.writer.rewrite("Series/Dark");
        expect(f.props(DARK)).toMatchObject({ Type: "Series", "TMDB ID": 42, Progress: 50, "Total Episodes": 10 });
    });

    it("keeps Seasons, Progress and Total Episodes when the season list cannot be read", async () => {
        const note = { Name: "Dark", Progress: 50, "Total Episodes": 12, Seasons: "oops" };
        const f = make({ [DARK]: stringifyNote(note) });
        await f.writer.rewrite("Series/Dark");
        expect(f.props(DARK)).toMatchObject({ Type: "Series", Progress: 50, "Total Episodes": 12, Seasons: "oops" });
    });

    it("keeps unknown and unreadable fields of a season and the elements the reader skipped", async () => {
        const seasons = [{ Name: "Season 1", Episodes: 10, Watched: "x", Extra: 1, "Release Date": 2020 }, { Name: "Broken" }];
        const f = make({ [DARK]: stringifyNote({ Name: "Dark", Seasons: seasons }) });
        await f.writer.rewrite("Series/Dark");
        expect(f.props(DARK).Seasons).toEqual([{ Name: "Season 1", Episodes: 10, Watched: "x", Extra: 1, "Release Date": "2020" }, { Name: "Broken" }]);
    });

    it("invents no property the entry has only when set, removes none, and writes no implicit season", async () => {
        const f = make({ [DARK]: stringifyNote({ Name: "Dark", Priority: "", "Total Episodes": 10, "Date Favorited": "2026-01-01" }) });
        await f.writer.rewrite("Series/Dark");
        const fm = f.props(DARK);
        expect(fm.Priority).toBe("");
        expect(fm["Date Favorited"]).toBe("2026-01-01");
        expect(fm).not.toHaveProperty("Cover");
        expect(fm).not.toHaveProperty("Favorite");
        expect(fm).not.toHaveProperty("Seasons");
        expect(fm["Total Episodes"]).toBe(10);
    });

    it("updates the reader inside the write", async () => {
        const f = make({ [HEAT]: stringifyNote({ Name: "Heat", Rating: 4 }) });
        await f.writer.rewrite("Movie/Heat");
        expect(f.reader.get("Movie/Heat")?.rating).toBe(4);
        expect(f.ensureBase).toHaveBeenCalled();
    });

    it("fails without creating a note when the file or the entry is gone", async () => {
        const f = make({ [HEAT]: stringifyNote({ Name: "Heat" }) });
        f.fake.externalDelete(HEAT);
        expect(await f.writer.rewrite("Movie/Heat")).toEqual({ id: "Movie/Heat", ok: false });
        expect(await f.writer.rewrite("Movie/Nope")).toEqual({ id: "Movie/Nope", ok: false });
        expect(f.fake.files.has(HEAT)).toBe(false);
    });

    it("fails when the note cannot be updated", async () => {
        const f = make({ [HEAT]: stringifyNote({ Name: "Heat" }) });
        failNextFrontmatterWrite(f);
        expect(await f.writer.rewrite("Movie/Heat")).toEqual({ id: "Movie/Heat", ok: false });
        expect(f.notify).toHaveBeenCalledWith("invalid-yaml", "Heat");
    });

    it("in a bulk run, fails without a notice when the note cannot be updated", async () => {
        const f = make({ [HEAT]: stringifyNote({ Name: "Heat" }) });
        failNextFrontmatterWrite(f);
        expect(await f.writer.rewrite("Movie/Heat", { bulk: true })).toEqual({ id: "Movie/Heat", ok: false });
        expect(f.notify).not.toHaveBeenCalled();
    });
});

function stringifyNote(props: Record<string, unknown>, body = ""): string {
    return `---\n${stringify(props)}---\n${body}`;
}
