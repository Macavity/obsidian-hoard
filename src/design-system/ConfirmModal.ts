import { type App, Modal } from "obsidian";
import { t } from "../shared/i18n";

export interface ConfirmOptions {
    /** Already translated. */
    title: string;
    body: string;
    /** The label of the button that confirms; it is drawn as a warning. */
    confirmLabel: string;
}

/** A dialog with a question, a warning button that confirms and Cancel; closing it any other way is a no. */
class ConfirmModal extends Modal {
    private confirmed = false;

    constructor(
        app: App,
        private readonly opts: ConfirmOptions,
        private readonly done: (yes: boolean) => void,
    ) {
        super(app);
    }

    override onOpen(): void {
        this.setTitle(this.opts.title);
        this.contentEl.createEl("p", { cls: "hoard-confirm__body", text: this.opts.body });
        const buttons = this.contentEl.createDiv({ cls: "modal-button-container" });
        const yes = buttons.createEl("button", { cls: "mod-warning", text: this.opts.confirmLabel, attr: { type: "button" } });
        const no = buttons.createEl("button", { text: t("common.cancel"), attr: { type: "button" } });
        yes.addEventListener("click", () => {
            this.confirmed = true;
            this.close();
        });
        no.addEventListener("click", () => this.close());
    }

    override onClose(): void {
        this.contentEl.empty();
        this.done(this.confirmed);
    }
}

/** Asks a yes/no question in a dialog; resolves true only when the confirm button was pressed. */
export function confirmAction(app: App, opts: ConfirmOptions): Promise<boolean> {
    return new Promise((resolve) => new ConfirmModal(app, opts, resolve).open());
}
