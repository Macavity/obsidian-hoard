import { describe, it, expect } from "vitest";
import { buttonPaddingViolations } from "./button-padding.mjs";

const unguardedButtonSelectors = (css) => buttonPaddingViolations(css).map((v) => v.selector);

describe("button padding check", () => {
    it("flags a button rule with padding and no guard", () => {
        expect(unguardedButtonSelectors("button.hoard-a { padding: 0; }")).toEqual(["button.hoard-a"]);
    });
    it("accepts the guarded form", () => {
        expect(unguardedButtonSelectors("button.hoard-a:not(.clickable-icon) { padding: 0; }")).toEqual([]);
    });
    it("ignores rules without padding", () => {
        expect(unguardedButtonSelectors("button.hoard-a:hover { color: red; }")).toEqual([]);
    });
    it("checks each selector of a list and keeps prefixes", () => {
        const css = ".has-x button.hoard-a, button.hoard-b:not(.clickable-icon), .hoard-c { padding-inline: 2px; }";
        expect(unguardedButtonSelectors(css)).toEqual([".has-x button.hoard-a"]);
    });
    it("looks inside @media and ignores comments", () => {
        const css = "/* button.hoard-z { padding: 0 } */ @media (hover: none) { button.hoard-a.is-on { padding: 1px; } }";
        expect(unguardedButtonSelectors(css)).toEqual(["button.hoard-a.is-on"]);
    });
    it("requires the guard on the button compound, not elsewhere", () => {
        expect(unguardedButtonSelectors(".x:not(.clickable-icon) button.hoard-a { padding: 0; }")).toEqual([".x:not(.clickable-icon) button.hoard-a"]);
    });
    it("flags a guarded rule that sets more than padding: the raised specificity would beat component rules", () => {
        expect(unguardedButtonSelectors("button.hoard-a:not(.clickable-icon) { padding: 0; width: 22px; }")).toEqual([
            "button.hoard-a:not(.clickable-icon)",
        ]);
        expect(unguardedButtonSelectors("button.hoard-a:not(.clickable-icon) { padding-inline: 0; padding-block: 1px; }")).toEqual([]);
    });
    it("finds a hoard class anywhere in the button compound", () => {
        const css = "button.mod-cta.hoard-a { padding: 0; } button[aria-pressed=\"true\"].hoard-b { padding: 0; } button.mod-cta { padding: 0; }";
        expect(unguardedButtonSelectors(css)).toEqual(["button.mod-cta.hoard-a", 'button[aria-pressed="true"].hoard-b']);
    });
    it("does not read a custom property or another declaration as padding", () => {
        expect(unguardedButtonSelectors("button.hoard-a { --hoard-padding: 0; scroll-padding: 0; }")).toEqual([]);
    });
    it("names the reason of each violation", () => {
        const css = "button.hoard-a { padding: 0; } button.hoard-b:not(.clickable-icon) { padding: 0; width: 1px; }";
        expect(buttonPaddingViolations(css)).toEqual([
            { selector: "button.hoard-a", reason: "unguarded" },
            { selector: "button.hoard-b:not(.clickable-icon)", reason: "guarded-extra" },
        ]);
    });
});
