// Minimal stand-in for the `obsidian` runtime module; grows with the code under test.
import { parse, stringify } from "yaml";

export function getLanguage(): string {
    return "en";
}

export function parseYaml(text: string): unknown {
    return parse(text);
}

export function stringifyYaml(obj: unknown): string {
    return stringify(obj);
}

/** The requests made through `requestUrl`; `requestUrl.reply` is what each one gets. Tests never reach the network. */
const requestCalls: { url: string; method?: string; headers?: Record<string, string>; body?: string; throw?: boolean }[] = [];
export const requestUrl = Object.assign(
    (req: (typeof requestCalls)[number]) => {
        requestCalls.push(req);
        return Promise.resolve(requestUrl.reply);
    },
    { calls: requestCalls, reply: { status: 404, text: "" } },
);

/** Records every message shown, so tests can read what the user saw. */
export class Notice {
    static readonly shown: string[] = [];
    /** The duration handed with each notice, in order; undefined for the host default. */
    static readonly durations: Array<number | undefined> = [];
    /** Every notice created, in order, so a test can press the buttons of a notice or see it hidden. */
    static readonly all: Notice[] = [];

    readonly messageEl: HTMLElement = document.createElement("div");
    hidden = false;

    constructor(message: string | DocumentFragment, duration?: number) {
        this.setMessage(message);
        Notice.shown.push(this.messageEl.textContent ?? "");
        Notice.durations.push(duration);
        Notice.all.push(this);
    }

    setMessage(message: string | DocumentFragment): this {
        this.messageEl.replaceChildren(message);
        return this;
    }

    hide(): void {
        this.hidden = true;
    }
}

export class Plugin {
    app: unknown = {};
    manifest: unknown = {};
    /** Cleanups handed to `register`; Obsidian runs them on unload. */
    readonly cleanups: Array<() => void> = [];

    register(cb: () => void): void {
        this.cleanups.push(cb);
    }

    registerEvent(_ref: unknown): void {
        // events of the fake vault live as long as the test
    }

    /** Setting tabs handed to `addSettingTab`. */
    readonly settingTabs: unknown[] = [];

    addSettingTab(tab: unknown): void {
        this.settingTabs.push(tab);
    }

    /** View factories handed to `registerView`, by view type. */
    readonly views = new Map<string, (leaf: unknown) => unknown>();

    registerView(type: string, factory: (leaf: unknown) => unknown): void {
        this.views.set(type, factory);
    }

    /** Ribbon entries handed to `addRibbonIcon`. */
    readonly ribbonIcons: Array<{ icon: string; title: string; callback: () => unknown }> = [];

    addRibbonIcon(icon: string, title: string, callback: () => unknown): HTMLElement {
        this.ribbonIcons.push({ icon, title, callback });
        return document.createElement("div");
    }

    /** Commands handed to `addCommand`. */
    readonly commands: Array<{ id: string; name: string; callback?: () => unknown }> = [];

    addCommand<C extends { id: string; name: string; callback?: () => unknown }>(command: C): C {
        this.commands.push(command);
        return command;
    }

    /** The plugin's data file (`data.json`); null until something is saved. */
    data: unknown = null;

    loadData(): Promise<unknown> {
        return Promise.resolve(this.data);
    }

    saveData(data: unknown): Promise<void> {
        this.data = data;
        return Promise.resolve();
    }
}

/** A workspace view: `contentEl` sits inside `containerEl`, as in Obsidian. */
export class ItemView {
    readonly containerEl: HTMLElement = document.createElement("div");
    readonly contentEl: HTMLElement = this.containerEl.createDiv("view-content");

    constructor(readonly leaf: unknown) {}

    getIcon(): string {
        return "";
    }

    onOpen(): Promise<void> {
        return Promise.resolve();
    }

    onClose(): Promise<void> {
        return Promise.resolve();
    }
}

/**
 * Vault paths as Obsidian normalizes them: forward slashes, no doubled, leading or trailing slash; the empty path
 * (the vault root) becomes "/", as in the real function.
 */
export function normalizePath(path: string): string {
    const p = path
        .replace(/[\\/]+/g, "/")
        .replace(/^\/+|\/+$/g, "");
    return (p === "" ? "/" : p).normalize("NFC");
}

export class TAbstractFile {
    path = "";
    name = "";
    parent: TFolder | null = null;
}

export class TFile extends TAbstractFile {
    basename = "";
    extension = "";
    stat = { ctime: 0, mtime: 0, size: 0 };
}

export class TFolder extends TAbstractFile {
    children: TAbstractFile[] = [];
}

/** Value components backed by a real input; `onChange` fires on the input's `input` event, as a user edit would. */
export abstract class InputComponent<V> {
    readonly inputEl: HTMLInputElement;

    constructor(containerEl: HTMLElement, type: string) {
        this.inputEl = containerEl.createEl("input", { attr: { type } });
    }

    protected abstract read(): V;

    getValue(): V {
        return this.read();
    }

    setValue(value: V): this {
        this.inputEl.value = String(value);
        return this;
    }

    onChange(cb: (value: V) => unknown): this {
        this.inputEl.addEventListener("input", () => cb(this.read()));
        return this;
    }
}

export class TextComponent extends InputComponent<string> {
    constructor(containerEl: HTMLElement) {
        super(containerEl, "text");
    }

    protected read(): string {
        return this.inputEl.value;
    }

    setPlaceholder(text: string): this {
        this.inputEl.placeholder = text;
        return this;
    }
}

export class ColorComponent extends InputComponent<string> {
    constructor(containerEl: HTMLElement) {
        super(containerEl, "color");
    }

    protected read(): string {
        return this.inputEl.value;
    }
}

export class SliderComponent extends InputComponent<number> {
    constructor(containerEl: HTMLElement) {
        super(containerEl, "range");
    }

    protected read(): number {
        return Number(this.inputEl.value);
    }

    setLimits(min: number, max: number, step: number): this {
        Object.assign(this.inputEl, { min: String(min), max: String(max), step: String(step) });
        return this;
    }
}

export class TextAreaComponent {
    readonly inputEl: HTMLTextAreaElement;

    constructor(containerEl: HTMLElement) {
        this.inputEl = containerEl.createEl("textarea");
    }

    getValue(): string {
        return this.inputEl.value;
    }

    setValue(value: string): this {
        this.inputEl.value = value;
        return this;
    }

    setPlaceholder(text: string): this {
        this.inputEl.placeholder = text;
        return this;
    }

    onChange(cb: (value: string) => unknown): this {
        this.inputEl.addEventListener("input", () => cb(this.inputEl.value));
        return this;
    }
}

/** A real select; `onChange` fires on its `change` event, as a user pick would. */
export class DropdownComponent {
    readonly selectEl: HTMLSelectElement;

    constructor(containerEl: HTMLElement) {
        this.selectEl = containerEl.createEl("select");
    }

    addOption(value: string, display: string): this {
        this.selectEl.createEl("option", { text: display, value });
        return this;
    }

    getValue(): string {
        return this.selectEl.value;
    }

    setValue(value: string): this {
        this.selectEl.value = value;
        return this;
    }

    onChange(cb: (value: string) => unknown): this {
        this.selectEl.addEventListener("change", () => cb(this.selectEl.value));
        return this;
    }
}

/** A real checkbox; `onChange` fires on its `change` event, as a click would. */
export class ToggleComponent {
    readonly toggleEl: HTMLInputElement;

    constructor(containerEl: HTMLElement) {
        this.toggleEl = containerEl.createEl("input", { attr: { type: "checkbox" } });
    }

    getValue(): boolean {
        return this.toggleEl.checked;
    }

    setValue(value: boolean): this {
        this.toggleEl.checked = value;
        return this;
    }

    onChange(cb: (value: boolean) => unknown): this {
        this.toggleEl.addEventListener("change", () => cb(this.toggleEl.checked));
        return this;
    }
}

export class ButtonComponent {
    readonly buttonEl: HTMLButtonElement;

    constructor(containerEl: HTMLElement) {
        this.buttonEl = containerEl.createEl("button");
    }

    setButtonText(text: string): this {
        this.buttonEl.textContent = text;
        return this;
    }

    setCta(): this {
        this.buttonEl.classList.add("mod-cta");
        return this;
    }

    setDisabled(disabled: boolean): this {
        this.buttonEl.disabled = disabled;
        return this;
    }

    onClick(cb: () => unknown): this {
        this.buttonEl.addEventListener("click", () => cb());
        return this;
    }
}

/** One settings row with real inputs, so tests drive a `render` row the way a user would. */
export class Setting {
    readonly settingEl: HTMLElement;
    readonly nameEl: HTMLElement;
    readonly descEl: HTMLElement;
    readonly controlEl: HTMLElement;

    constructor(containerEl: HTMLElement) {
        this.settingEl = containerEl.createDiv("setting-item");
        this.nameEl = this.settingEl.createDiv("setting-item-name");
        this.descEl = this.settingEl.createDiv("setting-item-description");
        this.controlEl = this.settingEl.createDiv("setting-item-control");
    }

    setName(name: string): this {
        this.nameEl.textContent = name;
        return this;
    }

    setDesc(desc: string): this {
        this.descEl.textContent = desc;
        return this;
    }

    addText(cb: (c: TextComponent) => unknown): this {
        cb(new TextComponent(this.controlEl));
        return this;
    }

    addTextArea(cb: (c: TextAreaComponent) => unknown): this {
        cb(new TextAreaComponent(this.controlEl));
        return this;
    }

    addDropdown(cb: (c: DropdownComponent) => unknown): this {
        cb(new DropdownComponent(this.controlEl));
        return this;
    }

    addColorPicker(cb: (c: ColorComponent) => unknown): this {
        cb(new ColorComponent(this.controlEl));
        return this;
    }

    addSlider(cb: (c: SliderComponent) => unknown): this {
        cb(new SliderComponent(this.controlEl));
        return this;
    }

    addToggle(cb: (c: ToggleComponent) => unknown): this {
        cb(new ToggleComponent(this.controlEl));
        return this;
    }

    addButton(cb: (c: ButtonComponent) => unknown): this {
        cb(new ButtonComponent(this.controlEl));
        return this;
    }

    addComponent<T>(cb: (el: HTMLElement) => T): this {
        cb(this.controlEl);
        return this;
    }
}

/** The secret pickers by their element, so a test can pick a secret as the dialog would. */
export const secretComponents = new WeakMap<Element, SecretComponent>();

/** Obsidian's secret picker: it holds a secret name, never shows it, and reports only a pick or a clear. */
export class SecretComponent {
    value = "";
    private readonly el: HTMLElement;
    private cb: ((value: string | null) => unknown) | undefined;

    constructor(_app: unknown, containerEl: HTMLElement) {
        this.el = containerEl.createDiv("setting-secret-value");
        secretComponents.set(this.el, this);
    }

    setValue(value: string): this {
        this.value = value;
        return this;
    }

    onChange(cb: (value: string | null) => unknown): this {
        this.cb = cb;
        return this;
    }

    /** The user saved a secret in the dialog (its name) or cleared the link (null). */
    pick(value: string | null): void {
        this.value = value ?? "";
        this.cb?.(value);
    }
}

/** The host renders the definitions; the mock only records that the tab asked for a new rendering. */
export class PluginSettingTab {
    readonly containerEl: HTMLElement = document.createElement("div");

    constructor(readonly app: unknown, readonly plugin: unknown) {}

    update(): void {
        // the host would call getSettingDefinitions() again and re-render
    }
}

/** Records the icon so tests can read it. */
export function setIcon(el: HTMLElement, iconId: string): void {
    el.setAttribute("data-icon", iconId);
}

export function setTooltip(el: HTMLElement, tooltip: string, _options?: unknown): void {
    el.setAttribute("data-tooltip", tooltip);
}

/** Mutable so a test can switch the device. */
export const Platform = { isDesktop: true, isMobile: false, isPhone: false, isTablet: false };

/** A modal with Obsidian's elements; `open` attaches it and runs `onOpen`, `close` runs `onClose` once and detaches it. */
export class Modal {
    readonly containerEl: HTMLElement = document.createElement("div");
    readonly modalEl: HTMLElement = this.containerEl.createDiv("modal");
    readonly titleEl: HTMLElement = this.modalEl.createDiv("modal-title");
    readonly contentEl: HTMLElement = this.modalEl.createDiv("modal-content");
    isOpen = false;

    constructor(readonly app: unknown) {}

    open(): void {
        document.body.appendChild(this.containerEl);
        this.isOpen = true;
        void this.onOpen();
        // the real Modal keeps the selection to restore in an own, undeclared property: a subclass member of that name is shadowed
        Object.assign(this, { selection: null });
    }

    close(): void {
        if (!this.isOpen) return;
        this.isOpen = false;
        this.onClose();
        this.containerEl.remove();
    }

    onOpen(): Promise<void> | void {
        // subclasses build their content
    }

    onClose(): void {
        // subclasses clean up
    }

    setTitle(title: string): this {
        this.titleEl.textContent = title;
        return this;
    }
}

/** One menu entry; `trigger()` runs its click handler as a user pick would. */
export class MenuItem {
    title = "";
    titleEl: HTMLElement = document.createElement("div");
    checked: boolean | null = null;
    icon: string | null = null;
    private handler: ((evt: MouseEvent | KeyboardEvent) => unknown) | null = null;

    setTitle(title: string | DocumentFragment): this {
        this.titleEl.replaceChildren(title);
        this.title = this.titleEl.textContent ?? "";
        return this;
    }

    setChecked(checked: boolean | null): this {
        this.checked = checked;
        return this;
    }

    setIcon(icon: string | null): this {
        this.icon = icon;
        return this;
    }

    onClick(cb: (evt: MouseEvent | KeyboardEvent) => unknown): this {
        this.handler = cb;
        return this;
    }

    trigger(): void {
        this.handler?.(new MouseEvent("click"));
    }
}

/** Records its items and where it was shown; `Menu.lastShown` is the menu a test interacts with. */
export class Menu {
    static lastShown: Menu | null = null;
    readonly items: MenuItem[] = [];
    position: { x: number; y: number } | null = null;
    native = true;

    setUseNativeMenu(native: boolean): this {
        this.native = native;
        return this;
    }

    addItem(cb: (item: MenuItem) => unknown): this {
        const item = new MenuItem();
        this.items.push(item);
        cb(item);
        return this;
    }

    showAtPosition(position: { x: number; y: number }): this {
        this.position = position;
        Menu.lastShown = this;
        return this;
    }

    hide(): this {
        if (Menu.lastShown === this) Menu.lastShown = null;
        return this;
    }
}

/** Obsidian's input suggest: holds the input; the popover itself is not drawn. */
export abstract class AbstractInputSuggest<T> {
    constructor(readonly app: unknown, readonly textInputEl: HTMLInputElement) {}
    protected abstract getSuggestions(query: string): T[] | Promise<T[]>;
    abstract renderSuggestion(value: T, el: HTMLElement): void;
    setValue(value: string): void { this.textInputEl.value = value; }
    getValue(): string { return this.textInputEl.value; }
    closed = false;
    close(): void { this.closed = true; }
}
