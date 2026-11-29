// The frame every detail modal shares: the root, the header's skeleton, the note and removal flows.

import { Notice } from "obsidian";

/** Marks the content root of a detail modal (DetailFrame.css); on the phone it also takes the phone layout. */
export function markDetailRoot(contentEl: HTMLElement, phone = false): void {
    contentEl.addClass("hoard-detail");
    contentEl.toggleClass("hoard-detail--phone", phone);
}

/** The empty parts of a detail view's head. */
export interface DetailHeader {
    /** The cover box and the column beside it. */
    cover: HTMLElement;
    heading: HTMLElement;
    /** Host of the title, first in the heading. */
    title: HTMLElement;
    /** Empty, beside the title in the same row; hidden while empty. */
    titleSlot: HTMLElement;
    /** Where the rows under the title go: the heading on desktop, the whole header (full width) on the phone. */
    body: HTMLElement;
}

/**
 * Desktop: cover beside the heading, which holds the title and the body rows. Phone: cover and heading in one row
 * (`header-top`), the body rows span the width below.
 */
export function buildDetailHeader(root: HTMLElement, phone: boolean): DetailHeader {
    const header = root.createDiv({ cls: "hoard-detail__header" });
    const top = phone ? header.createDiv({ cls: "hoard-detail__header-top" }) : header;
    const cover = top.createDiv({ cls: "hoard-detail__cover" });
    const heading = top.createDiv({ cls: "hoard-detail__heading" });
    const titleRow = heading.createDiv({ cls: "hoard-detail__title-row" });
    const title = titleRow.createDiv({ cls: "hoard-detail__title-wrap" });
    const titleSlot = titleRow.createDiv({ cls: "hoard-detail__title-slot" });
    return { cover, heading, title, titleSlot, body: phone ? header : heading };
}

/** Opens the note and closes the view; a note that is gone leaves the view open with a notice (`missing`). */
export function openNoteOrWarn(open: () => boolean, close: () => void, missing: string): void {
    if (open()) close();
    else new Notice(missing);
}

/** What happens once the question before a removal is answered with yes. */
export interface Removal {
    /** Runs first, before anything is written (the view stops saving its own state). */
    start: () => void;
    /** Moves the note to the trash. */
    run: () => Promise<void>;
    /** Runs last, after the note is gone (usually closes the view). */
    done: () => void;
}

/** After a yes the removal runs; a no leaves note and view as they are. A failure is logged. */
export function confirmRemoval(answer: Promise<boolean>, removal: Removal): void {
    answer
        .then(async (yes) => {
            if (!yes) return;
            removal.start();
            await removal.run();
            removal.done();
        })
        .catch((e: unknown) => console.error("[Hoard] could not remove the entry", e));
}
