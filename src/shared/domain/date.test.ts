import { describe, expect, it } from "vitest";
import { formatDate, isFuture, parseDate, parseReleaseDate, toIsoDate } from "./date";

describe("toIsoDate", () => {
    it("uses the local calendar day, padded", () => {
        expect(toIsoDate(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
        expect(toIsoDate(new Date(2026, 10, 24, 0, 1))).toBe("2026-11-24");
    });
});

describe("formatDate", () => {
    it("renders an ISO date in each format", () => {
        expect(formatDate("2026-03-04", "european")).toBe("04/03/2026");
        expect(formatDate("2026-03-04", "american")).toBe("03/04/2026");
        expect(formatDate("2026-03-04", "iso")).toBe("2026-03-04");
    });

    it("is empty for an empty value and passes anything else through", () => {
        expect(formatDate("", "european")).toBe("");
        expect(formatDate("Spring 2027", "european")).toBe("Spring 2027");
        expect(formatDate("2026-03", "american")).toBe("2026-03");
    });
});

describe("parseDate", () => {
    it("reads each format in its own order", () => {
        expect(parseDate("04/03/2026", "european")).toBe("2026-03-04");
        expect(parseDate("03/04/2026", "american")).toBe("2026-03-04");
        expect(parseDate("2026-03-04", "iso")).toBe("2026-03-04");
    });

    it("accepts / . - as separators and one-digit day and month", () => {
        expect(parseDate("4.3.2026", "european")).toBe("2026-03-04");
        expect(parseDate("4-3-2026", "european")).toBe("2026-03-04");
        expect(parseDate(" 2026/3/4 ", "iso")).toBe("2026-03-04");
    });

    it("rejects empty, wrong shapes and impossible dates", () => {
        expect(parseDate("", "european")).toBeUndefined();
        expect(parseDate("   ", "european")).toBeUndefined();
        expect(parseDate("04/03", "european")).toBeUndefined();
        expect(parseDate("04/03/26", "european")).toBeUndefined();
        expect(parseDate("1/2/3/2026", "european")).toBeUndefined();
        expect(parseDate("31/02/2026", "european")).toBeUndefined();
        expect(parseDate("00/01/2026", "european")).toBeUndefined();
        expect(parseDate("01/13/2026", "european")).toBeUndefined();
        expect(parseDate("aa/bb/2026", "european")).toBeUndefined();
        expect(parseDate("2026-03-04", "european")).toBeUndefined();
    });

    it("accepts a leap day only in a leap year", () => {
        expect(parseDate("29/02/2028", "european")).toBe("2028-02-29");
        expect(parseDate("29/02/2027", "european")).toBeUndefined();
    });
});

describe("parseReleaseDate", () => {
    it("reads year-first input as ISO whatever the format", () => {
        expect(parseReleaseDate("2027-05-01", "european")).toBe("2027-05-01");
        expect(parseReleaseDate("2027/5/1", "american")).toBe("2027-05-01");
    });

    it("reads anything else in the set format", () => {
        expect(parseReleaseDate("01/05/2027", "european")).toBe("2027-05-01");
        expect(parseReleaseDate("05/01/2027", "american")).toBe("2027-05-01");
        expect(parseReleaseDate("soon", "european")).toBeUndefined();
        expect(parseReleaseDate("", "european")).toBeUndefined();
    });
});

describe("isFuture", () => {
    const today = "2026-11-24";

    it("is true only for a full date after today", () => {
        expect(isFuture("2026-11-25", today)).toBe(true);
        expect(isFuture("2027-03-01", today)).toBe(true);
        expect(isFuture("2026-11-24", today)).toBe(false);
        expect(isFuture("2026-11-23", today)).toBe(false);
    });

    it("is false for empty or partial dates", () => {
        expect(isFuture("", today)).toBe(false);
        expect(isFuture("2027", today)).toBe(false);
        expect(isFuture("2027-05", today)).toBe(false);
        expect(isFuture("Spring 2027", today)).toBe(false);
    });
});
