// The comics' side of the add dialog: an entry by hand, saved as a note in Comics/. The sources come later.

import { Notice } from "obsidian";
import { t } from "../../../shared/i18n";
import { usedCategories, usedNames } from "../../../shared/listing/category";
import type { AddProvider } from "../../add/exports";
import type { SettingsRead } from "../../settings/exports";
import { blankDraft, type ComicDraft, newComic } from "../domain/newComic";
import type { ComicsRead } from "../services/comicsReader";
import type { ComicsWrite } from "../services/comicsWriter";
import { type ComicFormSettings, mountComicForm } from "./ComicForm";

export interface ComicsAddParts {
    entries: Pick<ComicsRead, "list">;
    writer: Pick<ComicsWrite, "create" | "nameTaken">;
    settings: Pick<SettingsRead<ComicFormSettings>, "get">;
    isPhone: () => boolean;
    now?: () => Date;
}

/** The add provider of the comics: kind "comic", by hand only; a search finds nothing. */
export function createComicsAddProvider(parts: ComicsAddParts): AddProvider {
    const now = parts.now ?? ((): Date => new Date());
    return {
        kinds: ["comic"],

        search: () => Promise.resolve({ hits: [] }),

        renderForm(host, ctx) {
            const save = async (draft: ComicDraft): Promise<void> => {
                const id = await parts.writer.create(newComic(draft, now()));
                if (id === null) return;
                new Notice(t("add.added", { name: draft.name }));
                ctx.done({ kind: "comic", id });
            };
            return mountComicForm(host, {
                settings: parts.settings.get(),
                phone: parts.isPhone(),
                purpose: "add",
                initial: blankDraft(ctx.query),
                nameTaken: (name) => parts.writer.nameTaken(name),
                categories: () => usedCategories(parts.entries.list()),
                authors: () => usedNames(parts.entries.list().map((e) => e.author)),
                onSubmit: save,
            });
        },
    };
}
