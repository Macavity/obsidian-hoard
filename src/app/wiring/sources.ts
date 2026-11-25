import { requestUrl } from "obsidian";
import { SourceCache } from "../../modules/watchlist/services/SourceCache";
import { SourceGateway } from "../../modules/watchlist/services/SourceGateway";
import { SourceRefreshService } from "../../modules/watchlist/services/SourceRefreshService";
import { ApiCheckQueue } from "../../shared/api/apiCheckQueue";
import type { Http } from "../../shared/api/http";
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
}

export type SourcesHost = { app: { secretStorage?: SecretBackend } };

/** Obsidian's request, which answers every status instead of throwing; the transport of every source client. */
export const obsidianHttp: Http = async (req) => {
    const res = await requestUrl({ url: req.url, method: req.method, headers: req.headers, body: req.body, throw: false });
    return { status: res.status, text: res.text };
};

const SECRET_KEYS: readonly SecretKey[] = ["tmdbKey", "omdbKey", "tenraiKey"];

/** An Obsidian without secret storage keeps nothing, so every key is reported and lives for the session. */
const NO_SECRET_STORAGE: SecretBackend = { getSecret: () => null, setSecret: () => undefined };

/**
 * Builds the source cache, the gateway and the refresh service on the device store and the watchlist. Keys come
 * from Obsidian's secret storage, a key the device would not keep from the session. `endpoint` is the Tenrai
 * endpoint setting ('' = default).
 */
export function wireSources(plugin: SourcesHost, parts: { local: LocalStore; watchlist: WatchlistWiring; endpoint: () => string }): SourcesWiring {
    const secrets = new SecretStore(plugin.app.secretStorage ?? NO_SECRET_STORAGE);
    const session: SecretValues = {};
    const keys = () => {
        const v = { ...secrets.read(), ...session };
        return { tmdb: v.tmdbKey ?? "", omdb: v.omdbKey ?? "", tenrai: v.tenraiKey ?? "" };
    };
    const cache = new SourceCache(parts.local, Date.now);
    const gateway = new SourceGateway(obsidianHttp, keys, parts.endpoint);
    const { reader, writer } = parts.watchlist;
    const refresh = new SourceRefreshService(reader, writer, cache, gateway, new ApiCheckQueue());
    const setKeys = async (values: SecretValues): Promise<SecretKey[]> => {
        const failed = secrets.write(values);
        for (const key of SECRET_KEYS) {
            const value = values[key]?.trim();
            if (value === undefined) continue;
            if (failed.includes(key)) session[key] = value;
            else delete session[key];
        }
        await cache.resetNoKey();
        return failed;
    };
    return { secrets, cache, gateway, refresh, setKeys };
}
