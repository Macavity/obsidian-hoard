import { describe, expect, it } from "vitest";
import { fakeBook } from "../domain/entryFakes";
import { type BookCardColors, toBookCard } from "./cardModel";

const COLORS: BookCardColors = {
    status: { "Reading": "#1", "Plan to read": "#2", "Completed": "#3", "To be released": "#4", "Dropped": "#5" },
    type: "#7F77DD",
};

describe("toBookCard", () => {
    it.each([
        [{ pagesRead: 120, totalPages: 300 }, "p. 120/300"],
        [{ pagesRead: 57, totalPages: 0 }, "p. 57"],
    ])("shows the pages read, and the total when known", (part, text) => {
        expect(toBookCard(fakeBook(part), () => [], COLORS).progressText).toBe(text);
    });

    it("shows status in its colour, the authors, the heart and the bar in the status colour", () => {
        const card = toBookCard(fakeBook({ status: "Reading", favorite: true, pagesRead: 150, totalPages: 300 }), () => ["Frank Herbert"], COLORS);
        expect(card).toMatchObject({
            id: "Books/Dune",
            title: "Dune",
            subtitle: "Frank Herbert",
            status: { text: "Reading", color: "#1" },
            progress: 50,
            progressColor: "#1",
            corner: { icon: "heart", label: "Favorite" },
            placeholderColor: "#7F77DD",
            placeholderIcon: "book",
        });
        expect(card.badge).toBeUndefined();
    });

    it("draws no bar while the total is unknown, and a full one once completed", () => {
        expect(toBookCard(fakeBook({ pagesRead: 57 }), () => [], COLORS).progress).toBeUndefined();
        expect(toBookCard(fakeBook({ status: "Completed", pagesRead: 3, totalPages: 10 }), () => [], COLORS).progress).toBe(100);
    });

    it("leaves an unknown status without badge, its bar in the accent", () => {
        const card = toBookCard(fakeBook({ status: "Someday", pagesRead: 1, totalPages: 2 }), () => [], COLORS);
        expect(card.status).toBeUndefined();
        expect(card.progressColor).toBeUndefined();
    });
});
