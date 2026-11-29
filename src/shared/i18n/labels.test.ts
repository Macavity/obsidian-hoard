import { afterEach, describe, expect, it } from "vitest";
import de from "./de";
import en from "./en";
import { setLanguage } from "./index";
import { labelFor } from "./labels";

describe("labelFor", () => {
    afterEach(() => setLanguage("en"));

    it("translates stored values for display only", () => {
        setLanguage("de");
        expect(labelFor("status", "Plan to watch")).toBe(de.labels.status["Plan to watch"]);
        expect(labelFor("status", "Plan to watch")).not.toBe("Plan to watch");
        expect(labelFor("type", "Movie")).toBe("Film");
        expect(labelFor("priority", "High")).toBe("Hoch");
        expect(labelFor("platform", "Physical media")).toBe("Physische Medien");
        expect(labelFor("platform", "Netflix")).toBe("Netflix");
    });

    it("translates the comic statuses for display only", () => {
        setLanguage("de");
        expect(labelFor("comicStatus", "Reading")).toBe("Am Lesen");
        expect(labelFor("comicStatus", "Plan to read")).toBe("Geplant");
        expect(labelFor("comicStatus", "Mine")).toBe("Mine");
        setLanguage("en");
        expect(labelFor("comicStatus", "Plan to read")).toBe("Plan to read");
    });

    it("returns unknown values unchanged and keeps an empty priority empty", () => {
        setLanguage("de");
        expect(labelFor("status", "My Own")).toBe("My Own");
        expect(labelFor("type", "Documentary")).toBe("Documentary");
        expect(labelFor("priority", "Urgent")).toBe("Urgent");
        expect(labelFor("priority", "")).toBe("");
    });

    it("does not treat inherited object keys as labels", () => {
        setLanguage("de");
        expect(labelFor("status", "toString")).toBe("toString");
    });

    it("en labels equal the stored values", () => {
        setLanguage("en");
        for (const kind of ["status", "comicStatus", "type", "priority", "platform"] as const) {
            for (const k of Object.keys(en.labels[kind])) expect(labelFor(kind, k)).toBe(k);
        }
    });

    it("covers the stored status, type and priority values", () => {
        expect(Object.keys(en.labels.status)).toEqual(["Watching", "Plan to watch", "Completed", "To be released", "Dropped"]);
        expect(Object.keys(en.labels.comicStatus)).toEqual(["Reading", "Plan to read", "Completed", "To be released", "Dropped"]);
        expect(Object.keys(en.labels.type)).toEqual(["Movie", "Series", "Anime", "Comics", "Books"]);
        expect(Object.keys(en.labels.priority)).toEqual(["Low", "Medium", "High"]);
        expect(Object.keys(en.labels.platform)).toEqual(["Physical media", "Print"]);
    });
});
