import { type App, type Plugin, PluginSettingTab, SecretComponent, type SettingDefinitionItem } from "obsidian";
import type { SettingsRead, SettingsWrite } from "../services/SettingsService";
import { FolderSuggest } from "../../../design-system/FolderSuggest";
import { type AgentActions, agentsGroup } from "./agentRows";
import { foldersGroup, progressGroup } from "./behaviourRows";
import { comicStatusColorsGroup, statusColorsGroup, typeColorsGroup } from "./colorRows";
import { ControlBindings, type Mutate } from "./controls";
import { displayGroup } from "./displayRows";
import { kindCategoriesGroup } from "./kindCategoryRows";
import { type MaintenanceActions, maintenanceGroup } from "./maintenanceRows";
import { platformGroups } from "./platformRows";
import { addPriorityGroup, prioritiesList } from "./priorityRows";
import { quickInfoGroup } from "./quickInfo";
import { ratingTiersGroup } from "./ratingRows";
import type { RootActions, FolderInput } from "./rootRow";
import type { RowContext } from "./rowContext";
import { seasonPaletteList } from "./seasonRows";
import { type SecretPicker, type SourcesActions, sourcesGroup } from "./sourceRows";

/**
 * The plugin's settings tab, declared through the host's setting definitions. Every control reads and writes
 * the synced settings; API keys go through `sources` into the device's secret storage; `maintenance` runs the
 * work on every note in the app; `agents` installs the agent skills.
 */
export class HoardSettingsTab extends PluginSettingTab {
    private controls = new ControlBindings();
    private readonly secretPicker: SecretPicker;
    private readonly folderInput: FolderInput;

    constructor(
        app: App,
        plugin: Plugin,
        private readonly settings: SettingsRead & SettingsWrite,
        private readonly sources: SourcesActions,
        private readonly maintenance: MaintenanceActions,
        private readonly agents: AgentActions,
        private readonly root: RootActions,
    ) {
        super(app, plugin);
        this.secretPicker = (el) => new SecretComponent(app, el);
        this.folderInput = (el) => { new FolderSuggest(app, el); };
    }

    override getSettingDefinitions(): SettingDefinitionItem[] {
        this.controls = new ControlBindings();
        const ctx: RowContext = {
            settings: this.settings,
            controls: this.controls,
            save: (mutate, opts) => this.save(mutate, opts?.debounce ?? false),
            refresh: () => this.update(),
        };
        return [
            progressGroup(ctx),
            displayGroup(ctx),
            statusColorsGroup(ctx),
            comicStatusColorsGroup(ctx),
            typeColorsGroup(ctx),
            prioritiesList(ctx),
            addPriorityGroup(ctx),
            ratingTiersGroup(ctx),
            seasonPaletteList(ctx),
            foldersGroup(ctx, this.root, this.folderInput),
            kindCategoriesGroup(ctx),
            ...platformGroups(ctx),
            sourcesGroup(ctx, this.secretPicker, this.sources),
            agentsGroup(ctx, this.agents),
            maintenanceGroup(ctx, this.maintenance),
            quickInfoGroup(ctx),
        ];
    }

    override getControlValue(key: string): unknown {
        return this.controls.read(key, this.settings.get());
    }

    override setControlValue(key: string, value: unknown): Promise<void> {
        const mutate = this.controls.mutation(key, value);
        return mutate ? this.save(mutate, false) : Promise.resolve();
    }

    /** A failed save (e.g. the base file could not be created) is retried with the next one; the user sees nothing. */
    private save(mutate: Mutate, debounce: boolean): Promise<void> {
        return this.settings.update(mutate, { debounce }).catch((e: unknown) => console.error("[Hoard] could not save settings", e));
    }
}
