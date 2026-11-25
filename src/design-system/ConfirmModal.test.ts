import type { App } from "obsidian";
import { afterEach, describe, expect, it } from "vitest";
import { confirmAction } from "./ConfirmModal";

const app = {} as App;
const OPTS = { title: "Remove entry", body: 'Move "Dark" to the trash?', confirmLabel: "Remove" };

const modal = (): HTMLElement => {
    const el = document.body.querySelector<HTMLElement>(".modal");
    if (!el) throw new Error("no modal open");
    return el;
};
const button = (text: string): HTMLButtonElement => {
    const btn = Array.from(modal().querySelectorAll("button")).find((b) => b.textContent === text);
    if (!btn) throw new Error(`no button ${text}`);
    return btn;
};

afterEach(() => document.body.empty());

describe("confirmAction", () => {
    it("shows title, question, a warning button and Cancel", () => {
        void confirmAction(app, OPTS);
        expect(modal().querySelector(".modal-title")?.textContent).toBe("Remove entry");
        expect(modal().querySelector(".hoard-confirm__body")?.textContent).toBe('Move "Dark" to the trash?');
        expect(button("Remove").classList.contains("mod-warning")).toBe(true);
        expect(button("Cancel")).toBeDefined();
    });

    it("resolves true on confirm and closes", async () => {
        const answer = confirmAction(app, OPTS);
        button("Remove").click();
        await expect(answer).resolves.toBe(true);
        expect(document.body.querySelector(".modal")).toBeNull();
    });

    it("resolves false on Cancel", async () => {
        const answer = confirmAction(app, OPTS);
        button("Cancel").click();
        await expect(answer).resolves.toBe(false);
    });
});
