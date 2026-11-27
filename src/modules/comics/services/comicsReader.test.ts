import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeApp } from "../../../../test/helpers/fakeApp";
import { stringifyNote } from "../../../../test/helpers/writerFixture";
import { VaultLayout } from "../../../shared/storage/VaultLayout";
import { ComicsReader } from "./comicsReader";

describe("comics reader", () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it("reads Comics/ only and reports a hand edit", async () => {
        const fake = createFakeApp({
            "Hoard/Comics/Solo.md": stringifyNote({ Name: "Solo", "Chapters Read": 3 }),
            "Hoard/Movie/Dune.md": stringifyNote({ Name: "Dune" }),
        });
        const reader = new ComicsReader(fake.app.vault, fake.app.metadataCache, () => new VaultLayout("Hoard"));
        reader.start();
        expect(reader.list().map((e) => e.id)).toEqual(["Comics/Solo"]);
        const changed = vi.fn();
        reader.onChange(changed);
        fake.externalWrite("Hoard/Comics/Solo.md", stringifyNote({ Name: "Solo", "Chapters Read": 4 }));
        await vi.advanceTimersByTimeAsync(200);
        expect(reader.get("Comics/Solo")?.chaptersRead).toBe(4);
        expect(changed).toHaveBeenCalledOnce();
        reader.stop();
    });
});
