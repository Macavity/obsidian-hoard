import { ComicGateway, type ComicKeys, comicPacing, type Pace } from "../../modules/comics/services/ComicGateway";
import { ComicRefreshService } from "../../modules/comics/services/ComicRefreshService";
import { ComicSourceCache } from "../../modules/comics/services/ComicSourceCache";
import { ApiCheckQueue } from "../../shared/api/apiCheckQueue";
import { ApiError } from "../../shared/api/apiError";
import type { LocalStore } from "../../shared/storage/LocalStore";
import type { ComicsWiring } from "./comics";
import { obsidianHttp } from "./sources";

/** The comics' sources: their own device cache, the gateway and the refresh service. */
export interface ComicSourcesWiring {
    cache: ComicSourceCache;
    gateway: ComicGateway;
    refresh: ComicRefreshService;
    /** The plugin unloads: background fetches that have not started are dropped. */
    stop(): void;
}

/**
 * Builds the comics' cache, gateway and refresh service on the device store and the comics. `keys` reads the keys
 * from the device's secret storage on every request; `tenrai` is the pace the watchlist's Tenrai requests go through.
 */
export function wireComicSources(parts: { local: LocalStore; comics: ComicsWiring; keys: ComicKeys; endpoint: () => string; tenrai: Pace }): ComicSourcesWiring {
    const cache = new ComicSourceCache(parts.local, Date.now);
    const gateway = new ComicGateway(obsidianHttp, parts.keys, parts.endpoint, comicPacing(parts.tenrai));
    const refresh = new ComicRefreshService(parts.comics.reader, parts.comics.writer, cache, gateway, new ApiCheckQueue());
    return { cache, gateway, refresh, stop: () => refresh.stop() };
}

/** The settings' Comic Vine test: resolves when the key works, else throws the reason (never the key). */
export async function testComicVine(sources: { gateway: Pick<ComicGateway, "ping"> } | null): Promise<void> {
    const result = sources ? await sources.gateway.ping() : "failed";
    if (result === "ok") return;
    if (result === "nokey") throw new ApiError("comicvine", "no-key", "comicvine test without a key");
    if (result === "invalid") throw new ApiError("comicvine", "auth", "comicvine rejected the key");
    throw new ApiError("comicvine", "network", "comicvine could not be reached");
}
