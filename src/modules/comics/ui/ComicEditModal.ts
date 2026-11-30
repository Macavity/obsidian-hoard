import type { App } from "obsidian";
import { ReadingEditModal } from "../../../design-system/ReadingEditModal";
import { toIsoDate } from "../../../shared/domain/date";
import type { SettingsRead } from "../../settings/exports";
import { applyEdit, changedOnly, draftOf, losesVolumes } from "../domain/comicEdit";
import type { ComicEntry } from "../domain/model";
import type { ComicDraft } from "../domain/newComic";
import { editLowersTotal } from "../domain/totalsLock";
import type { ComicsRead } from "../services/comicsReader";
import type { ComicsWrite } from "../services/comicsWriter";
import { type ComicFormSettings, mountComicForm } from "./ComicForm";

export type ComicEditWrite = Pick<ComicsWrite, "save" | "flush" | "nameTaken">;

/**
 * The dialog around the comic form. Switching a comic with volumes to chapters asks first, and a no changes nothing.
 */
export class ComicEditModal extends ReadingEditModal<ComicEntry, ComicDraft> {
    constructor(
        app: App,
        id: string,
        entries: Pick<ComicsRead, "get" | "list">,
        writer: ComicEditWrite,
        settings: Pick<SettingsRead<ComicFormSettings>, "get">,
        isPhone: () => boolean,
        /** Asks before volumes are taken away (the entry's name); true for yes. */
        private readonly confirmLoseVolumes: (name: string) => Promise<boolean>,
        private readonly today: () => string = () => toIsoDate(new Date()),
    ) {
        super(app, id, entries, writer, settings, isPhone, { draftOf, mount: mountComicForm, lockRule: editLowersTotal });
    }

    protected override async apply(before: ComicEntry, submitted: ComicDraft): Promise<ComicEntry | null> {
        const draft = changedOnly(before, this.openedDraft(before), submitted);
        if (losesVolumes(before, draft) && !(await this.confirmLoseVolumes(before.name))) return null;
        return applyEdit(before, draft, this.today());
    }
}
