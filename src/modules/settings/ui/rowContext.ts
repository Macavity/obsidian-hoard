import type { SettingDefinitionControl } from "obsidian";
import type { HoardSettings } from "../domain/model";
import type { SettingsRead } from "../services/SettingsService";
import { type ControlBindings, type Mutate, isBoolean } from "./controls";

/** What a row builder needs from the settings tab. */
export interface RowContext {
    settings: SettingsRead;
    controls: ControlBindings;
    /** Applies and saves a change; a failed save is logged, never shown. */
    save(mutate: Mutate, opts?: { debounce?: boolean }): Promise<void>;
    /** Renders the tab again after rows were added or removed. */
    refresh(): void;
}

export type BooleanKey = { [K in keyof HoardSettings]: HoardSettings[K] extends boolean ? K : never }[keyof HoardSettings];

/** A switch for one boolean setting. */
export function toggleRow(ctx: RowContext, key: BooleanKey, name: string, desc: string): SettingDefinitionControl {
    const bound = ctx.controls.bind(key, { is: isBoolean, get: (s) => s[key], set: (s, v) => { s[key] = v; } });
    return { name, desc, control: { type: "toggle", key: bound } };
}
