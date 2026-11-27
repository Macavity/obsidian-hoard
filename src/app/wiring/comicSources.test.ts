import { describe, expect, it, vi } from "vitest";
import { parse, stringify } from "yaml";
import { createFakeApp } from "../../../test/helpers/fakeApp";
import { Plugin, requestUrl as mockRequest } from "../../../test/__mocks__/obsidian";
import { LocalStore } from "../../shared/storage/LocalStore";
import type { SecretBackend } from "../../shared/storage/SecretStore";
import { wireComics } from "./comics";
import { testComicVine, wireComicSources } from "./comicSources";
import { startSettings } from "./settings";
import { wireSources } from "./sources";
import { wireWatchlist } from "./watchlist";

function memorySecrets(): SecretBackend & { kept: Map<string, string> } {
    const kept = new Map<string, string>();
    return { kept, getSecret: (id) => kept.get(id) ?? null, setSecret: (id, v) => void kept.set(id, v) };
}

async function wire() {
    const fake = createFakeApp({ "Hoard/Comics/Saga.md": "---\nName: Saga\nComic Vine ID: 46568\n---\n" });
    const settings = await startSettings(fake.app.vault, { parse, stringify }, () => undefined, vi.fn());
    const plugin = Object.assign(new Plugin(), { app: fake.app });
    const watchlist = wireWatchlist(plugin, settings, vi.fn());
    const comicsOwner = wireComics(plugin, settings, vi.fn());
    comicsOwner.reader.start();
    let file: unknown;
    const local = new LocalStore({ loadData: () => Promise.resolve(file), saveData: (d) => { file = d; return Promise.resolve(); } });
    await local.load();
    const backend = memorySecrets();
    let comics: ReturnType<typeof wireComicSources> | null = null;
    const sources = wireSources({ app: { secretStorage: backend } }, { local, watchlist, endpoint: () => "", comicVine: () => testComicVine(comics) });
    const keys = () => ({ comicVine: sources.actions.key("comicVineKey"), tenrai: sources.actions.key("tenraiKey") });
    comics = wireComicSources({ local, comics: comicsOwner, keys, endpoint: () => "", tenrai: sources.tenraiPace });
    const wired = comics;
    sources.onKeysChanged(() => wired.cache.resetNoKey());
    return { sources, comics: wired, backend, saved: () => JSON.stringify(file ?? null) };
}

describe("wireComicSources", () => {
    it("makes the comics' fields that waited for a key due again when a key changes, and keeps the key out of the data", async () => {
        const { sources, comics, backend, saved } = await wire();
        expect(await comics.refresh.refreshEntry("Comics/Saga")).toBe("failed");
        expect(comics.cache.due("comicvine:46568", "details")).toBe(false);
        expect(await sources.actions.setKey("comicVineKey", " fake-cv ")).toBe(true);
        expect(backend.kept.get("hoard-comicvine-key")).toBe("fake-cv");
        expect(comics.gateway.hasKey()).toBe(true);
        expect(comics.cache.due("comicvine:46568", "details")).toBe(true);
        expect(saved()).not.toContain("fake-cv");
    });

    it("tests the Comic Vine key through the comics' gateway and names the reason, never the key", async () => {
        const { sources } = await wire();
        expect(await sources.actions.test("comicvine")).toEqual({ ok: false, text: "No key" });
        await sources.actions.setKey("comicVineKey", "fake-cv");
        mockRequest.reply = { status: 200, text: JSON.stringify({ status_code: 1, results: [] }) };
        expect(await sources.actions.test("comicvine")).toEqual({ ok: true });
        expect(mockRequest.calls.at(-1)?.url).toContain("comicvine.gamespot.com/api/search/");
        mockRequest.reply = { status: 200, text: JSON.stringify({ status_code: 100, error: "Invalid API Key" }) };
        const refused = await sources.actions.test("comicvine");
        expect(refused).toEqual({ ok: false, text: "Credential refused" });
        expect(JSON.stringify(refused)).not.toContain("fake-cv");
    });

    it("answers a failed test when the comics are not wired, and maps a failed ping", async () => {
        await expect(testComicVine(null)).rejects.toMatchObject({ source: "comicvine", reason: "network" });
        await expect(testComicVine({ gateway: { ping: () => Promise.resolve("failed" as const) } })).rejects.toMatchObject({ reason: "network" });
    });
});
