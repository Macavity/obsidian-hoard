import { afterEach, describe, expect, it, vi } from "vitest";
import { setLanguage, t } from "../shared/i18n";
import { platformField, platformPills } from "./PlatformField";

afterEach(() => setLanguage("en"));

const settings = [{ name: "Kindle", color: "#111111" }, { name: "Print", color: "#222222" }];

function mount(values: string[], platforms = settings) {
    const host = document.createElement("div");
    const onChange = vi.fn();
    platformField(host, { values, platforms, onChange });
    const input = host.querySelector("input") as HTMLInputElement;
    const chips = (): HTMLElement[] => Array.from(host.querySelectorAll<HTMLElement>(".hoard-chips__chip"));
    const enter = (text: string): void => {
        input.value = text;
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    };
    return { host, input, onChange, chips, enter };
}

describe("platformField", () => {
    it("colours a chip case-insensitively and unknown names neutrally", () => {
        const { chips } = mount(["kindle", "Plex"]);
        expect(chips()[0]?.getAttribute("style")).toContain("--hoard-chip-color: #111111");
        expect(chips()[1]?.getAttribute("style")).toContain("--hoard-chip-color: #888780");
    });

    it("offers each name once, configured spelling first", () => {
        const { host, input } = mount(["kindle", "Plex"]);
        host.querySelector<HTMLButtonElement>(".hoard-chips__remove")?.click();
        host.querySelector<HTMLButtonElement>(".hoard-chips__remove")?.click();
        input.dispatchEvent(new Event("focus"));
        const shown = Array.from(host.querySelectorAll(".hoard-chips__suggestion"), (c) => c.textContent);
        expect(shown).toEqual(["Kindle", "Print", "Plex"]);
    });

    it("shows the hint only while no platform is configured", () => {
        expect(mount([], []).input.placeholder).toBe(t("form.platformEmptyHint"));
        expect(mount(["Plex"], []).input.placeholder).toBe(t("form.platformEmptyHint"));
        expect(mount([]).input.placeholder).toBe("");
    });

    it("shows the translated label, and typing it adds the stored name", () => {
        setLanguage("de");
        const { host, onChange, enter } = mount(["Print"]);
        expect(host.querySelector(".hoard-chips__chip-text")?.textContent).toBe("Gedruckt");
        enter("kindle");
        expect(onChange).toHaveBeenLastCalledWith(["Print", "Kindle"]);
        const second = mount([]);
        second.enter("Gedruckt");
        expect(second.onChange).toHaveBeenLastCalledWith(["Print"]);
    });
});

describe("platformPills", () => {
    it("labels through the catalog and colours ignoring case, else neutral", () => {
        setLanguage("de");
        expect(platformPills(["Print", "plex"], [...settings, { name: "Plex", color: "#333333" }])).toEqual([
            { label: "Gedruckt", color: "#222222" },
            { label: "plex", color: "#333333" },
        ]);
    });
});
