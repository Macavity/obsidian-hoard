import { describe, expect, it, vi } from "vitest";
import { choiceField, formButtons, formRow, numberField, ruleToggleField, runWhileBusy, textAreaField, textField, toggleField } from "./FormRows";

const host = (): HTMLElement => document.createElement("div");
const input = (el: HTMLElement, value: string): void => {
    const field = el.querySelector<HTMLInputElement | HTMLTextAreaElement>("input, textarea");
    if (!field) throw new Error("no field");
    field.value = value;
    field.dispatchEvent(new Event("input"));
};

describe("formRow", () => {
    it("is an Obsidian setting row with the form classes and an optional description", () => {
        const el = host();
        const row = formRow(el, { label: "Title", desc: "Stored in the note." });
        expect(row.settingEl.classList.contains("hoard-form__row")).toBe(true);
        expect(row.controlEl.classList.contains("hoard-form__control")).toBe(true);
        expect(row.nameEl.textContent).toBe("Title");
        expect(row.descEl.textContent).toBe("Stored in the note.");
    });

    it("stacks label and control when asked", () => {
        const row = formRow(host(), { label: "Seasons", stacked: true });
        expect(row.settingEl.classList.contains("hoard-form__row--stacked")).toBe(true);
    });
});

describe("textField", () => {
    it("shows the value and reports what is typed", () => {
        const el = host();
        const onInput = vi.fn();
        const field = textField(el, { label: "Link", value: "https://a", inputType: "url", placeholder: "https://…", onInput });
        expect(field.value).toBe("https://a");
        expect(field.type).toBe("text");
        expect(field.getAttribute("inputmode")).toBe("url");
        expect(field.placeholder).toBe("https://…");
        expect(field.getAttribute("aria-label")).toBe("Link");
        input(el, "https://b");
        expect(onInput).toHaveBeenCalledWith("https://b");
    });
});

describe("numberField", () => {
    it("reads a whole number and unreadable text as 0", () => {
        const el = host();
        const onInput = vi.fn();
        const field = numberField(el, { label: "Episodes", value: 12, placeholder: "0", onInput });
        expect(field.value).toBe("12");
        expect(field.type).toBe("number");
        expect(field.min).toBe("0");
        input(el, "24");
        input(el, "abc");
        expect(onInput.mock.calls).toEqual([[24], [0]]);
    });

    it("reads a negative number as 0", () => {
        const el = host();
        const onInput = vi.fn();
        numberField(el, { label: "Episodes", value: 0, onInput });
        input(el, "-5");
        expect(onInput.mock.calls).toEqual([[0]]);
    });
});

describe("choiceField", () => {
    const OPTIONS = [
        { value: "a", label: "Alpha" },
        { value: "b", label: "Beta" },
    ];

    it("lists the options, selects the value and reports a pick", () => {
        const el = host();
        const onChange = vi.fn();
        const select = choiceField(el, { label: "Kind", options: OPTIONS, value: "b", onChange });
        expect(Array.from(select.options).map((o) => o.textContent)).toEqual(["Alpha", "Beta"]);
        expect(select.value).toBe("b");
        select.value = "a";
        select.dispatchEvent(new Event("change"));
        expect(onChange).toHaveBeenCalledWith("a");
    });

    it("starts on an empty prompt option when there is no value", () => {
        const select = choiceField(host(), { label: "Kind", options: OPTIONS, value: "", prompt: "Choose…", onChange: vi.fn() });
        expect(select.options[0]?.textContent).toBe("Choose…");
        expect(select.value).toBe("");
    });
});

describe("textAreaField", () => {
    it("shows the text in a stacked row and reports what is typed", () => {
        const el = host();
        const onInput = vi.fn();
        const area = textAreaField(el, { label: "Seasons", value: "S1: 2", rows: 4, placeholder: "Season 1: 12", onInput });
        expect(area.value).toBe("S1: 2");
        expect(area.getAttribute("rows")).toBe("4");
        expect(el.querySelector(".hoard-form__row--stacked")).not.toBeNull();
        input(el, "S1: 3");
        expect(onInput).toHaveBeenCalledWith("S1: 3");
    });
});

describe("formButtons", () => {
    it("puts Cancel before the call to action and wires both", () => {
        const el = host();
        const onSubmit = vi.fn();
        const onCancel = vi.fn();
        const submit = formButtons(el, { submitLabel: "Save", onSubmit, onCancel });
        const buttons = Array.from(el.querySelectorAll(".modal-button-container button")).map((b) => b.textContent);
        expect(buttons).toEqual(["Cancel", "Save"]);
        expect(submit.classList.contains("mod-cta")).toBe(true);
        submit.click();
        el.querySelector<HTMLButtonElement>("button")?.click();
        expect(onSubmit).toHaveBeenCalledTimes(1);
        expect(onCancel).toHaveBeenCalledTimes(1);
    });

    it("has only the call to action without a cancel handler", () => {
        const el = host();
        formButtons(el, { submitLabel: "Add", onSubmit: vi.fn() });
        expect(el.querySelectorAll("button")).toHaveLength(1);
    });
});

describe("runWhileBusy", () => {
    it("disables the button until the task is done, also when it fails", async () => {
        const button = document.createElement("button");
        let finish: () => void = () => undefined;
        const run = runWhileBusy(button, () => new Promise<void>((r) => (finish = r)));
        expect(button.disabled).toBe(true);
        finish();
        await run;
        expect(button.disabled).toBe(false);
        await expect(runWhileBusy(button, () => Promise.reject(new Error("x")))).rejects.toThrow("x");
        expect(button.disabled).toBe(false);
    });
});

describe("toggleField", () => {
    it("shows the value, reports a click and sets without reporting", () => {
        const el = host();
        const onChange = vi.fn();
        const field = toggleField(el, { label: "Keep seasons", value: false, onChange });
        const box = el.querySelector<HTMLInputElement>("input[type=checkbox]");
        if (!box) throw new Error("no toggle");
        expect(field.get()).toBe(false);
        box.checked = true;
        box.dispatchEvent(new Event("change"));
        expect(onChange).toHaveBeenCalledWith(true);
        field.set(false);
        expect(field.get()).toBe(false);
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(field.row.classList.contains("hoard-form__row")).toBe(true);
    });
});

describe("ruleToggleField", () => {
    const click = (el: HTMLElement, on: boolean): void => {
        const box = el.querySelector<HTMLInputElement>("input[type=checkbox]");
        if (!box) throw new Error("no toggle");
        box.checked = on;
        box.dispatchEvent(new Event("change"));
    };

    it("switches on while the rule holds and back off when it passes, reporting both", () => {
        const el = host();
        const onChange = vi.fn();
        const field = ruleToggleField(el, { label: "Keep", value: false, onChange });
        field.follow(true);
        expect(field.get()).toBe(true);
        field.follow(false);
        expect(field.get()).toBe(false);
        expect(onChange.mock.calls).toEqual([[true], [false]]);
    });

    it("keeps an on the user set, or one the field started with", () => {
        const el = host();
        const field = ruleToggleField(el, { label: "Keep", value: false, onChange: vi.fn() });
        field.follow(true);
        click(el, true); // the user confirms it
        field.follow(false);
        expect(field.get()).toBe(true);
        const started = ruleToggleField(host(), { label: "Keep", value: true, onChange: vi.fn() });
        started.follow(true);
        started.follow(false);
        expect(started.get()).toBe(true);
    });

    it("leaves an off the user chose until the deviation went away and came back", () => {
        const el = host();
        const field = ruleToggleField(el, { label: "Keep", value: false, onChange: vi.fn() });
        field.follow(true);
        click(el, false);
        field.follow(true);
        expect(field.get()).toBe(false);
        field.follow(false);
        field.follow(true);
        expect(field.get()).toBe(true);
    });
});
