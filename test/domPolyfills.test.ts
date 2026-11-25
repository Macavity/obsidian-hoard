import { describe, it, expect } from "vitest";

describe("domPolyfills", () => {
    it("builds detached elements from string and object options", () => {
        const a = createEl("a", { cls: ["x", "y"], text: "t", value: "v", attr: { href: "#" } });
        expect(a.className).toBe("x y");
        expect(a.textContent).toBe("t");
        expect(a.getAttribute("value")).toBe("v");
        expect(a.getAttribute("href")).toBe("#");
        expect(createDiv("c").className).toBe("c");
        expect(createSpan().tagName).toBe("SPAN");
    });

    it("appends children through the node helpers", () => {
        const root = createDiv();
        expect(root.createEl("p", "k").parentElement).toBe(root);
        expect(root.createDiv().tagName).toBe("DIV");
        expect(root.createSpan().tagName).toBe("SPAN");
    });

    it("builds fragments, appends text and knows the active document", () => {
        const f = createFragment((frag) => frag.createSpan({ text: "a" }));
        f.appendText("b");
        expect(f.textContent).toBe("ab");
        expect(createFragment().childNodes).toHaveLength(0);
        expect(activeDocument).toBe(document);
    });
});
