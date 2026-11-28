import type { SettingDefinitionRender } from "obsidian";
import { t } from "../../../shared/i18n";
import type { RowContext } from "./rowContext";

/** What the root folder row needs from the app; the settings module imports no other module. */
export interface RootActions {
    /** The current root; `''` is the vault root. */
    root(): string;
    /** Checks, asks, moves the type folders and the base to `target` and reports the result. */
    move(target: string): Promise<void>;
}

/** Turns a text input into a folder picker. */
export type FolderInput = (input: HTMLInputElement) => void;

const shown = (root: string): string => root || "/";

/** Where Hoard's folders and base file live; a move takes them along. */
export function rootRow(ctx: RowContext, actions: RootActions, folderInput: FolderInput): SettingDefinitionRender {
    return {
        name: t("settings.root.name"),
        render: (setting) => {
            setting.setDesc(t("settings.root.desc"));
            const current = shown(actions.root());
            let target = current;
            let moving = false;
            setting.addText((text) => {
                text.setValue(current).setPlaceholder("/");
                folderInput(text.inputEl);
                text.onChange((value) => {
                    target = value.trim();
                    sync();
                });
            });
            let button: { setDisabled(disabled: boolean): unknown } | undefined;
            const sync = (): void => { button?.setDisabled(moving || target === "" || target === current); };
            setting.addButton((b) => {
                button = b;
                b.setButtonText(t("settings.root.button")).onClick(async () => {
                    moving = true;
                    sync();
                    try {
                        await actions.move(target);
                    } catch (e) {
                        console.error("[Hoard] could not move the root folder", e);
                    } finally {
                        moving = false;
                        ctx.refresh();
                    }
                });
                sync();
            });
        },
    };
}
