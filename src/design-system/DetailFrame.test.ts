import { afterEach, describe, expect, it, vi } from "vitest";
import { Notice } from "../../test/__mocks__/obsidian";
import { buildDetailHeader, confirmRemoval, markDetailRoot, openNoteOrWarn } from "./DetailFrame";

afterEach(() => {
    Notice.shown.length = 0;
});

describe("detail frame", () => {
    it("marks the content root of a detail modal, without a theme", () => {
        const contentEl = createDiv();
        markDetailRoot(contentEl);
        expect(contentEl.className).toBe("hoard-detail");
        expect(contentEl.hasAttribute("data-theme")).toBe(false);
    });

    it("adds the phone layout class on the phone only", () => {
        const phone = createDiv();
        markDetailRoot(phone, true);
        expect(phone.classList.contains("hoard-detail--phone")).toBe(true);
        const desktop = createDiv();
        markDetailRoot(desktop, false);
        expect(desktop.classList.contains("hoard-detail--phone")).toBe(false);
    });

    it("puts an empty title slot beside the title, on desktop and phone", () => {
        for (const phone of [false, true]) {
            const head = buildDetailHeader(createDiv(), phone);
            expect(head.titleSlot.parentElement).toBe(head.title.parentElement);
            expect(head.titleSlot.previousElementSibling).toBe(head.title);
            expect(head.titleSlot.childElementCount).toBe(0);
        }
    });

    it("builds the head: the body rows sit in the heading on desktop and span the header on the phone", () => {
        const desktop = buildDetailHeader(createDiv(), false);
        expect(desktop.body).toBe(desktop.heading);
        expect(desktop.heading.firstElementChild).toBe(desktop.title.parentElement);
        expect(desktop.cover.nextElementSibling).toBe(desktop.heading);
        const phone = buildDetailHeader(createDiv(), true);
        expect(phone.body).not.toBe(phone.heading);
        expect(phone.body.className).toBe("hoard-detail__header");
        expect(phone.cover.parentElement?.className).toBe("hoard-detail__header-top");
    });
});

describe("opening the note", () => {
    it("closes the view when the note opens", () => {
        const close = vi.fn();
        openNoteOrWarn(() => true, close, "gone");
        expect(close).toHaveBeenCalled();
        expect(Notice.shown).toEqual([]);
    });

    it("keeps the view and shows the notice when the note is gone", () => {
        const close = vi.fn();
        openNoteOrWarn(() => false, close, "gone");
        expect(close).not.toHaveBeenCalled();
        expect(Notice.shown).toEqual(["gone"]);
    });
});

describe("removal", () => {
    const steps = () => ({ start: vi.fn(), run: vi.fn(() => Promise.resolve()), done: vi.fn() });
    const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

    it("runs start, run and done in order after a yes", async () => {
        const order: string[] = [];
        confirmRemoval(Promise.resolve(true), {
            start: () => order.push("start"),
            run: () => Promise.resolve(void order.push("run")),
            done: () => order.push("done"),
        });
        await settle();
        expect(order).toEqual(["start", "run", "done"]);
    });

    it("does nothing after a no", async () => {
        const s = steps();
        confirmRemoval(Promise.resolve(false), s);
        await settle();
        expect([s.start, s.run, s.done].map((f) => f.mock.calls.length)).toEqual([0, 0, 0]);
    });

    it("logs a failed removal and does not finish", async () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const s = { ...steps(), run: vi.fn(() => Promise.reject(new Error("no"))) };
        confirmRemoval(Promise.resolve(true), s);
        await settle();
        expect(error).toHaveBeenCalled();
        expect(s.done).not.toHaveBeenCalled();
        error.mockRestore();
    });
});
