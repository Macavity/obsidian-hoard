import { describe, expect, it } from "vitest";
import { stringify } from "yaml";
import { createFakeApp } from "../../../../test/helpers/fakeApp";
import { VaultLayout } from "../../../shared/storage/VaultLayout";
import { WatchlistReader } from "./WatchlistReader";

describe("WatchlistReader", () => {
    it("decides the type by the folder, not by the Type property", () => {
        const fake = createFakeApp({ "Hoard/Movie/Odd.md": `---\n${stringify({ Type: "Series", Status: "Watching" })}---\n` });
        const reader = new WatchlistReader(fake.app.vault, fake.app.metadataCache, () => new VaultLayout("Hoard"));
        reader.start();
        expect(reader.get("Movie/Odd")).toMatchObject({ type: "Movie", status: "Watching", seasons: [] });
        reader.stop();
    });
});
