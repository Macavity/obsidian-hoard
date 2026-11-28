// Head of the comics' detail view: cover, title with its authors, and the badge row (status, categories, link, note).

import { paintDetailCover, renderBadgeTail } from "../../../design-system/DetailHeader";
import { type PillOption, renderPillSelect } from "../../../design-system/PillSelect";
import { NEUTRAL_COLOR } from "../../../shared/domain/color";
import { t } from "../../../shared/i18n";
import { labelFor } from "../../../shared/i18n/labels";
import { PICKABLE_COMIC_STATUSES, isComicStatus } from "../domain/model";
import { changeStatus } from "../domain/progress";
import type { ComicEditor } from "./detailContext";

/** The cover from the note's address, or the first letter in the comics' type colour. */
export function paintCover(host: HTMLElement, editor: ComicEditor): void {
    const entry = editor.current();
    paintDetailCover(host, { name: entry.name, cover: entry.cover, color: editor.settings().typeColors.Comics });
}

/** The title as a heading, under it the authors and the publisher when there are any. */
export function paintTitle(host: HTMLElement, editor: ComicEditor, authors: readonly string[], publisher = ""): void {
    host.empty();
    host.createEl("h2", { cls: "hoard-detail__title", text: editor.current().name });
    if (authors.length > 0) host.createDiv({ cls: "hoard-detail__author", text: t("comics.detail.author", { names: authors.join(", ") }) });
    if (publisher !== "") host.createDiv({ cls: "hoard-detail__author", text: t("comics.detail.publisher", { name: publisher }), attr: { "data-field": "publisher" } });
}

/** The status in its colour, as written and neutral for a value outside the vocabulary; "To be released" is never offered. */
function renderStatusPill(host: HTMLElement, editor: ComicEditor): void {
    const colors = editor.settings().comicStatusColors;
    const status = editor.current().status;
    const options: PillOption[] = PICKABLE_COMIC_STATUSES.map((s) => ({ value: s, label: labelFor("comicStatus", s), color: colors[s] }));
    renderPillSelect(host, {
        text: labelFor("comicStatus", status),
        color: isComicStatus(status) ? colors[status] : NEUTRAL_COLOR,
        label: t("detail.status"),
        options,
        selected: status,
        cls: "hoard-detail__status",
        onPick: (value) => {
            if (!isComicStatus(value)) return;
            void editor.edit((e) => changeStatus(e, value, new Date()));
        },
    });
}

/** Status pill, the platforms, the categories, the link icon when the link is a web address, and "Open note". */
export function paintBadges(host: HTMLElement, editor: ComicEditor, openNote: () => void): void {
    host.empty();
    renderStatusPill(host, editor);
    const entry = editor.current();
    const colors = editor.settings().readPlatforms;
    const platforms = entry.platform.map((name) => ({ label: labelFor("platform", name), color: colors.find((p) => p.name === name)?.color ?? NEUTRAL_COLOR }));
    renderBadgeTail(host, { platforms, categories: entry.category, url: entry.url, linkLabel: t("detail.openLink"), noteLabel: t("detail.openNote"), onOpenNote: openNote });
}
