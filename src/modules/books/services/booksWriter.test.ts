import { describe, expect, it } from "vitest";
import { stringify } from "yaml";
import { stringifyNote, writerFixture } from "../../../../test/helpers/writerFixture";
import { localStamp } from "../../../shared/domain/history";
import { VaultLayout } from "../../../shared/storage/VaultLayout";
import { fakeBook } from "../domain/entryFakes";
import type { BookEntry } from "../domain/model";
import { BooksReader } from "./booksReader";
import { BooksWriter } from "./booksWriter";

const NOW = new Date("2026-11-26T10:00:00.000Z");
const STAMP = NOW.toISOString();
const DUNE = "Hoard/Books/Dune.md";

function wireBooks(files: Record<string, string> = {}) {
    const layout = (): VaultLayout => new VaultLayout("Hoard");
    return writerFixture<BookEntry, BooksReader, BooksWriter>(files, ({ fake, notify, ensureBase }) => {
        const reader = new BooksReader(fake.app.vault, fake.app.metadataCache, layout);
        return { reader, writer: new BooksWriter(fake.app.vault, fake.app.fileManager, layout, reader, { stringify }, notify, ensureBase, () => NOW) };
    });
}

describe("books writer", () => {
    it("writes only what changed and keeps foreign properties", async () => {
        const f = wireBooks({ [DUNE]: stringifyNote({ Name: "Dune", "Pages Read": 3, Mine: "keep" }) });
        const before = f.get("Books/Dune");
        await f.writer.save(before, { ...before, pagesRead: 4 });
        expect(f.props(DUNE)).toMatchObject({ "Pages Read": 4, Mine: "keep" });
        expect(f.props(DUNE)).not.toHaveProperty("Status");
    });

    it("creates a new note in Books/", async () => {
        const f = wireBooks();
        expect(await f.writer.create(fakeBook({ id: "", name: "Emma" }))).toBe("Books/Emma");
        expect(f.props("Hoard/Books/Emma.md")).toMatchObject({ Name: "Emma", "Pages Read": 0 });
    });

    it("stamps Last Read on a rise and Date Modified on every save, neither on a quiet one", async () => {
        const f = wireBooks({ [DUNE]: stringifyNote({ Name: "Dune", "Pages Read": 3 }) });
        const before = f.get("Books/Dune");
        await f.writer.save(before, { ...before, pagesRead: 4 });
        expect(f.props(DUNE)).toMatchObject({ "Last Read": STAMP, "Date Modified": STAMP });
        const quiet = wireBooks({ [DUNE]: stringifyNote({ Name: "Dune", "Pages Read": 3 }) });
        const start = quiet.get("Books/Dune");
        await quiet.writer.saveQuiet(start, { ...start, cover: "https://c/x.jpg" });
        expect(quiet.props(DUNE)).toEqual({ Name: "Dune", "Pages Read": 3, Cover: "https://c/x.jpg" });
    });

    describe("history", () => {
        const base = { Name: "Dune", "Pages Read": 12 };

        it("logs rising pages", async () => {
            const f = wireBooks({ [DUNE]: stringifyNote(base) });
            const before = f.get("Books/Dune");
            await f.writer.save(before, { ...before, pagesRead: 14 });
            expect(f.props(DUNE).History).toEqual([expect.stringMatching(new RegExp(`^${localStamp(NOW)} · read · `))]);
        });

        it("keeps a line synced into the note and appends the new one", async () => {
            const f = wireBooks({ [DUNE]: stringifyNote(base) });
            const before = f.get("Books/Dune");
            f.fake.files.set(DUNE, stringifyNote({ ...base, History: ["2026-11-20 10:00 · rating · 7"] }));
            await f.writer.save(before, { ...before, rating: 8 });
            expect(f.props(DUNE).History).toEqual(["2026-11-20 10:00 · rating · 7", `${localStamp(NOW)} · rating · 8`]);
        });

        it("writes no History on a quiet save or an edit without an event", async () => {
            const f = wireBooks({ [DUNE]: stringifyNote(base) });
            const before = f.get("Books/Dune");
            await f.writer.saveQuiet(before, { ...before, pagesRead: 13 });
            expect(f.props(DUNE)).not.toHaveProperty("History");
            const g = wireBooks({ [DUNE]: stringifyNote(base) });
            const start = g.get("Books/Dune");
            await g.writer.save(start, { ...start, cover: "https://c/x.jpg" });
            expect(g.props(DUNE)).not.toHaveProperty("History");
        });
    });
});
