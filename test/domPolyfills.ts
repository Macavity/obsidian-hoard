/* Minimal stand-ins for Obsidian's DOM helpers (happy-dom has none). */
type Opts = { cls?: string | string[]; text?: string; value?: string; attr?: Record<string, string> } | string;

const normalize = (o?: Opts): Exclude<Opts, string> => (typeof o === "string" ? { cls: o } : (o ?? {}));

function build<K extends keyof HTMLElementTagNameMap>(tag: K, opts?: Opts): HTMLElementTagNameMap[K] {
    const el = document.createElement(tag);
    const { cls, text, value, attr } = normalize(opts);
    if (cls) el.className = Array.isArray(cls) ? cls.join(" ") : cls;
    if (text !== undefined) el.textContent = text;
    if (value !== undefined) el.setAttribute("value", value);
    for (const [k, v] of Object.entries(attr ?? {})) el.setAttribute(k, v);
    return el;
}

function createEl<K extends keyof HTMLElementTagNameMap>(this: Node, tag: K, opts?: Opts): HTMLElementTagNameMap[K] {
    return this.appendChild(build(tag, opts));
}

// Obsidian's detached-element globals.
const g = globalThis as unknown as Record<string, unknown>;
g.createEl ??= build;
g.createDiv ??= (o?: Opts) => build("div", o);
g.createSpan ??= (o?: Opts) => build("span", o);
g.createFragment ??= (cb?: (f: DocumentFragment) => void) => {
    const f = document.createDocumentFragment();
    cb?.(f);
    return f;
};
// the document of the focused window; a test has only one
g.activeDocument ??= document;

const arr = Array.prototype as unknown as Record<string, unknown>;
arr.remove ??= function (this: unknown[], item: unknown) {
    const i = this.indexOf(item);
    if (i >= 0) this.splice(i, 1);
};

const proto = Node.prototype as unknown as Record<string, unknown>;
proto.createEl ??= createEl;
proto.createDiv ??= function (this: Node, o?: Opts) { return createEl.call(this, "div", o); };
proto.createSpan ??= function (this: Node, o?: Opts) { return createEl.call(this, "span", o); };
proto.appendText ??= function (this: Node, text: string) { this.appendChild(document.createTextNode(text)); };
proto.instanceOf ??= function (this: Node, type: abstract new (...a: never[]) => unknown) { return this instanceof type; };
// Obsidian's `node.win`: the window the node lives in
if (!("win" in proto)) {
    Object.defineProperty(proto, "win", { configurable: true, get(this: Node) { return this.ownerDocument?.defaultView ?? window; } });
}
proto.addClass ??= function (this: Element, ...c: string[]) { this.classList.add(...c); };
proto.removeClass ??= function (this: Element, ...c: string[]) { this.classList.remove(...c); };
proto.removeClasses ??= function (this: Element, c: string[]) { this.classList.remove(...c); };
proto.setText ??= function (this: Element, t: string) { this.textContent = t; };
proto.toggleClass ??= function (this: Element, c: string, on: boolean) { this.classList.toggle(c, on); };
proto.setCssProps ??= function (this: HTMLElement, props: Record<string, string>) {
    for (const [k, v] of Object.entries(props)) this.style.setProperty(k, v);
};
proto.findAll ??= function (this: Element, sel: string) { return Array.from(this.querySelectorAll(sel)); };
proto.empty ??= function (this: Element) { this.replaceChildren(); };
proto.setAttr ??= function (this: Element, k: string, v: string) { this.setAttribute(k, v); };
proto.hide ??= function (this: HTMLElement) { this.style.display = "none"; };
proto.show ??= function (this: HTMLElement) { this.style.display = ""; };
proto.toggle ??= function (this: HTMLElement, on: boolean) { this.style.display = on ? "" : "none"; };
