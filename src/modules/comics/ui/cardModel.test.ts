import { describe, expect, it } from "vitest";
import { fakeComic } from "../domain/entryFakes";
import { type ComicCardColors, toComicCard } from "./cardModel";

const TODAY = "2026-11-26";
const COLORS: ComicCardColors = {
    status: { "Reading": "#1", "Plan to read": "#2", "Completed": "#3", "To be released": "#4", "Dropped": "#5" },
    type: "#7F77DD",
};

describe("toComicCard", () => {
    it.each([
        [{ chaptersRead: 5, totalChapters: 10 }, "Ch. 5/10"],
        [{ chaptersRead: 57, totalChapters: 0 }, "Ch. 57"],
        [{ volumes: [{ name: "Volume 1", read: true, releaseDate: "" }, { name: "Volume 2", read: false, releaseDate: "" }] }, "Vol. 1/2"],
    ])("shows the progress of the active mode", (part, text) => {
        expect(toComicCard(fakeComic(part), () => [], COLORS, TODAY).progressText).toBe(text);
    });

    it("shows status in its colour, the authors, the heart and the bar in the status colour", () => {
        const card = toComicCard(fakeComic({ status: "Reading", favorite: true, chaptersRead: 5, totalChapters: 10 }), () => ["Chugong", "Dubu"], COLORS, TODAY);
        expect(card).toMatchObject({
            id: "Comics/Solo Leveling",
            title: "Solo Leveling",
            subtitle: "Chugong, Dubu",
            status: { text: "Reading", color: "#1" },
            progress: 50,
            progressColor: "#1",
            corner: { icon: "heart", label: "Favorite" },
            placeholderColor: "#7F77DD",
            placeholderIcon: "book-open",
        });
        expect(card.badge).toBeUndefined();
    });

    it("draws no bar while the total is unknown, and a full one once completed", () => {
        expect(toComicCard(fakeComic({ chaptersRead: 57 }), () => [], COLORS, TODAY).progress).toBeUndefined();
        expect(toComicCard(fakeComic({ status: "Completed", chaptersRead: 3, totalChapters: 10 }), () => [], COLORS, TODAY).progress).toBe(100);
    });

    it("leaves an unknown status without badge, its bar in the accent", () => {
        const card = toComicCard(fakeComic({ status: "Someday", chaptersRead: 1, totalChapters: 2 }), () => [], COLORS, TODAY);
        expect(card.status).toBeUndefined();
        expect(card.progressColor).toBeUndefined();
    });
});
