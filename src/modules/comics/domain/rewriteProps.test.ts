import { describe, expect, it } from "vitest";
import { rewriteComicProps } from "./rewriteProps";

const TODAY = "2026-11-26";
const rewrite = (raw: Record<string, unknown>): Record<string, unknown> => {
    const copy = structuredClone(raw);
    rewriteComicProps(copy, "Comics/Solo", TODAY);
    return copy;
};

describe("rewriteComicProps", () => {
    it("writes the own properties from what the reader makes of them and adds those an older note lacks", () => {
        const out = rewrite({ Name: "Solo", Status: "Reading", "Chapters Read": "5", "Total Chapters": 10, Author: "Chugong", "MAL ID": "121496" });
        expect(out).toMatchObject({ Name: "Solo", Status: "Reading", "Total Chapters": 10, Progress: 0, Author: ["Chugong"], "MAL ID": 121496, Rating: 0, "Date Added": "", "Date Modified": "" });
        // "5" as text is no count: it stays as written
        expect(out["Chapters Read"]).toBe("5");
    });

    it("keeps what it cannot read, foreign properties, and lists read only in part", () => {
        const raw = { Name: "Solo", Rating: "oops", Favorite: "yes", Mine: { a: 1 }, Category: ["Manhwa", ["Nested"]], Author: ["A", " "], "Date Modified": "2026-01-01T00:00:00.000Z" };
        const out = rewrite(raw);
        expect(out).toMatchObject({ Rating: "oops", Favorite: "yes", Mine: { a: 1 }, Category: ["Manhwa", ["Nested"]], Author: ["A", " "], "Date Modified": "2026-01-01T00:00:00.000Z" });
        expect(out).not.toHaveProperty("Cover");
    });

    it("rewrites each readable volume over its own fields and keeps the rest of the list", () => {
        const volumes = [{ Name: "Volume 1", Read: true, Note: "mine" }, "loose", { Name: "Volume 2", Read: "no" }];
        const out = rewrite({ Name: "Solo", Volumes: volumes });
        expect(out.Volumes).toEqual([{ Name: "Volume 1", Read: true, Note: "mine" }, "loose", { Name: "Volume 2", Read: false }]);
        expect(out).toMatchObject({ "Volumes Read": 1, "Total Volumes": 2, Progress: 50 });
    });

    it("keeps the derived counts and adds no chapter counter when the volume list cannot be read", () => {
        const out = rewrite({ Name: "Solo", Progress: 40, "Total Volumes": 5, Volumes: "oops" });
        expect(out).toMatchObject({ Progress: 40, "Total Volumes": 5, Volumes: "oops" });
        expect(out).not.toHaveProperty("Chapters Read");
        expect(out).not.toHaveProperty("Total Chapters");
        const counted = rewrite({ Name: "Solo", Volumes: "oops", "Chapters Read": 3 });
        expect(counted["Chapters Read"]).toBe(3);
    });
});
