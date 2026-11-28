import { Notice, type SettingDefinitionGroup, type SettingDefinitionList, type SettingDefinitionRender, type SettingGroupItem } from "obsidian";
import { t } from "../../../shared/i18n";
import { labelFor } from "../../../shared/i18n/labels";
import type { ColoredName } from "../domain/model";
import { READ_PLATFORM_CATALOG, WATCH_PLATFORM_CATALOG, addPlatform, hasPlatform, togglePlatform } from "../domain/platforms";
import { isString } from "./controls";
import { NEW_ITEM_COLOR } from "./priorityRows";
import type { RowContext } from "./rowContext";

type PlatformKey = "watchPlatforms" | "readPlatforms";

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** One colour row per active platform, in list order, so a row's index is its index in the setting. */
function colorRows(ctx: RowContext, key: PlatformKey): SettingGroupItem[] {
    return ctx.settings.get()[key].map((p) => ({
        name: labelFor("platform", p.name),
        control: {
            type: "color",
            key: ctx.controls.bind(`${key}.color.${p.name}`, {
                is: isString,
                get: (s) => s[key].find((x) => same(x.name, p.name))?.color,
                set: (s, v) => {
                    const own = s[key].find((x) => same(x.name, p.name));
                    if (own) own.color = v;
                },
            }),
        },
    }));
}

/** A switch per catalog platform: on adds it with its brand colour, off removes it; the colour list depends on it, so it refreshes. */
function catalogToggle(ctx: RowContext, key: PlatformKey, item: ColoredName): SettingDefinitionRender {
    return {
        name: labelFor("platform", item.name),
        desc: t("settings.platform.toggleDesc"),
        render: (setting) => {
            setting.addToggle((toggle) => toggle.setValue(hasPlatform(ctx.settings.get()[key], item.name)).onChange((on) => {
                void ctx.save((s) => { s[key] = togglePlatform(s[key], item, on); }).then(() => ctx.refresh());
            }));
        },
    };
}

/** Name field, colour and button that add an own platform; empty is ignored, a taken name rejected with a notice. */
function addRow(ctx: RowContext, key: PlatformKey, catalog: readonly ColoredName[]): SettingDefinitionRender {
    return {
        name: t("settings.platform.add"),
        desc: t("settings.platform.addDesc"),
        render: (setting) => {
            let name = "";
            let color = NEW_ITEM_COLOR;
            setting.addText((text) => text.setPlaceholder(t("settings.platform.placeholder")).onChange((v) => { name = v.trim(); }));
            setting.addColorPicker((picker) => picker.setValue(color).onChange((v) => { color = v; }));
            setting.addButton((button) => button.setButtonText(t("settings.platform.button")).setCta().onClick(() => {
                const added = addPlatform(ctx.settings.get()[key], name, color, catalog);
                if (added === "exists") new Notice(t("settings.platform.exists", { name }));
                if (typeof added === "string") return;
                void ctx.save((s) => { s[key] = added; }).then(() => ctx.refresh());
            }));
        },
    };
}

/** The active platforms with a colour each; deleting one removes it, a catalog one too (like its switch). */
function activeList(ctx: RowContext, key: PlatformKey, heading: string): SettingDefinitionList {
    return {
        type: "list",
        heading,
        items: colorRows(ctx, key),
        emptyState: t("settings.platform.empty"),
        onDelete: (index: number) => {
            const target = ctx.settings.get()[key][index];
            if (target === undefined) return;
            void ctx.save((s) => { s[key] = s[key].filter((p) => !same(p.name, target.name)); }).then(() => ctx.refresh());
        },
    };
}

/** The catalog switches and the add row. */
function offerGroup(ctx: RowContext, key: PlatformKey, catalog: readonly ColoredName[]): SettingDefinitionGroup {
    return { type: "group", items: [...catalog.map((item) => catalogToggle(ctx, key, item)), addRow(ctx, key, catalog)] };
}

/** The watch and the read platforms: per owner the active list, then the catalog switches and the add row. */
export function platformGroups(ctx: RowContext): (SettingDefinitionList | SettingDefinitionGroup)[] {
    return [
        activeList(ctx, "watchPlatforms", t("settings.heading.watchPlatforms")),
        offerGroup(ctx, "watchPlatforms", WATCH_PLATFORM_CATALOG),
        activeList(ctx, "readPlatforms", t("settings.heading.readPlatforms")),
        offerGroup(ctx, "readPlatforms", READ_PLATFORM_CATALOG),
    ];
}
