import { afterEach, describe, expect, it } from "vitest";
import { Notice } from "../../test/__mocks__/obsidian";
import { setLanguage } from "../shared/i18n";
import { showBaseFilterMissing, showLoadFailed, showStorageNotice, storageNoticeText } from "./notices";

afterEach(() => {
    setLanguage("en");
    Notice.shown.length = 0;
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
