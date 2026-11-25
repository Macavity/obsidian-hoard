import { t } from "../shared/i18n";

/**
 * Asks once before a form saves under a name that is already taken. The warning with Continue and Cancel appears in
 * `host`; while it shows, a second submit goes through, and so does Continue. Cancel or a changed name (`reset`)
 * withdraw it, so the next save asks again. Knows no Type: the caller says whether the name is taken and what to ask.
 */
export class DuplicateGuard {
    private warning: HTMLElement | null = null;

    constructor(private readonly host: HTMLElement) {}

    /** True when the save may go on; false when it must stop because the warning is shown now. */
    pass(taken: boolean, message: string, retry: () => void): boolean {
        if (!taken || this.warning) {
            this.reset();
            return true;
        }
        this.show(message, retry);
        return false;
    }

    /** Withdraws a shown warning. */
    reset(): void {
        this.warning?.remove();
        this.warning = null;
    }

    private show(message: string, retry: () => void): void {
        const warning = this.host.createDiv({ cls: "hoard-duplicate", attr: { role: "alert" } });
        this.warning = warning;
        warning.createSpan({ cls: "hoard-duplicate__text", text: message });
        const buttons = warning.createDiv({ cls: "hoard-duplicate__buttons" });
        buttons.createEl("button", { cls: "mod-cta", text: t("misc.duplicate.continue"), attr: { type: "button" } }).addEventListener("click", retry);
        buttons.createEl("button", { text: t("common.cancel"), attr: { type: "button" } }).addEventListener("click", () => this.reset());
    }
}
