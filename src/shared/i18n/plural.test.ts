import { afterEach, describe, expect, it, vi } from "vitest";

// The shipped strings have no plural leaf yet; exercise the engine with a fixture.
vi.mock("./en", () => ({
    default: { n: { titles: { one: "{count} title", other: "{count} titles", zero: "no titles" } } },
}));
vi.mock("./de", () => ({
    default: { n: { titles: { one: "{count} Titel", other: "{count} Titel" } } },
}));

import { setLanguage, t } from "./index";

describe("plural forms", () => {
    afterEach(() => setLanguage("en"));

    it("selects one and other for en", () => {
        setLanguage("en");
        expect(t("n.titles" as never, { count: 1 })).toBe("1 title");
        expect(t("n.titles" as never, { count: 3 })).toBe("3 titles");
    });

    it("uses other without a count", () => {
        setLanguage("en");
        expect(t("n.titles" as never)).toBe("{count} titles");
    });

    it("uses the zero form when present", () => {
        setLanguage("en");
        expect(t("n.titles" as never, { count: 0 })).toBe("no titles");
    });

    it("falls back to other for zero without a zero form", () => {
        setLanguage("de");
        expect(t("n.titles" as never, { count: 0 })).toBe("0 Titel");
    });
});
