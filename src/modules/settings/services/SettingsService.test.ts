import { afterEach, describe, expect, it, vi } from "vitest";
import { parse, stringify } from "yaml";
import { createFakeApp } from "../../../../test/helpers/fakeApp";
import { SharedConfigStore } from "../../../shared/storage/SharedConfigStore";
import { VaultLayout } from "../../../shared/storage/VaultLayout";
import type { Notify } from "../../../shared/storage/storageTypes";
import { SHARED_SETTING_KEYS } from "../domain/defaults";
import { SettingsService } from "./SettingsService";

const BASE = "Hoard/Hoard.base";
const tick = (): Promise<unknown> => new Promise((r) => setTimeout(r, 0));

/** A service on a fake vault whose root is `Hoard`. */
async function makeService(files: Record<string, string>, notify?: Notify) {
    const fake = createFakeApp(files);
    const store = new SharedConfigStore(fake.app.vault, () => new VaultLayout("Hoard"), { parse, stringify }, SHARED_SETTING_KEYS, undefined, notify);
    const svc = new SettingsService(store);
    await svc.load();
    return { fake, store, svc, read: (path: string) => fake.files.get(path) };
}

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe("SettingsService", () => {
    it("reads the block, a broken value falls back to its default (R6)", async () => {
        const { svc } = await makeService({ [BASE]: "hoard:\n  version: 1\n  episodeNumbering:\n  halfStarRatings: true\n" });
        expect(svc.get().episodeNumbering).toBe("absolute");
        expect(svc.get().halfStarRatings).toBe(true);
    });

    it("writes only inside the hoard block (R2)", async () => {
        const { svc, read } = await makeService({ [BASE]: "views:\n  - type: table\nhoard:\n  version: 1\n" });
        await svc.update((s) => { s.cardSize = 2; });
        expect(read(BASE)).toMatch(/^views:\n {2}- type: table\n/);
        expect(read(BASE)).toContain("cardSize: 2");
    });

    it("writes only the changed value and keeps unknown keys of the block (R2)", async () => {
        const { svc, read } = await makeService({ [BASE]: "hoard:\n  version: 1\n  futureKey: 1\n" });
        await svc.update((s) => { s.autoCompleteOnLastEpisode = false; });
        expect(read(BASE)).toBe("hoard:\n  version: 1\n  futureKey: 1\n  autoCompleteOnLastEpisode: false\n");
    });

    it("does not touch the file when no value changed (R2)", async () => {
        const { fake, svc } = await makeService({ [BASE]: "hoard:\n  version: 1\n" });
        const process = vi.spyOn(fake.app.vault, "process");
        await svc.update((s) => { s.statusColors.Watching = "#1D9E75"; });
        expect(process).not.toHaveBeenCalled();
    });

    it("writes a changed colour inside a list", async () => {
        const { svc, read } = await makeService({ [BASE]: "hoard:\n  version: 1\n" });
        await svc.update((s) => { s.priorities.push({ name: "Urgent", color: "#FF0000" }); });
        const block = (parse(read(BASE) ?? "") as { hoard: { priorities: unknown } }).hoard;
        expect(block.priorities).toEqual([...svc.get().priorities]);
    });

    it("keeps an unreadable block untouched and reports a code (R7)", async () => {
        const notify = vi.fn();
        vi.spyOn(console, "warn").mockImplementation(() => undefined);
        const { svc, read } = await makeService({ [BASE]: "hoard: [broken" }, notify);
        await svc.update((s) => { s.cardSize = 1; });
        expect(read(BASE)).toBe("hoard: [broken");
        expect(notify).toHaveBeenCalledWith("config-unreadable", "Hoard.base");
        expect(svc.get().cardSize).toBe(1);
    });

    it("retries an unsaved change on the next save (R7)", async () => {
        vi.spyOn(console, "warn").mockImplementation(() => undefined);
        const { fake, svc, read } = await makeService({ [BASE]: "hoard: [broken" });
        await svc.update((s) => { s.cardSize = 1; });
        fake.externalWrite(BASE, "hoard:\n  version: 1\n");
        await svc.update((s) => { s.halfStarRatings = true; });
        expect(read(BASE)).toContain("cardSize: 1");
        expect(read(BASE)).toContain("halfStarRatings: true");
    });

    it("tells listeners at once and stops after unsubscribe", async () => {
        const { svc } = await makeService({ [BASE]: "hoard:\n  version: 1\n" });
        const cb = vi.fn();
        const off = svc.onChange(cb);
        await svc.update((s) => { s.cardSize = 1; });
        expect(cb).toHaveBeenCalledTimes(1);
        off();
        await svc.update((s) => { s.cardSize = 2; });
        expect(cb).toHaveBeenCalledTimes(1);
    });

    it("applies a foreign change to the block and ignores the echo of its own write (R5)", async () => {
        const { fake, store, svc } = await makeService({ [BASE]: "hoard:\n  version: 1\n" });
        store.start();
        const cb = vi.fn();
        svc.onChange(cb);
        await svc.update((s) => { s.cardSize = 1; });
        await tick();
        expect(cb).toHaveBeenCalledTimes(1);
        fake.externalWrite(BASE, "hoard:\n  version: 1\n  cardTextStyle: inside\n");
        await tick();
        await tick();
        expect(cb).toHaveBeenCalledTimes(2);
        expect(svc.get().cardTextStyle).toBe("inside");
        store.stop();
    });

    describe("debounced update", () => {
        it("applies at once and saves once, 500 ms after the last change", async () => {
            vi.useFakeTimers();
            const { fake, svc } = await makeService({ [BASE]: "hoard:\n  version: 1\n" });
            const process = vi.spyOn(fake.app.vault, "process");
            await svc.update((s) => { s.cardSize = 1; }, { debounce: true });
            await svc.update((s) => { s.cardSize = 2; }, { debounce: true });
            expect(svc.get().cardSize).toBe(2);
            await vi.advanceTimersByTimeAsync(499);
            expect(process).not.toHaveBeenCalled();
            await vi.advanceTimersByTimeAsync(1);
            expect(process).toHaveBeenCalledTimes(1);
            expect(fake.files.get(BASE)).toContain("cardSize: 2");
        });

        it("a direct update covers the pending one, the timer does not save again", async () => {
            vi.useFakeTimers();
            const { fake, svc } = await makeService({ [BASE]: "hoard:\n  version: 1\n" });
            const process = vi.spyOn(fake.app.vault, "process");
            await svc.update((s) => { s.cardSize = 1; }, { debounce: true });
            await svc.update((s) => { s.halfStarRatings = true; });
            await vi.advanceTimersByTimeAsync(1000);
            expect(process).toHaveBeenCalledTimes(1);
            expect(fake.files.get(BASE)).toContain("cardSize: 1");
        });

        it("flush saves a pending change now and only once", async () => {
            vi.useFakeTimers();
            const { fake, svc } = await makeService({ [BASE]: "hoard:\n  version: 1\n" });
            const process = vi.spyOn(fake.app.vault, "process");
            await svc.update((s) => { s.cardSizePhone = -2; }, { debounce: true });
            await svc.flush();
            expect(fake.files.get(BASE)).toContain("cardSizePhone: -2");
            await vi.advanceTimersByTimeAsync(1000);
            expect(process).toHaveBeenCalledTimes(1);
        });

        it("flush without a pending change writes nothing", async () => {
            const { fake, svc } = await makeService({ [BASE]: "hoard:\n  version: 1\n" });
            const process = vi.spyOn(fake.app.vault, "process");
            await svc.flush();
            expect(process).not.toHaveBeenCalled();
        });

        it("logs a failed delayed save instead of throwing", async () => {
            vi.useFakeTimers();
            const { store, svc } = await makeService({ [BASE]: "hoard:\n  version: 1\n" });
            vi.spyOn(store, "update").mockRejectedValue(new Error("disk"));
            const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
            await svc.update((s) => { s.cardSize = 1; }, { debounce: true });
            await vi.advanceTimersByTimeAsync(500);
            expect(error).toHaveBeenCalled();
        });
    });
});
