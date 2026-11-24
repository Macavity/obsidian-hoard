import { describe, expect, it } from "vitest";
import { formatDuration } from "./duration";

describe("formatDuration", () => {
    it("is 0m for zero or less", () => {
        expect(formatDuration(0)).toBe("0m");
        expect(formatDuration(-5)).toBe("0m");
    });

    it("shows minutes, full hours and both", () => {
        expect(formatDuration(45)).toBe("45m");
        expect(formatDuration(120)).toBe("2h");
        expect(formatDuration(135)).toBe("2h 15m");
        expect(formatDuration(750)).toBe("12h 30m");
        expect(formatDuration(116)).toBe("1h 56m");
    });

    it("groups thousands of hours with a comma", () => {
        expect(formatDuration(999 * 60)).toBe("999h");
        expect(formatDuration(1250 * 60)).toBe("1,250h");
        expect(formatDuration(1250 * 60 + 5)).toBe("1,250h 5m");
    });

    it("rounds fractional minutes", () => {
        expect(formatDuration(44.6)).toBe("45m");
    });
});
