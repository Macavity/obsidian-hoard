import type { SettingDefinitionGroup, SettingDefinitionRender } from "obsidian";
import { SOURCE_KINDS, type SourceKind } from "../../../shared/api/comicTypes";
import { t } from "../../../shared/i18n";
import type { RowContext } from "./rowContext";

/** One text field per source kind; the trimmed text is saved once typing rests, '' meaning no category. */
function kindRow(ctx: RowContext, kind: SourceKind): SettingDefinitionRender {
    return {
        name: kind,
        render: (setting) => {
            setting.addText((text) =>
                text
                    .setPlaceholder(t("settings.kindCategories.none"))
                    .setValue(ctx.settings.get().sourceKindCategories[kind])
                    .onChange((v) => {
                        void ctx.save((s) => { s.sourceKindCategories[kind] = v.trim(); }, { debounce: true });
                    }),
            );
        },
    };
}

/** The category a comic added from a source starts with, per source kind. */
export function kindCategoriesGroup(ctx: RowContext): SettingDefinitionGroup {
    return {
        type: "group",
        heading: t("settings.heading.kindCategories"),
        items: [{ name: t("settings.kindCategories.name"), desc: t("settings.kindCategories.desc") }, ...SOURCE_KINDS.map((kind) => kindRow(ctx, kind))],
    };
}
