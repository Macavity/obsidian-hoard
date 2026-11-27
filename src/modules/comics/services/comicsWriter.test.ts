import { describe, expect, it } from "vitest";
import { stringify } from "yaml";
import { stringifyNote, writerFixture } from "../../../../test/helpers/writerFixture";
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

    it("rewrites every own property, keeps what it cannot read and leaves the rest of the note alone", async () => {
        const volumes = [{ Name: "Volume 1", Read: true }, { Name: "Volume 2", Read: false }];
        const f = wireComics({ [SOLO]: stringifyNote({ Name: "Solo", Rating: "oops", Mine: 1, Progress: 7, Volumes: volumes }) });
        expect(await f.writer.rewrite("Comics/Solo")).toEqual({ id: "Comics/Solo", ok: true });
        expect(f.props(SOLO)).toEqual({
            Name: "Solo", Status: "Plan to read", Rating: "oops", Mine: 1, Progress: 50, Volumes: volumes, "Volumes Read": 1, "Total Volumes": 2,
            "Date Started": null, "Date Finished": null, "Date Added": "", "Date Modified": "",
        });
    });

    it("keeps the derived counts when the volume list cannot be read", async () => {
        const note = { Name: "Solo", Progress: 40, "Total Volumes": 5, Volumes: "oops" };
        const f = wireComics({ [SOLO]: stringifyNote(note) });
        await f.writer.rewrite("Comics/Solo");
        expect(f.props(SOLO)).toEqual({ ...note, Status: "Plan to read", Rating: 0, "Date Started": null, "Date Finished": null, "Date Added": "", "Date Modified": "" });
    });
});
