import { BookGateway } from "../../modules/books/services/BookGateway";
import { BookRefreshService } from "../../modules/books/services/BookRefreshService";
import { BookSourceCache } from "../../modules/books/services/BookSourceCache";
import { ApiCheckQueue } from "../../shared/api/apiCheckQueue";
import type { LocalStore } from "../../shared/storage/LocalStore";
import type { BooksWiring } from "./books";
import { obsidianHttp } from "./sources";

/** The books' sources: their own device cache, the Open Library gateway and the refresh service. */
export interface BookSourcesWiring {
    cache: BookSourceCache;
    gateway: BookGateway;
    refresh: BookRefreshService;
    /** The plugin unloads: background fetches that have not started are dropped. */
    stop(): void;
}

/** Builds the books' cache, gateway (on its own Open Library pace) and refresh service on the device store and the books. */
export function wireBookSources(parts: { local: LocalStore; books: BooksWiring }): BookSourcesWiring {
    const cache = new BookSourceCache(parts.local, Date.now);
    const gateway = new BookGateway(obsidianHttp);
    const refresh = new BookRefreshService(parts.books.reader, parts.books.writer, cache, gateway, new ApiCheckQueue());
    return { cache, gateway, refresh, stop: () => refresh.stop() };
}
