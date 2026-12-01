import type { EventRef, Plugin, Vault } from "obsidian";
import type { SkillInstall } from "../../modules/agent-skills/services/skillInstallAction";
import { SHARED_SETTING_KEYS } from "../../modules/settings/domain/defaults";
import { SettingsService } from "../../modules/settings/services/SettingsService";
import type { AgentActions } from "../../modules/settings/ui/agentRows";
import type { MaintenanceActions } from "../../modules/settings/ui/maintenanceRows";
import type { RootActions } from "../../modules/settings/ui/rootRow";
import { HoardSettingsTab } from "../../modules/settings/ui/SettingsTab";
import type { SourcesActions } from "../../modules/settings/ui/sourceRows";
import { t } from "../../shared/i18n";
import { ChangeListeners } from "../../shared/services/changeListeners";
import { ensureFolder } from "../../shared/storage/noteWrite";
import { DEFAULT_SECRET_NAMES } from "../../shared/storage/SecretStore";
import { SharedConfigStore } from "../../shared/storage/SharedConfigStore";
import type { Notify, YamlIO } from "../../shared/storage/storageTypes";
import { DEFAULT_ROOT, TYPE_FOLDERS, VaultLayout, detectBase } from "../../shared/storage/VaultLayout";

/** What the rest of the app uses from the settings wiring. */
export interface SettingsWiring {
    settings: SettingsService;
    /** The base store; a module calls `ensureBase()` after its first own write to a note. */
    store: SharedConfigStore;
    /** The current layout; the root changes when a synced base is adopted. */
    layout: () => VaultLayout;
    /** Called after the root moved (base renamed, synced in or moved by the plugin): entries must be read again. */
    onRootChanged(cb: () => void): () => void;
    /** Finds the root again from the base files; resolves once the layout follows. */
    relocate: () => Promise<void>;
    /** Without a base: makes `root` the root and creates the base there. */
    createBaseAt: (root: string) => Promise<void>;
    /** The base exists but has no folder filter; the app shows a notice. */
    filterMissing: boolean;
    /** Saves a pending change and stops watching the base; call from `onunload`. */
    unload(): Promise<void>;
}

async function createFolders(vault: Vault, layout: VaultLayout): Promise<void> {
    await ensureFolder(vault, layout.root);
    for (const type of TYPE_FOLDERS) await ensureFolder(vault, layout.folderFor(type));
}

/**
 * Finds the root, loads the settings from its base and watches the base. Without a base, nothing is
 * created at start: the base is written on the first change, or a base that syncs in is adopted.
 */
export async function startSettings(vault: Vault, yaml: YamlIO, register: (ref: EventRef) => void, notify: Notify): Promise<SettingsWiring> {
    const found = await detectBase(vault);
    let layout = found === null ? new VaultLayout(DEFAULT_ROOT) : VaultLayout.fromBasePath(found);
    const store = new SharedConfigStore(vault, () => layout, yaml, SHARED_SETTING_KEYS, register, notify);
    const settings = new SettingsService(store);
    const rootChanged = new ChangeListeners();

    const creator = {
        create: async (): Promise<void> => {
            await ensureFolder(vault, layout.root);
            await store.createBase({ ...settings.get() });
        },
    };

    /**
     * Finds the base again; without a `hoard:` base the root stays and a `Hoard.base` is created there on the
     * next write.
     */
    const relocateNow = async (): Promise<void> => {
        const previous = layout;
        try {
            const base = await detectBase(vault);
            if (base === null) {
                layout = new VaultLayout(layout.root);
                store.deferBase(creator);
            } else layout = VaultLayout.fromBasePath(base);
            await settings.flush();
            await settings.load();
            if (base !== null) await store.ensureFilter();
            if (layout.root !== previous.root) rootChanged.emit();
        } catch (e) {
            layout = previous;
            console.error("[Hoard] could not follow the moved base", e);
        }
    };

    // a folder rename fires one event per file: one run at a time, and at most one more after it
    let running: Promise<void> | null = null;
    let again = false;
    const relocate = (): Promise<void> => {
        if (running) {
            again = true;
            return running;
        }
        running = (async () => {
            do {
                again = false;
                await relocateNow();
            } while (again);
            running = null;
        })();
        return running;
    };

    const createBaseAt = async (at: string): Promise<void> => {
        if (store.baseFile()) return;
        const previous = layout;
        layout = new VaultLayout(at);
        try {
            await store.ensureBase();
            // nothing deferred: no base was created
            if (!store.baseFile()) throw new Error("no base was created");
        } catch (e) {
            layout = previous;
            throw e;
        }
        if (layout.root !== previous.root) rootChanged.emit();
    };

    store.onRelocate(relocate);
    if (found === null) store.deferBase(creator);
    await settings.load();
    const filterMissing = found !== null && (await store.ensureFilter()) === "missing";
    if (settings.get().autoCreateFolders) await createFolders(vault, layout);
    store.start();

    return {
        settings,
        store,
        layout: () => layout,
        onRootChanged: (cb) => {
            rootChanged.add(cb);
            return () => rootChanged.remove(cb);
        },
        relocate,
        createBaseAt,
        filterMissing,
        unload: async () => {
            store.stop();
            await settings.flush();
        },
    };
}

/**
 * The sources actions of a wiring that may not exist yet: the settings tab is registered right after the settings
 * start, the sources are wired later. Until then the default secret names show as missing, a pick is dropped, a test fails and refreshing does nothing.
 */
export function lazySourcesActions(wired: () => SourcesActions | undefined): SourcesActions {
    return {
        secret: (name) => wired()?.secret(name) ?? { name: DEFAULT_SECRET_NAMES[name], custom: false, found: false },
        setSecret: (name, secretName) => wired()?.setSecret(name, secretName) ?? Promise.resolve(),
        closed: () => wired()?.closed(),
        test: (source) => wired()?.test(source) ?? Promise.resolve({ ok: false, text: t("notices.api.short.failed") }),
        refreshAll: () => wired()?.refreshAll(),
    };
}

/** The maintenance actions of a wiring that may not exist yet; until then a click does nothing. */
export function lazyMaintenanceActions(wired: () => MaintenanceActions | undefined): MaintenanceActions {
    return {
        fetchMissingTotals: () => wired()?.fetchMissingTotals(),
    };
}

/** The root actions of a wiring that may not exist yet: the current root shows, a move does nothing. */
export function lazyRootActions(wired: () => RootActions | undefined, layout: () => VaultLayout): RootActions {
    return {
        root: () => wired()?.root() ?? layout().root,
        move: (target) => wired()?.move(target) ?? Promise.resolve(),
    };
}

/** The agent actions of a wiring that may not exist yet; until then the skills read as missing and a click does nothing. */
export function lazyAgentActions(wired: () => AgentActions | undefined): AgentActions {
    return {
        installSkills: () => wired()?.installSkills() ?? Promise.resolve(),
        skillsStatus: () => wired()?.skillsStatus() ?? Promise.resolve("missing"),
    };
}

/** The settings module's view of the skill install. */
export function agentActions(skills: Pick<SkillInstall, "install" | "status">): AgentActions {
    return { installSkills: () => skills.install(), skillsStatus: () => skills.status() };
}

/** Registers the settings tab on the started settings and the wired actions; the host removes it on unload. */
export function registerSettingsTab(plugin: Plugin, wiring: Pick<SettingsWiring, "settings">, sources: SourcesActions, maintenance: MaintenanceActions, agents: AgentActions, root: RootActions): void {
    plugin.addSettingTab(new HoardSettingsTab(plugin.app, plugin, wiring.settings, sources, maintenance, agents, root));
}
