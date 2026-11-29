import { describe, expect, it } from "vitest";
import type { HistoryEvent } from "../shared/domain/history";
import { type HistoryTexts, renderHistory } from "./HistoryList";

const TEXTS: HistoryTexts = { title: "History", actions: { watched: "Watched", read: "Read", status: "Status", rating: "Rating" } };
const statusLabel = (s: string): string => `<${s}>`;
const rows = (host: HTMLElement): string[] => Array.from(host.querySelectorAll(".hoard-detail__history-row")).map((r) => r.textContent ?? "");

const EVENTS: HistoryEvent[] = [
    { at: "2026-05-01 10:00", action: "watched", detail: "S1: 3-5; S2: 1" },
    { at: "2026-05-03 09:30", action: "status", detail: "Watching → Completed" },
    { at: "2026-05-02 20:15", action: "rating", detail: "4" },
];

describe("renderHistory", () => {
    it("lists the newest first", () => {
        const host = document.createElement("div");
        renderHistory(host, EVENTS, TEXTS, statusLabel);
        const lines = rows(host);
        expect(lines).toHaveLength(3);
        expect(lines[0]).toContain("2026-05-03 09:30");
        expect(lines[1]).toContain("2026-05-02 20:15");
        expect(lines[2]).toContain("2026-05-01 10:00");
    });

    it("translates both sides of a status", () => {
        const host = document.createElement("div");
        renderHistory(host, [EVENTS[1] as HistoryEvent], TEXTS, statusLabel);
        expect(rows(host)[0]).toContain("Status");
        expect(rows(host)[0]).toContain("<Watching> → <Completed>");
    });

    it("shows progress detail as written", () => {
        const host = document.createElement("div");
        renderHistory(host, [EVENTS[0] as HistoryEvent], TEXTS, statusLabel);
        expect(rows(host)[0]).toContain("Watched");
        expect(rows(host)[0]).toContain("S1: 3-5; S2: 1");
    });

    it("marks an empty history and renders no rows; events remove the mark", () => {
        const host = document.createElement("div");
        renderHistory(host, [], TEXTS, statusLabel);
        expect(host.classList.contains("is-empty")).toBe(true);
        expect(rows(host)).toEqual([]);
        renderHistory(host, EVENTS, TEXTS, statusLabel);
        expect(host.classList.contains("is-empty")).toBe(false);
        expect(rows(host)).toHaveLength(3);
    });

    it("keeps the section open across a redraw", () => {
        const host = document.createElement("div");
        renderHistory(host, EVENTS, TEXTS, statusLabel);
        host.querySelector("details")?.setAttribute("open", "");
        renderHistory(host, EVENTS, TEXTS, statusLabel);
        expect(host.querySelector("details")?.hasAttribute("open")).toBe(true);
    });
});
