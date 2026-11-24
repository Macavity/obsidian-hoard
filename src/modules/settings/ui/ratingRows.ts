import type { SettingDefinitionGroup, SettingDefinitionRender } from "obsidian";
import { t } from "../../../shared/i18n";
import type { RowContext } from "./rowContext";

/** One tier: its label (an empty one is dropped and the stored label shown again) and its colour (R12). */
function tierRow(ctx: RowContext, index: number): SettingDefinitionRender {
    const stored = (): { label: string; color: string } => ctx.settings.get().ratingTiers[index] ?? { label: "", color: "" };
    return {
        name: t("settings.rating.tier", { count: index + 1 }),
        render: (setting) => {
            setting.addText((text) => {
                text.setValue(stored().label).onChange((v) => {
                    const label = v.trim();
                    if (label === "") return;
                    void ctx.save((s) => {
                        const tier = s.ratingTiers[index];
                        if (tier) tier.label = label;
                    }, { debounce: true });
                });
                text.inputEl.addEventListener("blur", () => {
                    if (text.getValue().trim() === "") text.setValue(stored().label);
                });
            });
            setting.addColorPicker((picker) => picker.setValue(stored().color).onChange((v) => {
                void ctx.save((s) => {
                    const tier = s.ratingTiers[index];
                    if (tier) tier.color = v;
                });
            }));
        },
    };
}

/** Always the five tiers, one per star. */
export function ratingTiersGroup(ctx: RowContext): SettingDefinitionGroup {
    return {
        type: "group",
        heading: t("settings.heading.ratingTiers"),
        items: ctx.settings.get().ratingTiers.map((_, i) => tierRow(ctx, i)),
    };
}
