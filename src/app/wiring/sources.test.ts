import { describe, expect, it, vi } from "vitest";
import { parse, stringify } from "yaml";
import { createFakeApp } from "../../../test/helpers/fakeApp";
import { Plugin, requestUrl as mockRequest } from "../../../test/__mocks__/obsidian";
import { LocalStore } from "../../shared/storage/LocalStore";
import type { SecretBackend } from "../../shared/storage/SecretStore";
import { startSettings } from "./settings";
import { obsidianHttp, wireSources } from "./sources";
import { wireWatchlist } from "./watchlist";

async function wire(secretStorage?: SecretBackend, endpoint = "") {
    const fake = createFakeApp({ "Hoard/Movie/Heat.md": "---\nName: Heat\nIMDb ID: tt0113277\n---\n" });
    const settings = await startSettings(fake.app.vault, { parse, stringify }, () => undefined, vi.fn());
    const plugin = Object.assign(new Plugin(), { app: fake.app });
    const watchlist = wireWatchlist(plugin, settings, vi.fn());
    watchlist.reader.start();
    let file: unknown;
    let failing = false;
    const local = new LocalStore({
        loadData: () => Promise.resolve(file),
        saveData: (d) => {
            if (failing) return Promise.reject(new Error("disk"));
            file = d;
            return Promise.resolve();
        },
    });
    await local.load();
    const sources = wireSources({ app: { secretStorage } }, { local, watchlist, endpoint: () => endpoint });
    return { sources, watchlist, failSaves: () => void (failing = true), saved: () => JSON.stringify(file ?? null), vault: () => JSON.stringify([...fake.files.values()]) };
}

function memorySecrets(): SecretBackend & { kept: Map<string, string> } {
    const kept = new Map<string, string>();
    return { kept, getSecret: (id) => kept.get(id) ?? null };
}

describe("wireSources", () => {
    it("reads keys under the default names and never writes", async () => {
        const secrets = memorySecrets();
        secrets.kept.set("hoard-tmdb-key", " tmdb-secret ");
        const { sources, saved } = await wire(secrets);
        expect(sources.keys()).toEqual({ tmdbKey: "tmdb-secret" });
        expect(sources.gateway.hasKey("tmdb")).toBe(true);
        expect(saved()).not.toContain("tmdb-secret");
        expect("setSecret" in secrets).toBe(false);
    });

    it("makes nokey fields due again once a key appeared, and only then", async () => {
        const secrets = memorySecrets();
        const { sources } = await wire(secrets);
        const changed = vi.fn(() => Promise.resolve());
        sources.onKeysChanged(changed);
        await sources.cache.recordCheck("imdb:tt0113277", "studio", "nokey");
        await sources.syncKeys();
        expect(changed).not.toHaveBeenCalled();
        expect(sources.cache.due("imdb:tt0113277", "studio")).toBe(false);
        secrets.kept.set("hoard-tmdb-key", "k");
        await sources.syncKeys();
        expect(changed).toHaveBeenCalledTimes(1);
        expect(sources.cache.due("imdb:tt0113277", "studio")).toBe(true);
        await sources.syncKeys();
        expect(changed).toHaveBeenCalledTimes(1);
    });

    it("stops calling a listener that unsubscribed", async () => {
        const secrets = memorySecrets();
        const { sources } = await wire(secrets);
        const changed = vi.fn(() => Promise.resolve());
        const off = sources.onKeysChanged(changed);
        secrets.kept.set("hoard-tmdb-key", "k");
        await sources.syncKeys();
        expect(changed).toHaveBeenCalledTimes(1);
        off();
        secrets.kept.delete("hoard-tmdb-key");
        await sources.syncKeys();
        expect(changed).toHaveBeenCalledTimes(1);
    });

    it("unsubscribes exactly its own listener, however often it is called", async () => {
        const secrets = memorySecrets();
        const { sources } = await wire(secrets);
        const first = vi.fn(() => Promise.resolve());
        const second = vi.fn(() => Promise.resolve());
        const offFirst = sources.onKeysChanged(first);
        sources.onKeysChanged(second);
        offFirst();
        offFirst();
        secrets.kept.set("hoard-tmdb-key", "k");
        await sources.syncKeys();
        expect(first).not.toHaveBeenCalled();
        expect(second).toHaveBeenCalledTimes(1);
    });

    it("has no key without secret storage", async () => {
        const { sources } = await wire();
        expect(sources.keys()).toEqual({});
        expect(sources.gateway.hasKey("omdb")).toBe(false);
    });

    it("refreshes entries of the watchlist through the wired gateway", async () => {
        const { sources } = await wire();
        expect(await sources.refresh.refreshEntry("Movie/Heat")).toBe("notfound");
        expect(await sources.refresh.refreshEntry("Movie/Missing")).toBe("noid");
    });
});

describe("sources actions", () => {
    it("follows a picked secret name, stores only the name and reports its state", async () => {
        const backend = memorySecrets();
        backend.kept.set("my-omdb", "fake-omdb");
        const { sources, saved, vault } = await wire(backend);
        await sources.cache.recordCheck("imdb:tt0113277", "studio", "nokey");
        expect(sources.actions.secret("omdbKey")).toEqual({ name: "hoard-omdb-key", custom: false, found: false });
        await sources.actions.setSecret("omdbKey", "my-omdb");
        expect(sources.actions.secret("omdbKey")).toEqual({ name: "my-omdb", custom: true, found: true });
        expect(sources.gateway.hasKey("omdb")).toBe(true);
        expect(sources.cache.due("imdb:tt0113277", "studio")).toBe(true);
        expect(saved()).toContain("my-omdb");
        expect(saved()).not.toContain("fake-omdb");
        expect(vault()).not.toContain("fake-omdb");
        await sources.actions.setSecret("omdbKey", null);
        expect(sources.actions.secret("omdbKey")).toEqual({ name: "", custom: true, found: false });
        expect(sources.gateway.hasKey("omdb")).toBe(false);
        expect(saved()).not.toContain("my-omdb");
    });

    it("treats a picked secret this device lacks as no key", async () => {
        const { sources } = await wire(memorySecrets());
        await sources.actions.setSecret("tmdbKey", "elsewhere");
        expect(sources.actions.secret("tmdbKey")).toEqual({ name: "elsewhere", custom: true, found: false });
        expect(sources.gateway.hasKey("tmdb")).toBe(false);
        expect(await sources.actions.test("tmdb")).toEqual({ ok: false, text: "No key" });
    });

    it("still compares the keys when the picked name could not be stored", async () => {
        const backend = memorySecrets();
        backend.kept.set("my-omdb", "fake-omdb");
        const { sources, failSaves } = await wire(backend);
        const changed = vi.fn(() => Promise.resolve());
        sources.onKeysChanged(changed);
        failSaves();
        await expect(sources.actions.setSecret("omdbKey", "my-omdb")).rejects.toThrow("disk");
        expect(sources.gateway.hasKey("omdb")).toBe(true);
        expect(changed).toHaveBeenCalledTimes(1);
    });

    it("picks up a secret created while the settings were open, when they close", async () => {
        const backend = memorySecrets();
        const { sources } = await wire(backend);
        const changed = vi.fn(() => Promise.resolve());
        sources.onKeysChanged(changed);
        backend.kept.set("hoard-tmdb-key", "fake-tmdb");
        sources.actions.closed();
        await vi.waitFor(() => expect(changed).toHaveBeenCalledTimes(1));
    });

    it("tests a key against its source and answers with the short error", async () => {
        const backend = memorySecrets();
        const { sources } = await wire(backend);
        expect(await sources.actions.test("tmdb")).toEqual({ ok: false, text: "No key" });
        backend.kept.set("hoard-tmdb-key", "fake-tmdb");
        mockRequest.reply = { status: 200, text: JSON.stringify({ id: 550 }) };
        expect(await sources.actions.test("tmdb")).toEqual({ ok: true });
        expect(mockRequest.calls.at(-1)?.url).toContain("/movie/550");
        mockRequest.reply = { status: 401, text: "{}" };
        expect(await sources.actions.test("tmdb")).toEqual({ ok: false, text: "Credential refused" });
        backend.kept.set("hoard-omdb-key", "fake-omdb");
        mockRequest.reply = { status: 200, text: JSON.stringify({ Response: "True", Title: "x", imdbID: "tt0111161" }) };
        expect(await sources.actions.test("omdb")).toEqual({ ok: true });
    });

    it("fails the Comic Vine test when nothing tests it", async () => {
        const { sources } = await wire(memorySecrets());
        expect(await sources.actions.test("comicvine")).toMatchObject({ ok: false });
    });

    it("tests the Tenrai endpoint of the setting and sends the key only there", async () => {
        const backend = memorySecrets();
        backend.kept.set("hoard-tenrai-key", "fake-tenrai");
        const { sources } = await wire(backend, "https://jikan.example.org/v4");
        mockRequest.reply = { status: 200, text: JSON.stringify({ data: { mal_id: 1 } }) };
        expect(await sources.actions.test("tenrai")).toEqual({ ok: true });
        expect(mockRequest.calls.at(-1)).toMatchObject({
            url: "https://jikan.example.org/v4/anime/1",
            headers: { Authorization: "Bearer fake-tenrai" },
        });
    });
});

describe("obsidianHttp", () => {
    it("hands the response headers on with lower-cased names", async () => {
        mockRequest.reply = { status: 429, text: "", headers: { "Retry-After": "7" } } as typeof mockRequest.reply;
        const res = await obsidianHttp({ url: "https://example.test/x" });
        expect(res.headers).toEqual({ "retry-after": "7" });
    });

    it("asks Obsidian without throwing on an error status", async () => {
        mockRequest.reply = { status: 401, text: "{}" };
        const res = await obsidianHttp({ url: "https://example.test/x", method: "GET", headers: { A: "b" } });
        expect(res).toEqual({ status: 401, text: "{}", headers: {} });
        expect(mockRequest.calls.at(-1)).toEqual({ url: "https://example.test/x", method: "GET", headers: { A: "b" }, body: undefined, throw: false });
    });
});
