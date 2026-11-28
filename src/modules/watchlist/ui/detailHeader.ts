// Head of the detail view: cover, inline-editable title and the badge row (R1, R2).

import { setTooltip } from "obsidian";
import { type BadgeTail, paintDetailCover, renderBadgeTail } from "../../../design-system/DetailHeader";
import { startInlineEdit } from "../../../design-system/InlineEdit";
import { renderTypeBadge } from "../../../design-system/TypeBadge";
import { t } from "../../../shared/i18n";
import { labelFor } from "../../../shared/i18n/labels";
import { NEUTRAL_COLOR } from "../../../shared/domain/color";
import type { DetailEditor, DetailSettings } from "./detailContext";
import { renderPriorityPill, renderStatusPill } from "./detailPills";

const platformPills = (names: readonly string[], platforms: DetailSettings["watchPlatforms"]): { label: string; color: string }[] =>
    names.map((name) => ({ label: labelFor("platform", name), color: platforms.find((p) => p.name.toLowerCase() === name.toLowerCase())?.color ?? NEUTRAL_COLOR }));

const typeColor = (editor: DetailEditor): string => editor.settings().typeColors[editor.current().type] ?? NEUTRAL_COLOR;

/** The cover from the note's address, or the first letter in the type colour when there is none or it fails to load. */
export function paintCover(cover: HTMLElement, editor: DetailEditor): void {
    const entry = editor.current();
    paintDetailCover(cover, { name: entry.name, cover: entry.cover, color: typeColor(editor) });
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

/** Type badge (display only), status and priority pills, the categories, the link icon when the link is a web address, and "Open note". */
export function paintBadges(host: HTMLElement, editor: DetailEditor, openNote: () => void): void {
    host.empty();
    const entry = editor.current();
    host.appendChild(renderTypeBadge(labelFor("type", entry.type), typeColor(editor), editor.settings().coloredTypeBadges));
    renderStatusPill(host, editor);
    renderPriorityPill(host, editor);
    const tail: BadgeTail = { categories: entry.category, platforms: platformPills(entry.platform, editor.settings().watchPlatforms), url: entry.url, linkLabel: t("detail.openLink"), noteLabel: t("detail.openNote"), onOpenNote: openNote };
    renderBadgeTail(host, tail);
}
