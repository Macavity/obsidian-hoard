// Head of the detail view: cover, inline-editable title and the badge row (R1, R2).

import { setIcon, setTooltip } from "obsidian";
import { createIconButton } from "../../../design-system/IconButton";
import { startInlineEdit } from "../../../design-system/InlineEdit";
import { renderTypeBadge } from "../../../design-system/TypeBadge";
import { t } from "../../../shared/i18n";
import { labelFor } from "../../../shared/i18n/labels";
import { isWebAddress } from "../../../shared/domain/webAddress";
import type { WatchEntry } from "../domain/model";
import { NEUTRAL_COLOR } from "../../../shared/domain/color";
import type { DetailEditor } from "./detailContext";
import { renderPriorityPill, renderStatusPill } from "./detailPills";

const typeColor = (editor: DetailEditor): string => editor.settings().typeColors[editor.current().type] ?? NEUTRAL_COLOR;

/** The cover from the note's address, or the first letter in the type colour when there is none or it fails to load. */
export function paintCover(cover: HTMLElement, editor: DetailEditor): void {
    cover.empty();
    cover.removeClass("hoard-detail__cover--image");
    const entry = editor.current();
    const placeholder = cover.createDiv({ cls: "hoard-detail__cover-placeholder", text: (entry.name.trim().charAt(0) || "?").toUpperCase() });
    placeholder.setCssProps({ "--hoard-detail-cover-color": typeColor(editor) });
    if (!isWebAddress(entry.cover)) return;
    const img = cover.createEl("img", { cls: "hoard-detail__cover-image hoard-cover-fill", attr: { src: entry.cover, alt: entry.name } });
    cover.addClass("hoard-detail__cover--image");
    img.addEventListener("error", () => {
        img.remove();
        cover.removeClass("hoard-detail__cover--image");
    });
}

/**
 * The title as a heading; a click swaps in an input. Enter or leaving it renames the entry to the trimmed text,
 * Escape, an empty or an unchanged text keep it (R2).
 */
export function paintTitle(host: HTMLElement, editor: DetailEditor): void {
    host.empty();
    const name = editor.current().name;
    const heading = host.createEl("h2", { cls: "hoard-detail__title", text: name });
    setTooltip(heading, t("detail.clickToEdit"));
    heading.addEventListener("click", () => {
        startInlineEdit(host, {
            value: name,
            cls: "hoard-detail__title-input",
            label: t("detail.titleInput"),
            onDone: (text) => {
                if (!text || text === editor.current().name) {
                    paintTitle(host, editor);
                    return;
                }
                void editor.edit((e) => ({ ...e, name: text }));
            },
        });
    });
}

/** The entry's link as an icon that opens it in the browser. */
function renderLink(host: HTMLElement, entry: WatchEntry): void {
    const link = host.createEl("a", {
        cls: "hoard-detail__link",
        attr: { href: entry.url, target: "_blank", rel: "noopener noreferrer", "aria-label": t("detail.openLink") },
    });
    setIcon(link, "globe");
    setTooltip(link, t("detail.openLink"));
}

/** Type badge (display only), status and priority pills, the categories, the link icon when the link is a web address, and "Open note". */
export function paintBadges(host: HTMLElement, editor: DetailEditor, openNote: () => void): void {
    host.empty();
    const entry = editor.current();
    host.appendChild(renderTypeBadge(labelFor("type", entry.type), typeColor(editor), editor.settings().coloredTypeBadges));
    renderStatusPill(host, editor);
    renderPriorityPill(host, editor);
    for (const category of entry.category) host.createSpan({ cls: "hoard-detail__category", text: category });
    if (isWebAddress(entry.url)) renderLink(host, entry);
    createIconButton(host, { icon: "file-text", label: t("detail.openNote"), cls: "hoard-detail__open-note" }).addEventListener("click", openNote);
}
