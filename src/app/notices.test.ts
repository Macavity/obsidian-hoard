import { afterEach, describe, expect, it, vi } from "vitest";
import { Notice } from "../../test/__mocks__/obsidian";
import { setLanguage } from "../shared/i18n";
import {
    showBaseFilterMissing,
    showLoadFailed,
    showMissingTotalsResult,
    showNothingToRefresh,
    showRefreshProgress,
    showRefreshResult,
    showSkillsInstalled,
    showStorageNotice,
    storageNoticeText,
} from "./notices";

afterEach(() => {
    setLanguage("en");
    Notice.shown.length = 0;
});

describe("showSkillsInstalled", () => {
    it("names every target with its result and the error", () => {
        showSkillsInstalled([{ target: ".agents/skills", ok: true }, { target: "x/skills", ok: false, error: "EACCES" }]);
        setLanguage("de");
        showSkillsInstalled([{ target: "a", ok: true }, { target: "b", ok: false, error: "EACCES" }]);
        expect(Notice.shown).toEqual([
            "Hoard agent skills\n.agents/skills: installed\nx/skills: failed (EACCES)",
            "Hoard-Agent-Skills\na: installiert\nb: fehlgeschlagen (EACCES)",
        ]);
    });
});

describe("storage notices", () => {
    it("turns every code into its text with the detail filled in", () => {
        expect(storageNoticeText("invalid-yaml", "Dark")).toBe('Could not update "Dark": its properties are not valid YAML.');
        expect(storageNoticeText("target-exists", "Hoard/Series/Dark City.md")).toBe('"Hoard/Series/Dark City.md" already exists; the note keeps its old file name.');
        expect(storageNoticeText("edit-lost", "Series/Dark")).toBe('An edit of "Series/Dark" was not saved: its note can no longer be read.');
        expect(storageNoticeText("config-unreadable", "Hoard.base")).toBe("Hoard: the settings block in Hoard.base is unreadable; settings were not saved.");
        expect(storageNoticeText("write-failed", "Dark")).toBe('Could not save "Dark". See the developer console for details.');
        expect(storageNoticeText("create-failed", "Dark")).toBe('Could not add "Dark". See the developer console for details.');
    });

    it("has a German text for the failed writes", () => {
        setLanguage("de");
        expect(storageNoticeText("write-failed", "Dark")).toBe("„Dark“ konnte nicht gespeichert werden. Details stehen in der Entwicklerkonsole.");
        expect(storageNoticeText("create-failed", "Dark")).toBe("„Dark“ konnte nicht angelegt werden. Details stehen in der Entwicklerkonsole.");
    });

    it("speaks the UI language and names the target (bilingual R6)", () => {
        setLanguage("de");
        showStorageNotice("target-exists", "Hoard/Series/Dark City.md");
        expect(Notice.shown).toEqual(["„Hoard/Series/Dark City.md“ existiert bereits; die Notiz behält ihren alten Dateinamen."]);
    });

    it("shows the start notices", () => {
        showLoadFailed();
        showBaseFilterMissing("Media/Hoard.base");
        expect(Notice.shown).toEqual([
            "Hoard could not load its notes. See the developer console for details.",
            "Hoard: the folder filter in Hoard.base was not found; the base view may list other notes.",
        ]);
    });
});

describe("refresh notices", () => {
    it("shows a lasting progress notice with a Cancel button that hands over once", () => {
        Notice.all.length = 0;
        const cancel = vi.fn();
        const progress = showRefreshProgress(cancel);
        progress.update(2, 5);
        const notice = Notice.all.at(-1);
        expect(notice?.messageEl.textContent).toContain("Refreshing titles… 2 / 5");
        expect(Notice.durations.at(-1)).toBe(0);
        notice?.messageEl.querySelector("button")?.click();
        expect(cancel).toHaveBeenCalledTimes(1);
        progress.close();
        expect(notice?.hidden).toBe(true);
    });

    it("shows the result of the missing-totals run without a skipped part, in the UI language", () => {
        showMissingTotalsResult({ refreshed: 3, failures: [{ id: "Series/Dark", reason: "notfound" }], cancelled: false });
        showMissingTotalsResult({ refreshed: 1, failures: [], cancelled: true });
        setLanguage("de");
        showMissingTotalsResult({ refreshed: 3, failures: [{ id: "Series/Dark", reason: "notfound" }], cancelled: false });
        expect(Notice.shown).toEqual([
            "Done: 3 fetched, 1 failed\nSeries/Dark: the sources know nothing about it",
            "Cancelled: 1 fetched, 0 failed",
            "Fertig: 3 abgerufen, 1 fehlgeschlagen\nSeries/Dark: den Quellen nicht bekannt",
        ]);
    });

    it("names each failed title with its reason, the first five, and counts the rest", () => {
        const reasons = ["notfound", "nokey", "failed", "unsaved", "error", "failed"] as const;
        const failures = reasons.map((reason, i) => ({ id: `Movie/T${i}`, reason }));
        showRefreshResult({ refreshed: 0, failures, skipped: 0, cancelled: false });
        expect(Notice.shown).toEqual([
            [
                "Done: 0 refreshed, 6 failed, 0 skipped (no source id)",
                "Movie/T0: the sources know nothing about it",
                "Movie/T1: a source needs an API key",
                "Movie/T2: no source answered",
                "Movie/T3: the note could not be saved",
                "Movie/T4: unexpected error, see the developer console",
                "… and 1 more",
            ].join("\n"),
        ]);
        expect(Notice.durations.at(-1)).toBe(0);
    });

    it("shows the result and the empty case in the UI language", () => {
        showRefreshResult({ refreshed: 3, failures: [{ id: "Heat", reason: "failed" }], skipped: 2, cancelled: false });
        showRefreshResult({ refreshed: 1, failures: [], skipped: 0, cancelled: true });
        showNothingToRefresh();
        setLanguage("de");
        showRefreshResult({ refreshed: 3, failures: [{ id: "Heat", reason: "failed" }], skipped: 2, cancelled: true });
        expect(Notice.shown).toEqual([
            "Done: 3 refreshed, 1 failed, 2 skipped (no source id)\nHeat: no source answered",
            "Cancelled: 1 refreshed, 0 failed, 0 skipped (no source id)",
            "No title has a source id, so there is nothing to refresh.",
            "Abgebrochen: 3 aufgefrischt, 1 fehlgeschlagen, 2 übersprungen (keine Quell-ID)\nHeat: keine Quelle hat geantwortet",
        ]);
    });
});
