import { Notice, type SettingDefinitionGroup, type SettingDefinitionList, type SettingDefinitionRender } from "obsidian";
import { NEUTRAL_COLOR } from "../../../design-system/colors";
import { labelFor } from "../../../shared/i18n/labels";
import { t } from "../../../shared/i18n";
import type { ColoredName } from "../domain/model";
import { isString } from "./controls";
import type { RowContext } from "./rowContext";

/** Colour a new priority or season colour starts with. */
export const NEW_ITEM_COLOR = NEUTRAL_COLOR;

/** Why `name` cannot be added: empty, or already taken (case-insensitive); null when it can. */
function priorityNameProblem(list: readonly ColoredName[], name: string): "empty" | "exists" | null {
    if (name === "") return "empty";
    const lower = name.toLowerCase();
    return list.some((p) => p.name.toLowerCase() === lower) ? "exists" : null;
}

/** The priorities with a colour each; deleting one keeps at least one (R9). Names are not editable. */
export function prioritiesList(ctx: RowContext): SettingDefinitionList {
    const names = ctx.settings.get().priorities.map((p) => p.name);
    const find = (list: readonly ColoredName[], name: string): number => list.findIndex((p) => p.name === name);
    return {
        type: "list",
        heading: t("settings.heading.priorities"),
        items: names.map((name) => ({
            name: labelFor("priority", name),
            control: {
                type: "color",
                key: ctx.controls.bind(`priorities.${name}`, {
                    is: isString,
                    get: (s) => s.priorities[find(s.priorities, name)]?.color,
                    set: (s, v) => {
                        const p = s.priorities[find(s.priorities, name)];
                        if (p) p.color = v;
                    },
                }),
            },
        })),
        onDelete: (index) => {
            const name = names[index];
            if (name === undefined) return;
            if (ctx.settings.get().priorities.length <= 1) {
                new Notice(t("settings.priority.keepOne"));
                return;
            }
            void ctx.save((s) => { s.priorities = s.priorities.filter((p) => p.name !== name); }).then(() => ctx.refresh());
        },
    };
}

/** Name field, colour and button that add a priority; an empty name is ignored, a taken one rejected with a notice. */
function addPriorityRow(ctx: RowContext): SettingDefinitionRender {
    return {
        name: t("settings.priority.add"),
        desc: t("settings.priority.addDesc"),
        render: (setting) => {
            let name = "";
            let color = NEW_ITEM_COLOR;
            setting.addText((text) => text.setPlaceholder(t("settings.priority.placeholder")).onChange((v) => { name = v.trim(); }));
            setting.addColorPicker((picker) => picker.setValue(color).onChange((v) => { color = v; }));
            setting.addButton((button) => button.setButtonText(t("settings.priority.button")).setCta().onClick(() => {
                const problem = priorityNameProblem(ctx.settings.get().priorities, name);
                if (problem === "exists") new Notice(t("settings.priority.exists", { name }));
                if (problem !== null) return;
                void ctx.save((s) => { s.priorities.push({ name, color }); }).then(() => ctx.refresh());
            }));
        },
    };
}

export function addPriorityGroup(ctx: RowContext): SettingDefinitionGroup {
    return { type: "group", items: [addPriorityRow(ctx)] };
}
