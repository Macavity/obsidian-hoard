import { describe, expect, it, vi } from "vitest";
import { addOwner, type AddCreator, type AddFinder, type AddFormContext, type AddHit } from "./provider";

interface P { n: number }
const hit = (n: number): AddHit<P> => ({ kind: "comic", title: `T${n}`, meta: "m", thumbUrl: "u", inLibrary: n === 2, payload: { n } });
const ctx: AddFormContext = { kind: "comic", query: "q", back: () => undefined, done: () => undefined };
const host = document.createElement("div");

function parts(finder: Partial<AddFinder<P>> = {}) {
    const handle = { destroy: vi.fn() };
    const hitForm = vi.fn<AddCreator<P>["hitForm"]>(() => handle);
    const handForm = vi.fn<AddCreator<P>["handForm"]>(() => handle);
    const full: AddFinder<P> = { kinds: ["comic"], search: () => Promise.resolve({ hits: [] }), ...finder };
    return { owner: addOwner(full, { hitForm, handForm }), creator: { hitForm, handForm }, handle };
}

describe("addOwner", () => {
    it("passes kinds, what a hit shows, and the note", async () => {
        const { owner } = parts({ search: () => Promise.resolve({ hits: [hit(1), hit(2)], note: "skipped" }) });
        const answer = await owner.search("comic", "q");
        expect(owner.kinds).toEqual(["comic"]);
        expect(answer.note).toBe("skipped");
        expect(answer.hits.map((h) => [h.kind, h.title, h.meta, h.thumbUrl, h.inLibrary])).toEqual([["comic", "T1", "m", "u", false], ["comic", "T2", "m", "u", true]]);
    });

    it("opens a hit with the creator's form for that very hit", async () => {
        const second = hit(2);
        const { owner, creator, handle } = parts({ search: () => Promise.resolve({ hits: [hit(1), second] }) });
        const shown = (await owner.search("comic", "q")).hits[1];
        expect(shown?.open(host, ctx)).toBe(handle);
        expect(creator.hitForm).toHaveBeenCalledWith(host, second, ctx);
    });

    it("hands an entry by hand to the creator", () => {
        const { owner, creator } = parts();
        owner.handForm(host, ctx);
        expect(creator.handForm).toHaveBeenCalledWith(host, ctx);
    });

    it("has no link resolver when the finder has none", () => {
        expect("resolveUrl" in parts().owner).toBe(false);
    });

    it("resolves a link into a hit that opens, and passes a message or null through", async () => {
        const linked = hit(7);
        const answers: (AddHit<P> | { message: string } | null)[] = [linked, { message: "no key" }, null];
        const { owner, creator } = parts({ resolveUrl: () => Promise.resolve(answers.shift() ?? null) });
        const shown = await owner.resolveUrl?.("x");
        if (!shown || "message" in shown) throw new Error("expected a hit");
        shown.open(host, ctx);
        expect(creator.hitForm).toHaveBeenCalledWith(host, linked, ctx);
        expect(await owner.resolveUrl?.("x")).toEqual({ message: "no key" });
        expect(await owner.resolveUrl?.("x")).toBeNull();
    });
});
