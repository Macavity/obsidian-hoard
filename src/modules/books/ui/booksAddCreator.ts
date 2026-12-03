// The books' creator for the add dialog: step 2 of a picked hit and the form by hand; saves the book as a note in
// Books/ and hands the source's answer to the cache.

import { found, type LookupResult } from "../../../shared/api/lookup";
import { readingAdd } from "../../../design-system/ReadingForm";
import type { AddCreator, AddFormHandle } from "../../add/exports";
import type { SettingsRead } from "../../settings/exports";
import { blankDraft, type BookDraft, newBook } from "../domain/newBook";
import type { BookSourceData } from "../domain/sourceData";
import type { BookGateway } from "../services/BookGateway";
import type { BookRefreshService } from "../services/BookRefreshService";
import type { BooksRead } from "../services/booksReader";
import type { BooksWrite } from "../services/booksWriter";
import { type BookFormSettings, mountBookForm } from "./BookForm";
import { mountBookHitForm } from "./BookHitForm";
import { type BookPayload, dataOf } from "./booksAddFinder";

/** The settings adding a book reads: those of the form. */
export type BookAddSettings = BookFormSettings;

/** Open Library behind the search, the links and step 2. */
export interface BookAddSources {
    gateway: Pick<BookGateway, "search" | "details" | "resolveLink">;
    refresh: Pick<BookRefreshService, "adopt">;
}

export interface BooksCreatorParts {
    entries: Pick<BooksRead, "list">;
    writer: Pick<BooksWrite, "create" | "nameTaken">;
    settings: Pick<SettingsRead<BookAddSettings>, "get">;
    gateway: Pick<BookGateway, "details">;
    refresh: Pick<BookRefreshService, "adopt">;
    isPhone: () => boolean;
    now?: () => Date;
}

/** The add creator of the books. */
export function createBooksAddCreator(parts: BooksCreatorParts): AddCreator<BookPayload> {
    const { formStart, saver } = readingAdd<"book", Parameters<typeof parts.writer.create>[0], BookDraft, BookSourceData>(parts, "book", newBook);

    const detailsOf = async (p: BookPayload): Promise<LookupResult<BookSourceData>> => {
        if (p.data) return found(p.data);
        const result = await parts.gateway.details(p.hit.openLibraryId);
        return result.status === "found" ? found(dataOf(result.value)) : result;
    };

    return {
        hitForm(host, hit, ctx): AddFormHandle {
            return mountBookHitForm(host, { book: hit.payload.hit, inLibrary: hit.inLibrary }, detailsOf(hit.payload), formStart(), saver(ctx));
        },

        handForm(host, ctx): AddFormHandle {
            return mountBookForm(host, { ...formStart(), purpose: "add", initial: blankDraft(ctx.query), onSubmit: (draft) => saver(ctx)(draft, null) });
        },
    };
}
