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
    const local = new LocalStore({
        loadData: () => Promise.resolve(file),
        saveData: (d) => {
            file = d;
            return Promise.resolve();
        },
    });
    await local.load();
    const sources = wireSources({ app: { secretStorage } }, { local, watchlist, endpoint: () => endpoint });
    return { sources, watchlist, saved: () => JSON.stringify(file ?? null), vault: () => JSON.stringify([...fake.files.values()]) };
}

function memorySecrets(): SecretBackend & { kept: Map<string, string> } {
    const kept = new Map<string, string>();
    return { kept, getSecret: (id) => kept.get(id) ?? null, setSecret: (id, v) => void kept.set(id, v) };
}

describe("wireSources", () => {
    it("keeps keys in secret storage, never in data.json, and makes nokey fields due again", async () => {
        const secrets = memorySecrets();
        const { sources, saved } = await wire(secrets);
        await sources.cache.recordCheck("imdb:tt0113277", "studio", "nokey");
        expect(sources.gateway.hasKey("tmdb")).toBe(false);
        expect(await sources.setKeys({ tmdbKey: "  tmdb-secret " })).toEqual([]);
        expect(sources.gateway.hasKey("tmdb")).toBe(true);
        expect([...secrets.kept.values()]).toEqual(["tmdb-secret"]);
        expect(sources.cache.due("imdb:tt0113277", "studio")).toBe(true);
        expect(saved()).not.toContain("tmdb-secret");
    });

    it("holds a key for the session when Obsidian has no secret storage", async () => {
        const { sources, saved } = await wire();
        expect(await sources.setKeys({ omdbKey: "omdb-secret" })).toEqual(["omdbKey"]);
        expect(sources.gateway.hasKey("omdb")).toBe(true);
        expect(saved()).not.toContain("omdb-secret");
        await sources.setKeys({ omdbKey: "" });
        expect(sources.gateway.hasKey("omdb")).toBe(false);
    });

    it("drops the session key once the device keeps it", async () => {
        const secrets = memorySecrets();
        let refuse = true;
        const backend: SecretBackend = { getSecret: (id) => secrets.getSecret(id), setSecret: (id, v) => (refuse ? undefined : secrets.setSecret(id, v)) };
        const { sources } = await wire(backend);
        await sources.setKeys({ tmdbKey: "first" });
        refuse = false;
        expect(await sources.setKeys({ tmdbKey: "second" })).toEqual([]);
        await sources.setKeys({});
        expect(sources.secrets.read().tmdbKey).toBe("second");
        expect(sources.gateway.hasKey("tmdb")).toBe(true);
    });

    it("refreshes entries of the watchlist through the wired gateway", async () => {
        const { sources } = await wire();
        expect(await sources.refresh.refreshEntry("Movie/Heat")).toBe("failed");
        expect(await sources.refresh.refreshEntry("Movie/Missing")).toBe("noid");
    });
});

describe("sources actions", () => {
    it("keeps keys out of the vault and the data file", async () => {
        const backend = memorySecrets();
        const { sources, saved, vault } = await wire(backend);
        await sources.cache.recordCheck("imdb:tt0113277", "studio", "nokey");
        expect(await sources.actions.setKey("tmdbKey", "  fake-abc ")).toBe(true);
        expect(backend.kept.get("hoard-tmdb-key")).toBe("fake-abc");
        expect(sources.actions.key("tmdbKey")).toBe("fake-abc");
        expect(sources.cache.due("imdb:tt0113277", "studio")).toBe(true);
        expect(saved()).not.toContain("fake-abc");
        expect(vault()).not.toContain("fake-abc");
    });

    it("reports a key the device would not keep, and still uses it for the session", async () => {
        const { sources } = await wire();
        expect(await sources.actions.setKey("omdbKey", "fake-omdb")).toBe(false);
        expect(sources.actions.key("omdbKey")).toBe("fake-omdb");
    });

    it("tests a key against its source and answers with the short error", async () => {
        const { sources } = await wire(memorySecrets());
        expect(await sources.actions.test("tmdb")).toEqual({ ok: false, text: "No key" });
        await sources.actions.setKey("tmdbKey", "fake-tmdb");
        mockRequest.reply = { status: 200, text: JSON.stringify({ id: 550 }) };
        expect(await sources.actions.test("tmdb")).toEqual({ ok: true });
        expect(mockRequest.calls.at(-1)?.url).toContain("/movie/550");
        mockRequest.reply = { status: 401, text: "{}" };
        expect(await sources.actions.test("tmdb")).toEqual({ ok: false, text: "Credential refused" });
        await sources.actions.setKey("omdbKey", "fake-omdb");
        mockRequest.reply = { status: 200, text: JSON.stringify({ Response: "True", Title: "x", imdbID: "tt0111161" }) };
        expect(await sources.actions.test("omdb")).toEqual({ ok: true });
    });

    it("fails the Comic Vine test when nothing tests it", async () => {
        const { sources } = await wire(memorySecrets());
        expect(await sources.actions.test("comicvine")).toMatchObject({ ok: false });
    });

    it("tests the Tenrai endpoint of the setting and sends the key only there", async () => {
        const { sources } = await wire(memorySecrets(), "https://jikan.example.org/v4");
        await sources.actions.setKey("tenraiKey", "fake-tenrai");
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
