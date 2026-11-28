import { afterEach, describe, expect, it, vi } from "vitest";
import { detailsOf, hitOf } from "../../../shared/api/fields";
import { found, NOT_FOUND, type LookupResult } from "../../../shared/api/lookup";
import type { MediaDetails } from "../../../shared/api/mediaTypes";
import type { AddHit } from "../../add/exports";
import { hitIdOf } from "../domain/hitId";
import { type HitFormBase, mountHitForm } from "./AddHitForm";
import { formDriver } from "../../../../test/helpers/formDriver";

const BASE: HitFormBase = {
    settings: { priorities: [], ratingTiers: [], halfStarRatings: false, dateFormat: "iso", watchPlatforms: [] },
    phone: false,
    nameTaken: () => false,
    categories: () => [],
};

const FRIEREN: AddHit = { kind: "anime", id: hitIdOf({ imdbId: "", tmdbId: 0, malId: 52991 }), title: "Frieren", meta: "Anime", thumbUrl: "https://img.example/f.jpg", inLibrary: false };
const DETAILS = detailsOf(hitOf("tenrai", "anime", { malId: 52991, title: "Frieren: Beyond Journey's End", posterUrl: "https://img.example/big.jpg" }), {
    seasons: [{ number: 1, name: "Season 1", episodes: 28, releaseDate: "2023-09-29" }],
});

afterEach(() => {
    document.body.empty();
});

function mount(details: Promise<LookupResult<MediaDetails>> | null, hit: AddHit | null = FRIEREN) {
    const host = document.body.createDiv();
    const save = vi.fn((_d: unknown, _f: MediaDetails | null) => Promise.resolve());
    const handle = mountHitForm(host, { kind: "anime", hit, query: "frier" }, details, BASE, save);
    return { host, save, handle, ...formDriver(host) };
}

describe("mountHitForm", () => {
    it("shows a loading line until the details answer, then the form with them", async () => {
        let answer: (r: LookupResult<MediaDetails>) => void = () => undefined;
        const { host, field, submit, save } = mount(new Promise((r) => (answer = r)));
        expect(host.textContent).toBe("Loading…");
        answer(found(DETAILS));
        await vi.waitFor(() => expect(host.querySelector(".hoard-form")).not.toBeNull());
        expect(field<HTMLInputElement>("Title").value).toBe("Frieren: Beyond Journey's End");
        expect(field<HTMLInputElement>("Episodes").value).toBe("28");
        await submit();
        expect(save).toHaveBeenCalledWith(expect.objectContaining({ malId: 52991, cover: "https://img.example/big.jpg" }), DETAILS);
    });

    it("falls back to the hit's title, cover and ids when nothing was found", async () => {
        const { host, field, submit, save } = mount(Promise.resolve(NOT_FOUND));
        await vi.waitFor(() => expect(host.querySelector(".hoard-form")).not.toBeNull());
        expect(field<HTMLInputElement>("Title").value).toBe("Frieren");
        await submit();
        expect(save).toHaveBeenCalledWith(expect.objectContaining({ name: "Frieren", malId: 52991, cover: "https://img.example/f.jpg" }), null);
    });

    it("starts with a hint when the picked hit is in the library, and without one otherwise", async () => {
        const marked = mount(Promise.resolve(NOT_FOUND), { ...FRIEREN, inLibrary: true });
        await vi.waitFor(() => expect(marked.host.querySelector(".hoard-form")).not.toBeNull());
        expect(marked.host.firstElementChild?.textContent).toBe("Already in your library");
        expect(marked.host.querySelector(".hoard-add-hint")).not.toBeNull();
        const plain = mount(Promise.resolve(NOT_FOUND));
        await vi.waitFor(() => expect(plain.host.querySelector(".hoard-form")).not.toBeNull());
        expect(plain.host.querySelector(".hoard-add-hint")).toBeNull();
    });

    it("logs a request that throws and still opens the form", async () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const { host } = mount(Promise.reject(new Error("offline")));
        await vi.waitFor(() => expect(host.querySelector(".hoard-form")).not.toBeNull());
        expect(error).toHaveBeenCalledWith("[Hoard] could not fetch the details of the title", expect.any(Error));
        error.mockRestore();
    });

    it("mounts nothing when it is gone before the details answer (Back)", async () => {
        let answer: (r: LookupResult<MediaDetails>) => void = () => undefined;
        const { host, handle } = mount(new Promise((r) => (answer = r)));
        handle.destroy();
        answer(found(DETAILS));
        await new Promise((r) => setTimeout(r, 0));
        expect(host.childElementCount).toBe(0);
    });

    it("opens the blank form at once for an entry by hand", () => {
        const { field } = mount(null, null);
        expect(field<HTMLSelectElement>("Type").value).toBe("Anime");
        expect(field<HTMLInputElement>("Title").value).toBe("frier");
    });
});
