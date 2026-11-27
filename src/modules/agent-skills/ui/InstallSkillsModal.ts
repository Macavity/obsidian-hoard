import { type App, Modal } from "obsidian";
import { t } from "../../../shared/i18n";
import { DEFAULT_TARGETS, resolveTarget } from "../domain/targets";

interface Selection {
    targets: string[];
    /** The text key explaining why the free text is refused; undefined when it is fine or empty. */
    error?: "settings.agents.modal.absolute" | "settings.agents.modal.outside";
}

/** The targets of the ticked defaults plus the free text, resolved and without duplicates. */
function select(ticked: readonly string[], text: string): Selection {
    const targets = new Set(ticked);
    if (text.trim() === "") return { targets: [...targets] };
    const resolved = resolveTarget(text);
    if (!resolved.ok) return { targets: [...targets], error: resolved.reason === "absolute" ? "settings.agents.modal.absolute" : "settings.agents.modal.outside" };
    targets.add(resolved.path);
    return { targets: [...targets] };
}

/** Stored targets, or the default one when nothing was stored yet. */
function initial(preselected: readonly string[]): { ticked: string[]; custom: string } {
    if (preselected.length === 0) return { ticked: [DEFAULT_TARGETS[0]], custom: "" };
    const isDefault = (p: string): boolean => (DEFAULT_TARGETS as readonly string[]).includes(p);
    return { ticked: preselected.filter(isDefault), custom: preselected.find((p) => !isDefault(p)) ?? "" };
}

/** Where to write the skills: the two usual folders and one of your own. Closing without Install gives null. */
class InstallSkillsModal extends Modal {
    private result: string[] | null = null;
    private readonly ticked: Set<string>;
    private custom: string;
    private confirm: HTMLButtonElement | undefined;
    private error: HTMLElement | undefined;

    constructor(
        app: App,
        preselected: readonly string[],
        private readonly done: (targets: string[] | null) => void,
    ) {
        super(app);
        const start = initial(preselected);
        this.ticked = new Set(start.ticked);
        this.custom = start.custom;
    }

    override onOpen(): void {
        this.setTitle(t("settings.agents.modal.title"));
        const { contentEl } = this;
        contentEl.createEl("p", { cls: "setting-item-description", text: t("settings.agents.modal.intro") });
        for (const folder of DEFAULT_TARGETS) this.addCheckbox(folder);
        this.addField();
        this.error = contentEl.createDiv({ cls: "setting-item-description", attr: { role: "alert" } });
        const buttons = contentEl.createDiv({ cls: "modal-button-container" });
        this.confirm = buttons.createEl("button", { cls: "mod-cta", text: t("settings.agents.modal.install"), attr: { type: "button" } });
        const cancel = buttons.createEl("button", { text: t("common.cancel"), attr: { type: "button" } });
        this.confirm.addEventListener("click", () => this.finish());
        cancel.addEventListener("click", () => this.close());
        this.update();
    }

    override onClose(): void {
        this.contentEl.empty();
        this.done(this.result);
    }

    private addCheckbox(folder: string): void {
        // one option per line: a label is inline, so each gets its own block
        const label = this.contentEl.createDiv().createEl("label", { cls: "setting-item-description" });
        const box = label.createEl("input", { attr: { type: "checkbox", "data-folder": folder } });
        box.checked = this.ticked.has(folder);
        label.appendText(` ${folder}`);
        box.addEventListener("change", () => {
            if (box.checked) this.ticked.add(folder);
            else this.ticked.delete(folder);
            this.update();
        });
    }

    private addField(): void {
        const row = this.contentEl.createDiv();
        const label = row.createEl("label", { cls: "setting-item-description" });
        label.appendText(t("settings.agents.modal.other"));
        const input = row.createDiv().createEl("input", { attr: { type: "text", placeholder: t("settings.agents.modal.placeholder"), "aria-label": t("settings.agents.modal.other") } });
        input.value = this.custom;
        input.addEventListener("input", () => {
            this.custom = input.value;
            this.update();
        });
    }

    private chosen(): Selection {
        return select([...this.ticked], this.custom);
    }

    private update(): void {
        const { targets, error } = this.chosen();
        this.error?.setText(error ? t(error) : "");
        if (this.confirm) this.confirm.disabled = error !== undefined || targets.length === 0;
    }

    private finish(): void {
        this.result = this.chosen().targets;
        this.close();
    }
}

/** Asks where to install; the stored targets are preselected. Resolves with the resolved targets, null when closed. */
export function chooseTargets(app: App, preselected: readonly string[]): Promise<string[] | null> {
    return new Promise((resolve) => new InstallSkillsModal(app, preselected, resolve).open());
}
