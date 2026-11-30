import { afterEach, describe, expect, it, vi } from "vitest";
import { mountCounter } from "./Counter";

afterEach(() => document.body.empty());

const texts = { read: "Pages read", minus: "One page less", plus: "One page more", total: "Total pages", totalHint: "0 or empty means unknown" };
const names = { minus: "page-minus", plus: "page-plus", read: "pages-read", total: "total-pages" };

function mount(read: number, total: number, bounded = true) {
    const state = { read, total };
    const onRead = vi.fn((n: number) => { state.read = n; });
    const onTotal = vi.fn((n: number) => { state.total = n; });
    const host = document.body.createDiv();
    const counter = mountCounter(host, { read: () => state.read, total: () => state.total, onRead, onTotal, texts, names, bounded });
    const q = <T extends HTMLElement>(sel: string): T => {
        const el = host.querySelector<T>(sel);
        if (!el) throw new Error(`missing ${sel}`);
        return el;
    };
    const type = (sel: string, value: string): void => {
        const input = q<HTMLInputElement>(sel);
        input.value = value;
        input.dispatchEvent(new Event("change"));
    };
    return { state, onRead, onTotal, counter, q, type };
}

describe("mountCounter", () => {
    it("+1 reports one page more and −1 one less", () => {
        const { q, onRead } = mount(10, 0);
        q<HTMLButtonElement>("[data-action='page-plus']").click();
        expect(onRead).toHaveBeenLastCalledWith(11);
        q<HTMLButtonElement>("[data-action='page-minus']").click();
        expect(onRead).toHaveBeenLastCalledWith(10);
    });

    it("disables +1 at a known total and −1 at 0, and follows a refresh", () => {
        const { q, state, counter } = mount(0, 5);
        const plus = q<HTMLButtonElement>("[data-action='page-plus']");
        const minus = q<HTMLButtonElement>("[data-action='page-minus']");
        expect(minus.disabled).toBe(true);
        expect(plus.disabled).toBe(false);
        state.read = 5;
        counter.refresh();
        expect(plus.disabled).toBe(true);
        expect(minus.disabled).toBe(false);
        expect(q<HTMLInputElement>("[data-field='pages-read']").value).toBe("5");
    });

    it("leaves both buttons on when it is not bounded", () => {
        const { q } = mount(0, 5, false);
        expect(q<HTMLButtonElement>("[data-action='page-minus']").disabled).toBe(false);
        mount(5, 5, false);
        expect(Array.from(document.querySelectorAll<HTMLButtonElement>("[data-action='page-plus']")).map((b) => b.disabled)).toEqual([false, false]);
    });

    it("labels the controls with the texts it is given", () => {
        const { q } = mount(1, 2);
        expect(q("[data-action='page-plus']").getAttribute("aria-label")).toBe("One page more");
        expect(q("[data-field='pages-read']").getAttribute("aria-label")).toBe("Pages read");
        expect(q(".hoard-counter__total .hoard-detail__label").textContent).toBe("Total pages");
    });

    it("keeps +1 on while the total is unknown", () => {
        const { q } = mount(400, 0);
        expect(q<HTMLButtonElement>("[data-action='page-plus']").disabled).toBe(false);
        expect(q<HTMLInputElement>("[data-field='total-pages']").value).toBe("");
        expect(q<HTMLInputElement>("[data-field='total-pages']").placeholder).toBe("0 or empty means unknown");
    });

    it("an emptied total field reports 0, a number reports itself", () => {
        const { type, onTotal } = mount(3, 100);
        type("[data-field='total-pages']", "250");
        expect(onTotal).toHaveBeenLastCalledWith(250);
        type("[data-field='total-pages']", "  ");
        expect(onTotal).toHaveBeenLastCalledWith(0);
    });

    it("takes back text that is no whole number, and an empty read field", () => {
        const { type, q, onRead, onTotal } = mount(3, 100);
        type("[data-field='pages-read']", "1.5");
        type("[data-field='pages-read']", "");
        type("[data-field='total-pages']", "-2");
        expect(onRead).not.toHaveBeenCalled();
        expect(onTotal).not.toHaveBeenCalled();
        expect(q<HTMLInputElement>("[data-field='pages-read']").value).toBe("3");
        expect(q<HTMLInputElement>("[data-field='total-pages']").value).toBe("100");
        type("[data-field='pages-read']", "42");
        expect(onRead).toHaveBeenLastCalledWith(42);
    });

    it("leaves a field the user is typing in alone on refresh", () => {
        const { q, counter, state } = mount(3, 100);
        const field = q<HTMLInputElement>("[data-field='pages-read']");
        field.focus();
        field.value = "7";
        state.read = 4;
        counter.refresh();
        expect(field.value).toBe("7");
    });
});
