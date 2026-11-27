import type { SettingDefinitionGroup, SettingDefinitionRender } from "obsidian";
import { type TranslationKey, t } from "../../../shared/i18n";
import type { RowContext } from "./rowContext";

/** A section: a title and its lines, each line a translation key. */
interface Section {
    title: TranslationKey;
    lines: TranslationKey[];
}

const SECTIONS: Section[] = [
    {
        title: "settings.quickInfo.watchlist.title",
        lines: [
            "settings.quickInfo.watchlist.season.heading",
            "settings.quickInfo.watchlist.season.s1",
            "settings.quickInfo.watchlist.season.s2",
            "settings.quickInfo.watchlist.season.s3",
            "settings.quickInfo.watchlist.season.s4",
        ],
    },
    {
        title: "settings.quickInfo.comics.title",
        lines: [
            "settings.quickInfo.comics.l1",
            "settings.quickInfo.comics.l2",
            "settings.quickInfo.comics.l3",
            "settings.quickInfo.comics.l4",
            "settings.quickInfo.comics.l5",
        ],
    },
    {
        title: "settings.quickInfo.sources.title",
        lines: [
            "settings.quickInfo.sources.l1",
            "settings.quickInfo.sources.l2",
            "settings.quickInfo.sources.l3",
            "settings.quickInfo.sources.l4",
            "settings.quickInfo.sources.l5",
            "settings.quickInfo.sources.l6",
            "settings.quickInfo.sources.l7",
            "settings.quickInfo.sources.l8",
            "settings.quickInfo.sources.l9",
        ],
    },
];

/** One collapsed `<details>` in the row; the host's row chrome is replaced by it. */
function sectionRow(section: Section): SettingDefinitionRender {
    const title = t(section.title);
    return {
        name: title,
        render: (setting) => {
            setting.settingEl.empty();
            const details = setting.settingEl.createEl("details");
            details.createEl("summary", { text: title });
            for (const line of section.lines) details.createEl("p", { text: t(line) });
        },
    };
}

/** The last page of the settings: how to add a season by hand, chapters or volumes and which source serves what, in three collapsed sections. */
export function quickInfoGroup(_ctx: RowContext): SettingDefinitionGroup {
    return {
        type: "group",
        heading: t("settings.heading.quickInfo"),
        items: SECTIONS.map(sectionRow),
    };
}
