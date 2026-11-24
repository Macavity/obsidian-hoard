import type { SettingDefinitionGroup, SettingDefinitionRender } from "obsidian";
import { cardSizeToMinWidth } from "../../../design-system/CardGrid";
import { type DateFormat, formatDate } from "../../../shared/domain/date";
import { type TranslationKey, t } from "../../../shared/i18n";
import { CARD_SIZE_MAX, CARD_SIZE_MIN } from "../domain/defaults";
import type { CardTextStyle } from "../domain/model";
import { isOneOf } from "./controls";
import { type RowContext, toggleRow } from "./rowContext";

const DATE_FORMATS: readonly DateFormat[] = ["european", "american", "iso"];
const TEXT_STYLES: readonly CardTextStyle[] = ["under", "inside"];
/** Day after month 12, so every format shows its order unambiguously. */
const EXAMPLE_DATE = "2026-12-31";
/** Label of each card size step, from CARD_SIZE_MIN up. */
const STEP_LABELS: readonly TranslationKey[] = [
    "settings.cardSize.smallest", "settings.cardSize.smaller", "settings.cardSize.small", "settings.cardSize.default",
    "settings.cardSize.large", "settings.cardSize.larger", "settings.cardSize.largest",
];

/** "Default · 160 px": the step and the minimum card width it gives. */
function stepText(step: number): string {
    const label = STEP_LABELS[step - CARD_SIZE_MIN] ?? "settings.cardSize.default";
    return t("settings.cardSize.value", { label: t(label), px: cardSizeToMinWidth(step) });
}

/** A card size slider; the value applies at once and is saved once the slider rests (R15). */
function cardSizeRow(ctx: RowContext, key: "cardSize" | "cardSizePhone", name: string): SettingDefinitionRender {
    return {
        name,
        render: (setting) => {
            const current = ctx.settings.get()[key];
            setting.setDesc(stepText(current));
            setting.addSlider((slider) => slider
                .setLimits(CARD_SIZE_MIN, CARD_SIZE_MAX, 1)
                .setValue(current)
                .onChange((v) => {
                    setting.setDesc(stepText(v));
                    void ctx.save((s) => { s[key] = v; }, { debounce: true });
                }));
        },
    };
}

function dateFormatOptions(): Record<DateFormat, string> {
    const date = (f: DateFormat): string => formatDate(EXAMPLE_DATE, f);
    return {
        european: t("settings.dateFormat.european", { date: date("european") }),
        american: t("settings.dateFormat.american", { date: date("american") }),
        iso: t("settings.dateFormat.iso", { date: date("iso") }),
    };
}

/** Date format, card size, card text and type badges (R14–R16). */
export function displayGroup(ctx: RowContext): SettingDefinitionGroup {
    const dateFormat = ctx.controls.bind("dateFormat", {
        is: isOneOf(DATE_FORMATS),
        get: (s) => s.dateFormat,
        set: (s, v) => { s.dateFormat = v; },
    });
    const textStyle = ctx.controls.bind("cardTextStyle", {
        is: isOneOf(TEXT_STYLES),
        get: (s) => s.cardTextStyle,
        set: (s, v) => { s.cardTextStyle = v; },
    });
    return {
        type: "group",
        heading: t("settings.heading.display"),
        items: [
            { name: t("settings.dateFormat.name"), desc: t("settings.dateFormat.desc"), control: { type: "dropdown", key: dateFormat, options: dateFormatOptions() } },
            cardSizeRow(ctx, "cardSize", t("settings.cardSize.desktop")),
            cardSizeRow(ctx, "cardSizePhone", t("settings.cardSize.phone")),
            {
                name: t("settings.cardText.name"),
                desc: t("settings.cardText.desc"),
                control: { type: "dropdown", key: textStyle, options: { under: t("settings.cardText.under"), inside: t("settings.cardText.inside") } },
            },
            toggleRow(ctx, "coloredTypeBadges", t("settings.coloredBadges.name"), t("settings.coloredBadges.desc")),
        ],
    };
}
