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
import { SecretNames } from "../../shared/storage/SecretNames";
import { SECRET_KEYS, type SecretBackend, SecretStore, type SecretValues } from "../../shared/storage/SecretStore";
import type { WatchlistWiring } from "./watchlist";

/** What the rest of the app uses from the sources wiring. */
export interface SourcesWiring {
    cache: SourceCache;
    gateway: SourceGateway;
    refresh: SourceRefreshService;
    /** The keys this device holds right now, read from the secrets the user picked. */
    keys(): SecretValues;
    /**
     * Compares the keys with the ones last seen; after a change every field that waited for a key is due again.
     * Hoard writes no secret, so this runs at start, after a picked secret and when the settings close.
     */
    syncKeys(): Promise<void>;
    /** The picked secrets and the key tests, for the settings tab; "Refresh all titles" is added by the composition, which owns the dialog. */
    actions: Omit<SourcesActions, "refreshAll">;
    /** Every Tenrai request of the plugin goes through this pace, the comics' included. */
    tenraiPace: <T>(task: () => Promise<T>) => Promise<T>;
    /** Runs after every change `syncKeys` finds, once the watchlist's waiting fields are due again; returns the unsubscribe. */
    onKeysChanged(cb: () => Promise<void>): () => void;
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

/** An Obsidian without secret storage holds no key. */
const NO_SECRET_STORAGE: SecretBackend = { getSecret: () => null };

/** A keyed source without a key fails its test as such, without a request. */
function keyed(source: "tmdb" | "omdb", key: string, test: (http: Http, key: string) => Promise<void>): Promise<void> {
    if (!key) return Promise.reject(new ApiError(source, "no-key", `${source} test without a key`));
    return test(obsidianHttp, key);
}

interface ActionParts {
    names: SecretNames;
    current: () => SecretValues;
    syncKeys: () => Promise<void>;
    endpoint: () => string;
    comicVine: () => Promise<void>;
}

/** The settings tab's view of the sources: which secret each key reads, and tests on the keys in use. */
function sourcesActions({ names, current, syncKeys, endpoint, comicVine }: ActionParts): SourcesWiring["actions"] {
    const run = (source: TestedSource): Promise<void> => {
        const v = current();
        if (source === "tmdb") return keyed("tmdb", v.tmdbKey ?? "", testTmdbKey);
        if (source === "omdb") return keyed("omdb", v.omdbKey ?? "", testOmdbKey);
        if (source === "comicvine") return comicVine();
        return testTenrai(obsidianHttp, resolveTenraiEndpoint(endpoint(), v.tenraiKey ?? ""));
    };
    return {
        secret: (name) => ({ name: names.name(name), custom: names.isCustom(name), found: current()[name] !== undefined }),
        setSecret: async (name, secretName) => {
            try {
                await names.set(name, secretName);
            } finally {
                // the name is in use even when it could not be stored
                await syncKeys();
            }
        },
        closed: () => void syncKeys().catch((error: unknown) => console.error("[Hoard] could not refresh the keys", error)),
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
 * Builds the source cache, the gateway and the refresh service on the device store and the watchlist. Keys are read
 * from Obsidian's secret storage under the names this device picked; a missing secret is no key. `endpoint` is the Tenrai
 * endpoint setting ('' = default); `comicVine` tests the Comic Vine key, which the comics' sources own.
 */
export function wireSources(
    plugin: SourcesHost,
    parts: { local: LocalStore; watchlist: WatchlistWiring; endpoint: () => string; comicVine?: () => Promise<void> },
): SourcesWiring {
    const names = new SecretNames(parts.local);
    const secrets = new SecretStore(plugin.app.secretStorage ?? NO_SECRET_STORAGE, (key) => names.name(key));
    const current = (): SecretValues => secrets.read();
    const keys = () => {
        const v = current();
        return { tmdb: v.tmdbKey ?? "", omdb: v.omdbKey ?? "", tenrai: v.tenraiKey ?? "" };
    };
    const cache = new SourceCache(parts.local, Date.now);
    const tenraiPace = createThrottle(TENRAI_GAP_MS);
    const gateway = new SourceGateway(obsidianHttp, keys, parts.endpoint, tenraiPace);
    const keysChanged = new Set<{ cb: () => Promise<void> }>();
    const { reader, writer } = parts.watchlist;
    const queue = new ApiCheckQueue();
    const refresh = new SourceRefreshService(reader, writer, cache, gateway, queue);
    let seen: SecretValues = {};
    const syncKeys = async (): Promise<void> => {
        const now = current();
        if (SECRET_KEYS.every((key) => now[key] === seen[key])) return;
        seen = now;
        await cache.resetNoKey();
        for (const { cb } of [...keysChanged]) await cb();
    };
    const comicVine = parts.comicVine ?? (() => Promise.reject(new ApiError("comicvine", "network", "comicvine is not wired")));
    return {
        cache,
        gateway,
        refresh,
        keys: current,
        syncKeys,
        actions: sourcesActions({ names, current, syncKeys, endpoint: parts.endpoint, comicVine }),
        tenraiPace,
        onKeysChanged: (cb) => {
            const entry = { cb };
            keysChanged.add(entry);
            return () => void keysChanged.delete(entry);
        },
        stop: () => queue.stop(),
    };
}
