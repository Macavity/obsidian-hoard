// The platform chips of a form and the platform pills of a detail view, shared by every module that tracks platforms.
// Names are stored as the catalog spells them and shown through `labelFor`.

import { NEUTRAL_COLOR } from "../shared/domain/color";
import { t } from "../shared/i18n";
import { labelFor } from "../shared/i18n/labels";
import { chipsField } from "./ChipsInput";

export interface ConfiguredPlatform {
    name: string;
    color: string;
}

const colorFor = (platforms: readonly ConfiguredPlatform[], name: string): string =>
    platforms.find((p) => p.name.toLowerCase() === name.toLowerCase())?.color ?? NEUTRAL_COLOR;

/** The Platform chips: only the configured platforms (plus the entry's current values) can be picked, shown translated and in their colour. */
export function platformField(form: HTMLElement, opts: { values: readonly string[]; platforms: readonly ConfiguredPlatform[]; onChange: (values: string[]) => void }): void {
    const suggestions = (): string[] => {
        const seen = new Set<string>();
        return [...opts.platforms.map((p) => p.name), ...opts.values].filter((name) => {
            const key = name.toLowerCase();
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
    };
    chipsField(form, {
        label: t("form.platform"),
        values: opts.values,
        suggestions,
        restrict: true,
        labelOf: (value) => labelFor("platform", value),
        colorOf: (value) => colorFor(opts.platforms, value),
        placeholder: opts.platforms.length === 0 ? t("form.platformEmptyHint") : undefined,
        onChange: opts.onChange,
    });
}

/** The badge-tail pills for an entry's platforms: translated label, configured colour (ignoring case) or neutral. */
export function platformPills(names: readonly string[], platforms: readonly ConfiguredPlatform[]): { label: string; color: string }[] {
    return names.map((name) => ({ label: labelFor("platform", name), color: colorFor(platforms, name) }));
}
