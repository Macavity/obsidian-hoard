import type { SecretComponent, Setting, SettingDefinitionGroup, SettingDefinitionRender } from "obsidian";
import { TENRAI_BASE, resolveTenraiEndpoint } from "../../../shared/api/tenraiApi";
import { type TranslationKey, t } from "../../../shared/i18n";
import { storedTenraiEndpoint } from "../domain/validate";
import type { RowContext } from "./rowContext";

export type TestedSource = "tmdb" | "omdb" | "tenrai" | "comicvine";
/** The keys the device reads from its secret storage. */
export type KeyName = "tmdbKey" | "omdbKey" | "tenraiKey" | "comicVineKey";
/** Which secret a key is read from, whether the user picked it, and whether this device holds a value for it. */
export interface SecretState {
    name: string;
    custom: boolean;
    found: boolean;
}
export type SourceTestResult = { ok: true } | { ok: false; text: string };

/** What the sources group needs from the app; the settings module imports no other module. */
export interface SourcesActions {
    /** The secret a key is read from on this device; never its value. */
    secret(name: KeyName): SecretState;
    /** Keeps the picked secret name on this device; null unlinks the key, the default name drops what was stored. */
    setSecret(name: KeyName, secretName: string | null): Promise<void>;
    /** The sources rows close: a secret created or changed meanwhile is picked up. */
    closed(): void;
    /** Asks the source with the key in use; never rejects. */
    test(source: TestedSource): Promise<SourceTestResult>;
    refreshAll(): void;
}

/** Builds Obsidian's secret picker in a row's control element; the tab owns the app it needs. */
export type SecretPicker = (el: HTMLElement) => SecretComponent;

type Tone = "" | "pending" | "ok" | "warn" | "error";
type Show = (text: string, tone?: Tone) => void;

/** A status line under the row's description; a problem reads in the host's warning colour. */
function statusLine(setting: Setting, desc: string): Show {
    setting.setDesc(desc);
    const el = setting.descEl.createDiv({ cls: "hoard-source-status" });
    return (text, tone = "") => {
        el.textContent = text;
        el.dataset.tone = tone;
        el.classList.toggle("mod-warning", tone === "error" || tone === "warn");
    };
}

interface TestButton {
    /** Marks the shown outcome stale: a running test no longer reports. */
    drop(): void;
    /** Applies `enabled` again, e.g. after another secret was picked. */
    sync(): void;
}

/** A "Test" button: runs only on click and shows the outcome, unless a change since the click made it stale. */
function testButton(setting: Setting, show: Show, enabled: () => boolean, run: () => Promise<SourceTestResult>): TestButton {
    let round = 0;
    let sync = (): void => undefined;
    setting.addButton((button) => {
        sync = () => void button.setDisabled(!enabled());
        button.setButtonText(t("settings.sources.test")).onClick(async () => {
            const mine = ++round;
            button.setDisabled(true);
            show(t("settings.sources.status.checking"), "pending");
            try {
                const result = await run();
                if (mine !== round) return;
                if (result.ok) show(t("settings.sources.status.working"), "ok");
                else show(result.text, "error");
            } finally {
                sync();
            }
        });
    });
    return { drop: () => void round++, sync: () => sync() };
}

interface KeyRow {
    name: string;
    desc: TranslationKey;
    secret: KeyName;
    source: TestedSource;
    /** The source answers without a key, so its test never waits for one. */
    keyless?: boolean;
}

/** The status before a test. The picker never shows which secret it holds, so a picked one is named here. */
function idleStatus(row: KeyRow, state: SecretState): [string, Tone] {
    if (state.custom && state.name && !state.found) return [t("settings.sources.status.secretMissing", { name: state.name }), "warn"];
    if (!state.found && !row.keyless) return [t("settings.sources.status.noKey"), ""];
    const idle = t(row.keyless ? "settings.sources.status.notTested" : "settings.sources.status.keySet");
    return [state.custom && state.found ? `${idle} · ${state.name}` : idle, ""];
}

/**
 * A key with its explanation, Obsidian's secret picker, the Test button and the status. Picking a secret stores its
 * name and sends no request. `stale` receives the reset of the shown status.
 */
function keyRow(picker: SecretPicker, actions: SourcesActions, row: KeyRow, stale?: (reset: () => void) => void): SettingDefinitionRender {
    return {
        name: row.name,
        render: (setting) => {
            const show = statusLine(setting, t(row.desc));
            const state = (): SecretState => actions.secret(row.secret);
            // Obsidian hands over null when the link is cleared, though its typings promise a string.
            setting.addComponent((el) => picker(el).setValue(state().name).onChange((name: string | null) => {
                // a name that could not be stored is still in use until Obsidian closes, so the row shows it either way
                actions.setSecret(row.secret, name).catch((e: unknown) => console.error("[Hoard] could not keep the picked secret", e)).then(reset, reset);
            }));
            const test = testButton(setting, show, () => row.keyless === true || state().found, () => actions.test(row.source));
            const reset = (): void => {
                test.drop();
                show(...idleStatus(row, state()));
                test.sync();
            };
            reset();
            stale?.(reset);
            return () => actions.closed();
        },
    };
}

function endpointStatus(typed: string): [string, Tone] {
    const ep = resolveTenraiEndpoint(typed, "");
    if (!ep.valid) return [t("settings.sources.status.invalidEndpoint"), "warn"];
    return [t(ep.custom ? "settings.sources.status.customEndpoint" : "settings.sources.status.defaultEndpoint"), "ok"];
}

/** The Tenrai endpoint (synced; empty = Tenrai). An unusable address is shown as such and stored as empty. */
function endpointRow(ctx: RowContext, onEdit: () => void): SettingDefinitionRender {
    return {
        name: t("settings.sources.tenraiEndpoint.name"),
        render: (setting) => {
            const show = statusLine(setting, t("settings.sources.tenraiEndpoint.desc"));
            const current = ctx.settings.get().tenraiEndpoint;
            show(...endpointStatus(current));
            setting.addText((text) => text.setPlaceholder(TENRAI_BASE).setValue(current).onChange((v) => {
                show(...endpointStatus(v));
                onEdit();
                void ctx.save((s) => { s.tenraiEndpoint = storedTenraiEndpoint(v); }, { debounce: true });
            }));
        },
    };
}

function refreshAllRow(actions: SourcesActions): SettingDefinitionRender {
    return {
        name: t("settings.sources.refreshAll.name"),
        render: (setting) => {
            setting.setDesc(t("settings.sources.refreshAll.desc"));
            setting.addButton((button) => button.setButtonText(t("settings.sources.refreshAll.button")).onClick(() => actions.refreshAll()));
        },
    };
}

/**
 * Secrets for the keys, Cinemeta, the Tenrai endpoint, the comic sources and the refresh of every title. A test runs only on click
 * and is not kept.
 */
export function sourcesGroup(ctx: RowContext, picker: SecretPicker, actions: SourcesActions): SettingDefinitionGroup {
    let tenraiStale = (): void => undefined;
    return {
        type: "group",
        heading: t("settings.heading.sources"),
        items: [
            keyRow(picker, actions, { name: "TMDB", desc: "settings.sources.tmdb", secret: "tmdbKey", source: "tmdb" }),
            keyRow(picker, actions, { name: "OMDb", desc: "settings.sources.omdb", secret: "omdbKey", source: "omdb" }),
            { name: "Cinemeta", desc: t("settings.sources.cinemeta") },
            endpointRow(ctx, () => tenraiStale()),
            keyRow(
                picker,
                actions,
                { name: t("settings.sources.tenraiKey"), desc: "settings.sources.tenraiKeyDesc", secret: "tenraiKey", source: "tenrai", keyless: true },
                (reset) => { tenraiStale = reset; },
            ),
            keyRow(picker, actions, { name: "Comic Vine", desc: "settings.sources.comicVine", secret: "comicVineKey", source: "comicvine" }),
            { name: "Wikidata", desc: t("settings.sources.wikidata") },
            refreshAllRow(actions),
        ],
    };
}
