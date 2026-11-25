import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stringify } from "yaml";
import { createFakeApp } from "../../../../test/helpers/fakeApp";
import { VaultLayout } from "../../../shared/storage/VaultLayout";
import { WatchlistReader } from "./WatchlistReader";

const note = (props: Record<string, unknown>, body = ""): string => `---\n${stringify(props)}---\n${body}`;

const HOARD = new VaultLayout("Hoard");

async function makeReader(files: Record<string, string>, layout: () => VaultLayout = () => HOARD) {
    const fake = createFakeApp(files);
    const { vault, metadataCache } = fake.app;
    const reader = new WatchlistReader(vault, metadataCache, layout);
    reader.start();
    await Promise.resolve();
    const changed = vi.fn();
    reader.onChange(changed);
    return { fake, reader, changed };
}

/** Lets the fake's queued vault events run, then the reader's 150 ms batch. */
async function flushSignals(): Promise<void> {
    for (let i = 0; i < 5; i++) await Promise.resolve();
    vi.advanceTimersByTime(150);
}

const ids = (reader: WatchlistReader): string[] => reader.list().map((e) => e.id).sort();

describe("WatchlistReader", () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it("lists notes of the three type folders only and follows external changes", async () => {
        const { fake, reader, changed } = await makeReader({
            "Hoard/Series/Dark.md": note({ Status: "Watching" }),
            "Hoard/Books/Dune.md": note({ Name: "Dune" }),
            "Hoard/Movie/Bad.md": "---\nStatus: [\n---\n",
        });
        expect(ids(reader)).toEqual(["Series/Dark"]);

        fake.externalRename("Hoard/Series/Dark.md", "Hoard/Anime/Dark.md");
        await flushSignals();

        expect(reader.get("Anime/Dark")?.type).toBe("Anime");
        expect(reader.get("Series/Dark")).toBeUndefined();
        expect(changed).toHaveBeenCalledTimes(1);
    });

    it("reads the type folders in the vault root when the base lies there", async () => {
        const { reader } = await makeReader({
            "Hoard.base": "hoard:\n  version: 1\n",
            "Series/Dark.md": note({ Name: "Dark" }),
            "Movie/Heat.md": note({ Name: "Heat" }),
            "Recipes/Soup.md": note({ Name: "Soup" }),
        }, () => new VaultLayout(""));
        expect(ids(reader)).toEqual(["Movie/Heat", "Series/Dark"]);
    });

    it("takes only notes with a property directly inside a type folder (R1)", async () => {
        const { reader } = await makeReader({
            "Hoard/Series/Severance.md": note({ Name: "Severance" }),
            "Hoard/Series/Extras/Bonus.md": note({ Name: "Bonus" }),
            "Hoard/Recipes/Soup.md": note({ Name: "Soup" }),
            "Hoard/Movie/Readme.md": "No properties here.\n",
            "Hoard/Movie/Empty.md": "---\n---\nEmpty block.\n",
            "Hoard/Movie/Poster.png": "binary",
            "Series/Outside.md": note({ Name: "Outside" }),
        });
        expect(ids(reader)).toEqual(["Series/Severance"]);
        expect(reader.get("Series/Severance")).toMatchObject({ name: "Severance", type: "Series" });
    });

    it("decides the type by the folder, not by the Type property", async () => {
        const { reader } = await makeReader({ "Hoard/Movie/Odd.md": note({ Type: "Series", Status: "Watching" }) });
        expect(reader.get("Movie/Odd")).toMatchObject({ type: "Movie", status: "Watching", seasons: [] });
    });

    it("skips a note with invalid YAML and keeps the others (R4)", async () => {
        const { reader } = await makeReader({
            "Hoard/Movie/Broken.md": "---\nName: [unclosed\nStatus: : : Watching\n---\n",
            "Hoard/Movie/Heat.md": note({ Name: "Heat" }),
            "Hoard/Anime/Frieren.md": note({ Name: "Frieren" }),
        });
        expect(ids(reader)).toEqual(["Anime/Frieren", "Movie/Heat"]);
    });

    it("bundles several external changes into one notification (R8)", async () => {
        const { fake, reader, changed } = await makeReader({
            "Hoard/Series/Severance.md": note({ Status: "Watching" }),
            "Hoard/Movie/Heat.md": note({ Name: "Heat" }),
        });
        fake.externalWrite("Hoard/Series/Severance.md", note({ Status: "Dropped" }));
        fake.externalWrite("Hoard/Anime/Frieren.md", note({ Name: "Frieren" }));
        fake.externalDelete("Hoard/Movie/Heat.md");
        await flushSignals();

        expect(changed).toHaveBeenCalledTimes(1);
        expect(ids(reader)).toEqual(["Anime/Frieren", "Series/Severance"]);
        expect(reader.get("Series/Severance")?.status).toBe("Dropped");
    });

    it("drops an entry moved out of the type folders and takes it back when it returns", async () => {
        const { fake, reader, changed } = await makeReader({ "Hoard/Series/Severance.md": note({ Name: "Severance" }) });

        fake.externalRename("Hoard/Series/Severance.md", "Hoard/Archive/Severance.md");
        await flushSignals();
        expect(reader.list()).toEqual([]);

        fake.externalRename("Hoard/Archive/Severance.md", "Hoard/Series/Severance.md");
        await flushSignals();
        expect(ids(reader)).toEqual(["Series/Severance"]);
        expect(changed).toHaveBeenCalledTimes(2);
    });

    it("does not notify when an edit leaves the entry unchanged, or touches no entry", async () => {
        const { fake, changed } = await makeReader({ "Hoard/Movie/Heat.md": note({ Name: "Heat" }) });
        fake.externalWrite("Hoard/Movie/Heat.md", note({ Name: "Heat" }, "## Notes\n\nNew text.\n"));
        fake.externalWrite("Hoard/Books/Dune.md", note({ Name: "Dune" }));
        fake.externalWrite("Hoard/Movie/Readme.md", "No properties.\n");
        fake.externalRename("Hoard/Books/Dune.md", "Hoard/Books/Dune 2.md");
        await flushSignals();
        expect(changed).not.toHaveBeenCalled();
    });

    it("drops an entry whose note loses its properties", async () => {
        const { fake, reader, changed } = await makeReader({ "Hoard/Movie/Heat.md": note({ Name: "Heat" }) });
        fake.externalWrite("Hoard/Movie/Heat.md", "---\nName: [\n---\n");
        await flushSignals();
        expect(reader.list()).toEqual([]);
        expect(changed).toHaveBeenCalledTimes(1);
    });

    it("notifies an own write once, not again for its echo (own-echo)", async () => {
        const { fake, reader, changed } = await makeReader({ "Hoard/Series/Dark.md": note({ Status: "Watching" }) });
        const file = fake.app.vault.getMarkdownFiles()[0];
        if (!file) throw new Error("fixture missing");

        await fake.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
            fm.Status = "Completed";
            reader.noteOwnWrite("Series/Dark", { ...fm });
        });
        expect(reader.get("Series/Dark")?.status).toBe("Completed");
        await flushSignals();
        await flushSignals();

        expect(changed).toHaveBeenCalledTimes(1);
    });

    it("ignores an own write for an id outside the type folders", async () => {
        const { reader, changed } = await makeReader({});
        reader.noteOwnWrite("Books/Dune", { Name: "Dune" });
        await flushSignals();
        expect(reader.list()).toEqual([]);
        expect(changed).not.toHaveBeenCalled();
    });

    it("reads from the root the layout gives (R9)", async () => {
        const { reader } = await makeReader({
            "Media/Series/Dark.md": note({ Name: "Dark" }),
            "Hoard/Series/Severance.md": note({ Name: "Severance" }),
        }, () => new VaultLayout("Media"));
        expect(ids(reader)).toEqual(["Series/Dark"]);
    });

    it("reads again from the new root when the root changes (settings R4)", async () => {
        let layout = HOARD;
        const { reader, changed } = await makeReader({
            "Media/Series/Dark.md": note({ Name: "Dark" }),
            "Hoard/Series/Severance.md": note({ Name: "Severance" }),
        }, () => layout);
        expect(ids(reader)).toEqual(["Series/Severance"]);
        layout = new VaultLayout("Media");
        reader.rescan();
        expect(ids(reader)).toEqual(["Series/Dark"]);
        await flushSignals();
        expect(changed).toHaveBeenCalledTimes(1);
    });

    it("stops listening: a removed listener and a stopped reader hear nothing", async () => {
        const fake = createFakeApp({ "Hoard/Movie/Heat.md": note({ Name: "Heat" }) });
        const reader = new WatchlistReader(fake.app.vault, fake.app.metadataCache, () => HOARD);
        reader.start();
        const kept = vi.fn();
        const removed = vi.fn();
        reader.onChange(kept);
        reader.onChange(removed)();

        fake.externalWrite("Hoard/Movie/Heat.md", note({ Name: "Heat 2" }));
        await Promise.resolve();
        await Promise.resolve();
        reader.stop();
        vi.advanceTimersByTime(150);
        fake.externalDelete("Hoard/Movie/Heat.md");
        await flushSignals();

        expect(kept).not.toHaveBeenCalled();
        expect(removed).not.toHaveBeenCalled();
        expect(reader.get("Movie/Heat")?.name).toBe("Heat 2");
    });
});
