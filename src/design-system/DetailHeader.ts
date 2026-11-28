// Parts of a detail view's head that every owner draws alike: the cover and the badge row's tail.

import { setIcon, setTooltip } from "obsidian";
import { isWebAddress } from "../shared/domain/webAddress";
import { createIconButton } from "./IconButton";

export interface CoverOptions {
    /** Its first letter shows until an image loads, or when there is none. */
    name: string;
    /** The image address; anything that is no web address shows the placeholder. */
    cover: string;
    /** The placeholder's colour. */
    color: string;
}

/** The cover from the entry's address, or the first letter in `color` when there is none or it fails to load. */
export function paintDetailCover(host: HTMLElement, opts: CoverOptions): void {
    host.empty();
    host.removeClass("hoard-detail__cover--image");
    const placeholder = host.createDiv({ cls: "hoard-detail__cover-placeholder", text: (opts.name.trim().charAt(0) || "?").toUpperCase() });
    placeholder.setCssProps({ "--hoard-detail-cover-color": opts.color });
    if (!isWebAddress(opts.cover)) return;
    const img = host.createEl("img", { cls: "hoard-detail__cover-image hoard-cover-fill", attr: { src: opts.cover, alt: opts.name } });
    host.addClass("hoard-detail__cover--image");
    img.addEventListener("error", () => {
        img.remove();
        host.removeClass("hoard-detail__cover--image");
    });
}

export interface BadgeTail {
    /** Display-only pills in their colour, drawn before the categories. */
    platforms?: readonly { label: string; color: string }[];
    categories: readonly string[];
    /** The entry's link; an icon that opens it only when it is a web address. */
    url: string;
    /** Already translated: the link icon's and the "open note" button's names. */
    linkLabel: string;
    noteLabel: string;
    onOpenNote: () => void;
}

/** The platforms as pills, the categories as tags, the link icon and the "open note" button: the end of the badge row. */
export function renderBadgeTail(host: HTMLElement, tail: BadgeTail): void {
    for (const platform of tail.platforms ?? []) {
        host.createSpan({ cls: "hoard-detail__platform", text: platform.label }).setCssProps({ "--hoard-pill-color": platform.color });
    }
    for (const category of tail.categories) host.createSpan({ cls: "hoard-detail__category", text: category });
    if (isWebAddress(tail.url)) {
        const link = host.createEl("a", {
            cls: "hoard-detail__link",
            attr: { href: tail.url, target: "_blank", rel: "noopener noreferrer", "aria-label": tail.linkLabel },
        });
        setIcon(link, "globe");
        setTooltip(link, tail.linkLabel);
    }
    createIconButton(host, { icon: "file-text", label: tail.noteLabel, cls: "hoard-detail__open-note" }).addEventListener("click", tail.onOpenNote);
}
