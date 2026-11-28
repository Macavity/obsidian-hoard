import { describe, expect, it, vi } from "vitest";
import { createFakeApp } from "../../test/helpers/fakeApp";
import { FolderSuggest } from "./FolderSuggest";

function mount() {
    const fake = createFakeApp({ "Hoard/Movie/A.md": "", "Referenzen/Media/x.md": "" });
    const input = document.createElement("input");
    const suggest = new FolderSuggest(fake.app, input);
    return { input, suggest };
}

describe("FolderSuggest", () => {
    it("lists the folders matching the query, the vault root as /", () => {
        const { suggest } = mount();
        const names = (suggest.getSuggestions("media")).map((f) => f.path);
        expect(names).toEqual(["Referenzen/Media"]);
        const all = (suggest.getSuggestions("")).map((f) => f.path || "/");
        expect(all).toContain("/");
        expect(all).toContain("Hoard/Movie");
    });

    it("renders a folder by its path", () => {
        const { suggest } = mount();
        const [root] = (suggest.getSuggestions("")).filter((f) => f.path === "");
        if (!root) throw new Error("no root");
        const el = document.createElement("div");
        suggest.renderSuggestion(root, el);
        expect(el.textContent).toBe("/");
    });

    it("fills the input as if typed when a folder is picked", () => {
        const { suggest, input } = mount();
        const onInput = vi.fn();
        input.addEventListener("input", onInput);
        const [media] = suggest.getSuggestions("media");
        if (!media) throw new Error("no folder");
        suggest.selectSuggestion(media);
        expect(input.value).toBe("Referenzen/Media");
        expect(onInput).toHaveBeenCalledTimes(1);
    });
});
