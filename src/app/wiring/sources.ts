import { requestUrl } from "obsidian";
import type { SourcesActions, SourceTestResult, TestedSource } from "../../modules/settings/ui/sourceRows";
import { SourceCache } from "../../modules/watchlist/services/SourceCache";
import { SourceGateway } from "../../modules/watchlist/services/SourceGateway";
import { SourceRefreshService } from "../../modules/watchlist/services/SourceRefreshService";
import { ApiCheckQueue } from "../../shared/api/apiCheckQueue";
import { ApiError } from "../../shared/api/apiError";
import { createThrottle, type Http } from "../../shared/api/http";
import { testOmdbKey } from "../../shared/api/omdbApi";
import { resolveTenraiEndpoint, TENRAI_GAP_MS, testTenrai } from "../../shared/api/tenraiApi";
import { testTmdbKey } from "../../shared/api/tmdbApi";
import { apiErrorShort } from "../../shared/i18n/apiErrorText";
import type { LocalStore } from "../../shared/storage/LocalStore";
import { type SecretBackend, type SecretKey, SecretStore, type SecretValues } from "../../shared/storage/SecretStore";
import type { WatchlistWiring } from "./watchlist";

/** What the rest of the app uses from the sources wiring. */
export interface SourcesWiring {
    secrets: SecretStore;
    cache: SourceCache;
    gateway: SourceGateway;
    refresh: SourceRefreshService;
    /**
     * Stores the keys and makes every field that waited for a key due again. Returns the keys the device would not
     * keep; those hold for this session only, never in data.json or the vault.
     */
    setKeys(values: SecretValues): Promise<SecretKey[]>;
    /** Key access and key tests, for the settings tab; "Refresh all titles" is added by the composition, which owns the dialog. */
    actions: Omit<SourcesActions, "refreshAll">;
    /** Every Tenrai request of the plugin goes through this pace, the comics' included. */
    tenraiPace: <T>(task: () => Promise<T>) => Promise<T>;
    /** Runs after every change of the keys, once the watchlist's waiting fields are due again. */
    onKeysChanged(cb: () => Promise<void>): void;
    /** The plugin unloads: background fetches that have not started are dropped. */
    stop(): void;
}

export type SourcesHost = { app: { secretStorage?: SecretBackend } };

/** Obsidian's request, which answers every status instead of throwing; the transport of every source client. */
export const obsidianHttp: Http = async (req) => {
    const res = await requestUrl({ url: req.url, method: req.method, headers: req.headers, body: req.body, throw: false });
    const sent: Record<string, string> | undefined = res.headers; // a test double may leave it out
    const headers = Object.fromEntries(Object.entries(sent ?? {}).map(([name, value]) => [name.toLowerCase(), value]));
    return { status: res.status, text: res.text, headers };
};

const SECRET_KEYS: readonly SecretKey[] = ["tmdbKey", "omdbKey", "tenraiKey", "comicVineKey"];

/** An Obsidian without secret storage keeps nothing, so every key is reported and lives for the session. */
const NO_SECRET_STORAGE: SecretBackend = { getSecret: () => null, setSecret: () => undefined };

/** A keyed source without a key fails its test as such, without a request. */
function keyed(source: "tmdb" | "omdb", key: string, test: (http: Http, key: string) => Promise<void>): Promise<void> {
    if (!key) return Promise.reject(new ApiError(source, "no-key", `${source} test without a key`));
    return test(obsidianHttp, key);
}

/** The settings tab's view of the sources: keys through `setKeys`, tests on the keys in use. */
function sourcesActions(current: () => SecretValues, setKeys: SourcesWiring["setKeys"], endpoint: () => string, comicVine: () => Promise<void>): SourcesWiring["actions"] {
    const run = (source: TestedSource): Promise<void> => {
        const v = current();
        if (source === "tmdb") return keyed("tmdb", v.tmdbKey ?? "", testTmdbKey);
        if (source === "omdb") return keyed("omdb", v.omdbKey ?? "", testOmdbKey);
        if (source === "comicvine") return comicVine();
        return testTenrai(obsidianHttp, resolveTenraiEndpoint(endpoint(), v.tenraiKey ?? ""));
    };
    return {
        key: (name) => current()[name] ?? "",
        setKey: async (name, value) => (await setKeys({ [name]: value })).length === 0,
        test: async (source): Promise<SourceTestResult> => {
            try {
                await run(source);
                return { ok: true };
            } catch (error) {
                return { ok: false, text: apiErrorShort(error) };
            }
        },
    };
}

/**
 * Builds the source cache, the gateway and the refresh service on the device store and the watchlist. Keys come
 * from Obsidian's secret storage, a key the device would not keep from the session. `endpoint` is the Tenrai
 * endpoint setting ('' = default); `comicVine` tests the Comic Vine key, which the comics' sources own.
 */
export function wireSources(
    plugin: SourcesHost,
    parts: { local: LocalStore; watchlist: WatchlistWiring; endpoint: () => string; comicVine?: () => Promise<void> },
): SourcesWiring {
    const secrets = new SecretStore(plugin.app.secretStorage ?? NO_SECRET_STORAGE);
    const session: SecretValues = {};
    const current = (): SecretValues => ({ ...secrets.read(), ...session });
    const keys = () => {
        const v = current();
        return { tmdb: v.tmdbKey ?? "", omdb: v.omdbKey ?? "", tenrai: v.tenraiKey ?? "" };
    };
    const cache = new SourceCache(parts.local, Date.now);
    const tenraiPace = createThrottle(TENRAI_GAP_MS);
    const gateway = new SourceGateway(obsidianHttp, keys, parts.endpoint, tenraiPace);
    const keysChanged: (() => Promise<void>)[] = [];
    const { reader, writer } = parts.watchlist;
    const queue = new ApiCheckQueue();
    const refresh = new SourceRefreshService(reader, writer, cache, gateway, queue);
    const setKeys = async (values: SecretValues): Promise<SecretKey[]> => {
        const failed = secrets.write(values);
        for (const key of SECRET_KEYS) {
            const value = values[key]?.trim();
            if (value === undefined) continue;
            if (failed.includes(key)) session[key] = value;
            else delete session[key];
        }
        await cache.resetNoKey();
        for (const cb of keysChanged) await cb();
        return failed;
    };
    const comicVine = parts.comicVine ?? (() => Promise.reject(new ApiError("comicvine", "network", "comicvine is not wired")));
    return {
        secrets,
        cache,
        gateway,
        refresh,
        setKeys,
        actions: sourcesActions(current, setKeys, parts.endpoint, comicVine),
        tenraiPace,
        onKeysChanged: (cb) => void keysChanged.push(cb),
        stop: () => queue.stop(),
    };
}
