import { describe, expect, it } from "vitest";
import { stringify } from "yaml";
import { stringifyNote, writerFixture } from "../../../../test/helpers/writerFixture";
import { localStamp } from "../../../shared/domain/history";
import { VaultLayout } from "../../../shared/storage/VaultLayout";
import { fakeComic } from "../domain/entryFakes";
import type { ComicEntry } from "../domain/model";
import { ComicsReader } from "./comicsReader";
import { ComicsWriter } from "./comicsWriter";

const NOW = new Date("2026-11-26T10:00:00.000Z");
const STAMP = NOW.toISOString();
const SOLO = "Hoard/Comics/Solo.md";

function wireComics(files: Record<string, string> = {}) {
    const layout = (): VaultLayout => new VaultLayout("Hoard");
    return writerFixture<ComicEntry, ComicsReader, ComicsWriter>(files, ({ fake, notify, ensureBase }) => {
        const reader = new ComicsReader(fake.app.vault, fake.app.metadataCache, layout);
        return { reader, writer: new ComicsWriter(fake.app.vault, fake.app.fileManager, layout, reader, { stringify }, notify, ensureBase, () => NOW) };
    });
}

describe("comics writer", () => {
    it("writes only what changed and keeps foreign properties", async () => {
        const f = wireComics({ [SOLO]: stringifyNote({ Name: "Solo", "Chapters Read": 3, Mine: "keep", Priority: "High" }) });
        const before = f.get("Comics/Solo");
        await f.writer.save(before, { ...before, chaptersRead: 4 });
        expect(f.props(SOLO)).toMatchObject({ "Chapters Read": 4, Mine: "keep", Priority: "High" });
        expect(f.props(SOLO)).not.toHaveProperty("Status");
    });

    it("creates a new note in Comics/", async () => {
        const f = wireComics();
        expect(await f.writer.create(fakeComic({ id: "", name: "Tower" }))).toBe("Comics/Tower");
        expect(f.props("Hoard/Comics/Tower.md")).toMatchObject({ Name: "Tower", "Chapters Read": 0 });
    });

    it("stamps Last Read on a rise and Date Modified on every save, neither on a quiet one", async () => {
        const f = wireComics({ [SOLO]: stringifyNote({ Name: "Solo", "Chapters Read": 3 }) });
        const before = f.get("Comics/Solo");
        await f.writer.save(before, { ...before, chaptersRead: 4 });
        expect(f.props(SOLO)).toMatchObject({ "Last Read": STAMP, "Date Modified": STAMP });
        const quiet = wireComics({ [SOLO]: stringifyNote({ Name: "Solo", "Chapters Read": 3 }) });
        const start = quiet.get("Comics/Solo");
        await quiet.writer.saveQuiet(start, { ...start, cover: "https://c/x.jpg" });
        expect(quiet.props(SOLO)).toEqual({ Name: "Solo", "Chapters Read": 3, Cover: "https://c/x.jpg" });
    });

    it("keeps a hand-added field inside a volume object when a tick changes", async () => {
        const volumes = [{ Name: "Volume 1", Read: false, Isbn: "978-1" }, { Name: "Volume 2", Read: false }];
        const f = wireComics({ [SOLO]: stringifyNote({ Name: "Solo", Volumes: volumes }) });
        const before = f.get("Comics/Solo");
        await f.writer.save(before, { ...before, volumes: before.volumes.map((v, i) => (i === 0 ? { ...v, read: true } : v)) });
        expect(f.props(SOLO)).toMatchObject({ Volumes: [{ Name: "Volume 1", Read: true, Isbn: "978-1" }, { Name: "Volume 2", Read: false }] });
    });

    it("moves the note within Comics/ on a rename", async () => {
        const f = wireComics({ [SOLO]: stringifyNote({ Name: "Solo" }) });
        const before = f.get("Comics/Solo");
        expect((await f.writer.save(before, { ...before, name: "Solo Leveling" })).id).toBe("Comics/Solo Leveling");
    });

    describe("history", () => {
        const base = { Name: "Solo", "Chapters Read": 12 };

        it("logs a chapter click", async () => {
            const f = wireComics({ [SOLO]: stringifyNote(base) });
            const before = f.get("Comics/Solo");
            await f.writer.save(before, { ...before, chaptersRead: 13 });
            expect(f.props(SOLO).History).toEqual([`${localStamp(NOW)} · read · Ch: 13`]);
        });

        it("keeps a line synced into the note and appends the new one", async () => {
            const f = wireComics({ [SOLO]: stringifyNote(base) });
            const before = f.get("Comics/Solo");
            f.fake.files.set(SOLO, stringifyNote({ ...base, History: ["2026-11-20 10:00 · rating · 7"] }));
            await f.writer.save(before, { ...before, chaptersRead: 13 });
            expect(f.props(SOLO).History).toEqual(["2026-11-20 10:00 · rating · 7", `${localStamp(NOW)} · read · Ch: 13`]);
        });

        it("a take-back keeps a synced line and drops History when none is left", async () => {
            const own = `${localStamp(NOW)} · read · Ch: 13`;
            const synced = "2026-11-20 10:00 · rating · 7";
            const f = wireComics({ [SOLO]: stringifyNote({ Name: "Solo", "Chapters Read": 13, History: [own] }) });
            const before = f.get("Comics/Solo");
            f.fake.files.set(SOLO, stringifyNote({ Name: "Solo", "Chapters Read": 13, History: [own, synced] }));
            await f.writer.save(before, { ...before, chaptersRead: 12 });
            expect(f.props(SOLO).History).toEqual([synced]);
            const g = wireComics({ [SOLO]: stringifyNote({ Name: "Solo", "Chapters Read": 13, History: [own] }) });
            const start = g.get("Comics/Solo");
            await g.writer.save(start, { ...start, chaptersRead: 12 });
            expect(g.props(SOLO)).not.toHaveProperty("History");
        });

        it("logs a volume tick by name", async () => {
            const volumes = [{ Name: "Volume 1", Read: false }, { Name: "Volume 2", Read: false }];
            const f = wireComics({ [SOLO]: stringifyNote({ Name: "Solo", Volumes: volumes }) });
            const before = f.get("Comics/Solo");
            await f.writer.save(before, { ...before, volumes: before.volumes.map((v, i) => (i === 1 ? { ...v, read: true } : v)) });
            expect(f.props(SOLO).History).toEqual([`${localStamp(NOW)} · read · Volume 2`]);
        });

        it("writes no History on a quiet save or an edit without an event", async () => {
            const f = wireComics({ [SOLO]: stringifyNote(base) });
            const before = f.get("Comics/Solo");
            await f.writer.saveQuiet(before, { ...before, chaptersRead: 13 });
            expect(f.props(SOLO)).not.toHaveProperty("History");
            const g = wireComics({ [SOLO]: stringifyNote(base) });
            const start = g.get("Comics/Solo");
            await g.writer.save(start, { ...start, cover: "https://c/x.jpg" });
            expect(g.props(SOLO)).not.toHaveProperty("History");
        });
    });
});
