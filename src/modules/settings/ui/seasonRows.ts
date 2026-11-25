import { Notice, type SettingDefinitionList } from "obsidian";
import { t } from "../../../shared/i18n";
import { isString } from "./controls";
import { NEW_ITEM_COLOR } from "./priorityRows";
import type { RowContext } from "./rowContext";

/** The season palette in order: recolour, append, remove; at least one colour stays (R13). */
export function seasonPaletteList(ctx: RowContext): SettingDefinitionList {
    return {
        type: "list",
        heading: t("settings.heading.seasonColors"),
        items: ctx.settings.get().seasonPalette.map((_, i) => ({
            name: t("settings.season.name", { number: i + 1 }),
            control: {
                type: "color",
                key: ctx.controls.bind(`seasonPalette.${i}`, {
                    is: isString,
                    get: (s) => s.seasonPalette[i],
                    set: (s, v) => { if (i < s.seasonPalette.length) s.seasonPalette[i] = v; },
                }),
            },
        })),
        onDelete: (index) => {
            if (ctx.settings.get().seasonPalette.length <= 1) {
                new Notice(t("settings.season.keepOne"));
                return;
            }
            void ctx.save((s) => { s.seasonPalette.splice(index, 1); }).then(() => ctx.refresh());
        },
        addItem: {
            name: t("settings.season.add"),
            action: () => {
                void ctx.save((s) => { s.seasonPalette.push(NEW_ITEM_COLOR); }).then(() => ctx.refresh());
            },
        },
    };
}
