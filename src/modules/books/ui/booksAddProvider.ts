// The books' side of the add dialog: searches Open Library, resolves pasted work links and ISBNs, and saves the
// picked book, or one by hand, as a note in Books/; the source's answer goes to the cache.

import { Notice } from "obsidian";
import { ApiError } from "../../../shared/api/apiError";
import type { BookDetails, BookHit } from "../../../shared/api/bookTypes";
import { found, type LookupResult } from "../../../shared/api/lookup";
import { t } from "../../../shared/i18n";
import { usedCategories, usedNames } from "../../../shared/listing/category";
import type { AddDone, AddFormContext, AddFormHandle, AddHit, AddProvider, AddSearch } from "../../add/exports";
import type { SettingsRead } from "../../settings/exports";
import { parseBookLink } from "../domain/bookLink";
import { bookInLibrary } from "../domain/library";
import { blankDraft, type BookDraft, newBook } from "../domain/newBook";
import type { BookSourceData } from "../domain/sourceData";
import type { BookGateway } from "../services/BookGateway";
import type { BookRefreshService } from "../services/BookRefreshService";
import type { BooksRead } from "../services/booksReader";
import type { BooksWrite } from "../services/booksWriter";
import { type BookFormSettings, mountBookForm } from "./BookForm";
import { mountBookHitForm } from "./BookHitForm";

/** The settings adding a book reads: those of the form. */
export type BookAddSettings = BookFormSettings;

/** Open Library behind the search, the links and step 2. */
export interface BookAddSources {
    gateway: Pick<BookGateway, "search" | "details" | "resolveLink">;
    refresh: Pick<BookRefreshService, "adopt">;
}

export interface BooksAddParts {
    entries: Pick<BooksRead, "list">;
    writer: Pick<BooksWrite, "create" | "nameTaken">;
    settings: Pick<SettingsRead<BookAddSettings>, "get">;
    sources: BookAddSources;
    isPhone: () => boolean;
    now?: () => Date;
}

/** A picked hit: the hit, and the source's answer when a resolved link brought it already. */
interface Picked {
    hit: BookHit;
    data?: BookSourceData;
}

const dataOf = (d: BookDetails): BookSourceData => ({ authors: d.authors, year: d.year, coverUrl: d.coverUrl, pages: d.pages, isbns: d.isbns, url: d.url });

/** Authors and year. */
const metaOf = (h: BookHit): string => [h.authors.slice(0, 2).join(", "), h.year].filter((part) => part !== "").join(" · ");

/** An outage always names Open Library: any error that is not already one of its own becomes a network error. */
const outage = (e: unknown): ApiError => (e instanceof ApiError ? e : new ApiError("openlibrary", "network", "Open Library search failed"));

/** The add provider of the books: kind "book". */
export function createBooksAddProvider(parts: BooksAddParts): AddProvider {
    const now = parts.now ?? ((): Date => new Date());
    const { gateway, refresh } = parts.sources;
    /** The hits shown last, by work id, so step 2 knows the picked hit and whatever a resolved link brought. */
    const picked = new Map<string, Picked>();

    const toHit = (h: BookHit, data?: BookSourceData): AddHit => {
        picked.set(h.openLibraryId, data ? { hit: h, data } : { hit: h });
        return { kind: "book", id: h.openLibraryId, title: h.title, meta: metaOf(h), ...(h.coverUrl ? { thumbUrl: h.coverUrl } : {}), inLibrary: bookInLibrary(parts.entries.list(), h) };
    };

    const formBase = () => ({
        settings: parts.settings.get(),
        phone: parts.isPhone(),
        nameTaken: (name: string) => parts.writer.nameTaken(name),
        categories: () => usedCategories(parts.entries.list()),
        authors: () => usedNames(parts.entries.list().map((e) => e.author)),
    });

    const saver = (ctx: AddFormContext) => async (draft: BookDraft, fetched: BookSourceData | null): Promise<void> => {
        const id = await parts.writer.create(newBook(draft, now()));
        if (id === null) return;
        new Notice(t("add.added", { name: draft.name }));
        if (fetched) await refresh.adopt(id, fetched).catch((e: unknown) => console.error("[Hoard] could not keep the source data", e));
        const done: AddDone = { kind: "book", id };
        ctx.done(done);
    };

    const handForm = (host: HTMLElement, ctx: AddFormContext): AddFormHandle =>
        mountBookForm(host, { ...formBase(), purpose: "add", initial: blankDraft(ctx.query), onSubmit: (draft) => saver(ctx)(draft, null) });

    const detailsOf = async (p: Picked): Promise<LookupResult<BookSourceData>> => {
        if (p.data) return found(p.data);
        const result = await gateway.details(p.hit.openLibraryId);
        return result.status === "found" ? found(dataOf(result.value)) : result;
    };

    return {
        kinds: ["book"],

        async search(_kind, query): Promise<AddSearch> {
            const hits = await gateway.search(query).catch((e: unknown) => {
                throw outage(e);
            });
            picked.clear();
            return { hits: hits.map((h) => toHit(h)) };
        },

        renderForm(host, ctx) {
            const p = ctx.hit ? picked.get(ctx.hit.id) : undefined;
            if (!ctx.hit || !p) return handForm(host, ctx);
            return mountBookHitForm(host, { book: p.hit, inLibrary: ctx.hit.inLibrary }, detailsOf(p), formBase(), saver(ctx));
        },

        async resolveUrl(text) {
            if (!parseBookLink(text)) return null;
            const result = await gateway.resolveLink(text);
            if (result.status === "edition") return { message: t("books.addSources.link.edition") };
            if (result.status === "found") return toHit(result.value, dataOf(result.value));
            return { message: t(result.status === "notfound" ? "add.link.notFound" : "add.link.failed") };
        },
    };
}
