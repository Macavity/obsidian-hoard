import type { SettingDefinitionControl, SettingDefinitionGroup } from "obsidian";
import { labelFor } from "../../../shared/i18n/labels";
import { t } from "../../../shared/i18n";
import { DEFAULT_SETTINGS } from "../domain/defaults";
import type { StatusName } from "../domain/model";
import { isString } from "./controls";
import type { RowContext } from "./rowContext";

type TypeName = keyof typeof DEFAULT_SETTINGS.typeColors;

// Fixed names in their shipped order; only the colour is a setting.
const STATUSES = Object.keys(DEFAULT_SETTINGS.statusColors).filter((k): k is StatusName => k in DEFAULT_SETTINGS.statusColors);
const TYPES = Object.keys(DEFAULT_SETTINGS.typeColors).filter((k): k is TypeName => k in DEFAULT_SETTINGS.typeColors);

/** One colour per fixed status (R10): no rename, no delete. */
export function statusColorsGroup(ctx: RowContext): SettingDefinitionGroup {
    const row = (status: StatusName): SettingDefinitionControl => ({
        name: labelFor("status", status),
        control: {
            type: "color",
            key: ctx.controls.bind(`statusColors.${status}`, {
                is: isString,
                get: (s) => s.statusColors[status],
                set: (s, v) => { s.statusColors[status] = v; },
            }),
        },
    });
    return { type: "group", heading: t("settings.heading.statusColors"), items: STATUSES.map(row) };
}

/** One colour per fixed type (R11): no add, rename or delete. */
export function typeColorsGroup(ctx: RowContext): SettingDefinitionGroup {
    const row = (type: TypeName): SettingDefinitionControl => ({
        name: labelFor("type", type),
        control: {
            type: "color",
            key: ctx.controls.bind(`typeColors.${type}`, {
                is: isString,
                get: (s) => s.typeColors[type],
                set: (s, v) => { s.typeColors[type] = v; },
            }),
        },
    });
    return { type: "group", heading: t("settings.heading.typeColors"), items: TYPES.map(row) };
}
