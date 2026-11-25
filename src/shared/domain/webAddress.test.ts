import { describe, expect, it } from "vitest";
import { isWebAddress } from "./webAddress";

describe("isWebAddress", () => {
    it("accepts http and https in any case", () => {
        for (const v of ["http://a", "https://a/b.jpg", "HTTPS://A"]) expect(isWebAddress(v)).toBe(true);
    });

    it("rejects every other scheme and plain text", () => {
        for (const v of ["", "none", "javascript:alert(1)", "file:///x", "obsidian://open", "httpx://a", "ftp://a", " https://a"])
            expect(isWebAddress(v)).toBe(false);
    });
});
