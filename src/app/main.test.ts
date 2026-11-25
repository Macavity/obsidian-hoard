import { afterEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ language: "en", seen: [] as string[], composeCalls: 0 }));

vi.mock("obsidian", async (importOriginal) => ({
    ...(await importOriginal<typeof import("obsidian")>()),
    getLanguage: () => state.language,
}));

vi.mock("./wiring/compose", async () => {
    const { t } = await import("../shared/i18n");
    return {
        compose: () => {
            state.composeCalls++;
            state.seen.push(t("app.commands.openPanel"));
            return { unload: () => Promise.resolve() };
        },
    };
});

import { setLanguage, t } from "../shared/i18n";
import HoardPlugin from "./main";

afterEach(() => {
    state.language = "en";
    state.seen.length = 0;
    state.composeCalls = 0;
    setLanguage("en");
});

describe("HoardPlugin.onload", () => {
    it("sets the host language before compose and never switches at runtime (bilingual-ui R1, G2)", () => {
        state.language = "de";
        new HoardPlugin({} as never, {} as never).onload();
        expect(state.composeCalls).toBe(1);
        expect(state.seen).toEqual(["Panel öffnen"]);
        state.language = "en";
        expect(t("app.commands.openPanel")).toBe("Panel öffnen");
    });
});
