import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeApp } from "../../../../test/helpers/fakeApp";
import { stringifyNote } from "../../../../test/helpers/writerFixture";
import { VaultLayout } from "../../../shared/storage/VaultLayout";
import { BooksReader } from "./booksReader";

describe("books reader", () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it("reads Books/ only and reports a hand edit", async () => {
        const fake = createFakeApp({
            "Hoard/Books/Dune.md": stringifyNote({ Name: "Dune", "Pages Read": 30 }),
            "Hoard/Comics/Solo.md": stringifyNote({ Name: "Solo" }),
        });
        const reader = new BooksReader(fake.app.vault, fake.app.metadataCache, () => new VaultLayout("Hoard"));
        reader.start();
        expect(reader.list().map((e) => e.id)).toEqual(["Books/Dune"]);
        const changed = vi.fn();
        reader.onChange(changed);
        fake.externalWrite("Hoard/Books/Dune.md", stringifyNote({ Name: "Dune", "Pages Read": 40 }));
        await vi.advanceTimersByTimeAsync(200);
        expect(reader.get("Books/Dune")?.pagesRead).toBe(40);
        expect(changed).toHaveBeenCalledOnce();
        reader.stop();
    });
});
