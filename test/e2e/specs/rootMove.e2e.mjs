// Step "rootMove": the Root folder row of the settings moves the type folders and Hoard.base to another folder; new
// notes land there, and renaming that folder in the vault makes the root follow without a restart.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { gone, markSourceRow, openPanel, openSettings, scrollToCard } from "../entries.mjs";
import { shot, until, vaultPath } from "../support.mjs";
import { click, closeModals, waitForSelector } from "../ui.mjs";

const STEP = "rootMove";
const NAME = "Smoke Moved Title";
const ROW = "[data-hoard-smoke='root-row']";
const INPUT = `${ROW} input[type='text']`;
const MOVE = `${ROW} button`;
const CONFIRM = ".modal .modal-button-container .mod-warning";
const ADD = ".hoard-list__add";
const FORM = ".modal .hoard-form";
const BY_HAND_FILM = ".modal .hoard-add-wizard__manual button:nth-child(3)";
const SAVE = `${FORM} .modal-button-container .mod-cta`;
const TITLE = `${FORM} [aria-label='Title'], ${FORM} [aria-label='Titel']`;
const HALF_STAR = ["Half-star ratings", "Halbe Sterne"];

const at = (...parts) => join(vaultPath(), ...parts);
const moviesIn = (root) => readdirSync(at(root, "Movie")).filter((f) => f.endsWith(".md")).sort();
const closeSettings = async () => {
    await browser.executeObsidian(({ app }) => app.setting.close());
    await until("settings closed", () => gone(".modal-container, .modal-bg"));
};

describe(STEP, () => {
    let movies;

    it("moves the root to Library: folders and base follow, the view still lists the entries", async () => {
        movies = moviesIn("Hoard");
        expect(movies.length).toBeGreaterThan(0);
        await openSettings();
        await until("root row", () => markSourceRow(["Root folder", "Root-Ordner"], "root-row"));
        await waitForSelector(INPUT);
        // set as a paste would: the folder suggest pop-up stays out of the way
        await browser.execute(
            (sel) => {
                const el = window.document.querySelector(sel);
                el.value = "Library";
                el.dispatchEvent(new Event("input", { bubbles: true }));
            },
            INPUT,
        );
        await browser.execute((sel) => window.document.querySelector(sel)?.scrollIntoView({ block: "center" }), INPUT);
        await shot(STEP, "typed");
        await click(MOVE);
        await waitForSelector(CONFIRM);
        await shot(STEP, "confirm");
        await click(CONFIRM);
        await until("base moved", () => existsSync(at("Library", "Hoard.base")) && !existsSync(at("Hoard", "Hoard.base")));
        expect(moviesIn("Library")).toEqual(movies);
        await closeSettings();
        await openPanel();
        await scrollToCard(`Movie/${movies[0].replace(/\.md$/, "")}`);
        await shot(STEP, "moved");
    });

    it("a note added afterwards lands under Library/Movie", async () => {
        await click(ADD);
        await click(BY_HAND_FILM);
        await waitForSelector(FORM);
        await click(TITLE);
        await browser.keys([...NAME]);
        await click(SAVE);
        await until("note in Library/Movie", () => existsSync(at("Library", "Movie", `${NAME}.md`)));
        expect(existsSync(at("Hoard", "Movie", `${NAME}.md`))).toBe(false);
        // the detail view of the new entry opens after adding
        await closeModals();
    });

    it("renaming Library to Media: the next settings change is written to Media/Hoard.base", async () => {
        await browser.executeObsidian(async ({ app }) => {
            await app.fileManager.renameFile(app.vault.getAbstractFileByPath("Library"), "Media");
        });
        await until("folder renamed", () => existsSync(at("Media", "Hoard.base")));
        await openSettings();
        await until("half-star row", () => markSourceRow(HALF_STAR, "toggle-row"));
        const box = "[data-hoard-smoke='toggle-row'] .checkbox-container";
        await click(box);
        await until("setting written to Media/Hoard.base", () => /halfStarRatings: true/.test(readFileSync(at("Media", "Hoard.base"), "utf8")));
        expect(existsSync(at("Library"))).toBe(false);
        expect(existsSync(at("Hoard", "Hoard.base"))).toBe(false);
        await closeSettings();
    });
});
