import { Notice, type Setting, type SettingDefinitionGroup, type SettingDefinitionRender } from "obsidian";
import { TENRAI_BASE, resolveTenraiEndpoint } from "../../../shared/api/tenraiApi";
import { type TranslationKey, t } from "../../../shared/i18n";
import { storedTenraiEndpoint } from "../domain/validate";
import type { RowContext } from "./rowContext";

export type TestedSource = "tmdb" | "omdb" | "tenrai" | "comicvine";
/** The keys the device keeps in its secret storage. */
export type KeyName = "tmdbKey" | "omdbKey" | "tenraiKey" | "comicVineKey";
export type SourceTestResult = { ok: true } | { ok: false; text: string };

/** What the sources group needs from the app; the settings module imports no other module. */
export interface SourcesActions {
    /** The key this device holds; '' when none. */
    key(name: KeyName): string;
    /** Stores a key in the device's secret storage; false when the device would not keep it (it then lasts for the session). */
    setKey(name: KeyName, value: string): Promise<boolean>;
    /** Asks the source with the stored key; never rejects. */
    test(source: TestedSource): Promise<SourceTestResult>;
    refreshAll(): void;
}

type Tone = "" | "pending" | "ok" | "warn" | "error";
type Show = (text: string, tone?: Tone) => void;

/** Quiet period before a typed key is stored. */
const KEY_SAVE_DELAY_MS = 500;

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

/** A masked key field; the trimmed key is stored once typing rests, before a test and when the row is torn down. */
function keyField(setting: Setting, actions: SourcesActions, name: KeyName, onEdit: (value: string) => void): () => Promise<void> {
    let pending: string | null = null;
    let timer = 0;
    let warned = false;
    const logged = (e: unknown): void => console.error("[Hoard] could not store the key", e);
    const store = async (): Promise<void> => {
        window.clearTimeout(timer);
        if (pending === null) return;
        const value = pending;
        pending = null;
        if (!(await actions.setKey(name, value)) && !warned) {
            warned = true;
            new Notice(t("settings.sources.notStored"));
        }
    };
    setting.addText((text) => {
        Object.assign(text.inputEl, { type: "password", autocomplete: "off", spellcheck: false });
        text.setValue(actions.key(name)).onChange((v) => {
            pending = v.trim();
            onEdit(pending);
            window.clearTimeout(timer);
            timer = window.setTimeout(() => void store().catch(logged), KEY_SAVE_DELAY_MS);
        });
    });
    return store;
}

/**
 * A "Test" button: runs only on click and shows the outcome, unless an edit since the click made it stale.
 * Returns the function that marks the shown outcome stale.
 */
function testButton(setting: Setting, show: Show, run: () => Promise<SourceTestResult>): () => void {
    let round = 0;
    setting.addButton((button) => button.setButtonText(t("settings.sources.test")).onClick(async () => {
        const mine = ++round;
        button.setDisabled(true);
        show(t("settings.sources.status.checking"), "pending");
        try {
            const result = await run();
            if (mine !== round) return;
            if (result.ok) show(t("settings.sources.status.working"), "ok");
            else show(result.text, "error");
        } finally {
            button.setDisabled(false);
        }
    }));
    return () => { round++; };
}

interface KeyRow {
    name: string;
    desc: TranslationKey;
    secret: KeyName;
    source: TestedSource;
    /** The status before a test, from the typed key. */
    idle(key: string): string;
}

const keyStatus = (key: string): string => t(key ? "settings.sources.status.keySet" : "settings.sources.status.noKey");

/** A key with its explanation, the Test button and the status. `stale` receives the reset of the shown status. */
function keyRow(actions: SourcesActions, row: KeyRow, stale?: (reset: () => void) => void): SettingDefinitionRender {
    return {
        name: row.name,
        render: (setting) => {
            const show = statusLine(setting, t(row.desc));
            let drop = (): void => undefined;
            const reset = (key: string): void => {
                drop();
                show(row.idle(key));
            };
            const store = keyField(setting, actions, row.secret, reset);
            drop = testButton(setting, show, async () => {
                await store();
                return actions.test(row.source);
            });
            reset(actions.key(row.secret));
            stale?.(() => reset(""));
            return () => void store().catch((e: unknown) => console.error("[Hoard] could not store the key", e));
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
 * Keys, Cinemeta, the Tenrai endpoint, the comic sources and the refresh of every title. A test runs only on click
 * and is not kept.
 */
export function sourcesGroup(ctx: RowContext, actions: SourcesActions): SettingDefinitionGroup {
    let tenraiStale = (): void => undefined;
    return {
        type: "group",
        heading: t("settings.heading.sources"),
        items: [
            keyRow(actions, { name: "TMDB", desc: "settings.sources.tmdb", secret: "tmdbKey", source: "tmdb", idle: keyStatus }),
            keyRow(actions, { name: "OMDb", desc: "settings.sources.omdb", secret: "omdbKey", source: "omdb", idle: keyStatus }),
            { name: "Cinemeta", desc: t("settings.sources.cinemeta") },
            endpointRow(ctx, () => tenraiStale()),
            keyRow(
                actions,
                { name: t("settings.sources.tenraiKey"), desc: "settings.sources.tenraiKeyDesc", secret: "tenraiKey", source: "tenrai", idle: () => t("settings.sources.status.notTested") },
                (reset) => { tenraiStale = reset; },
            ),
            keyRow(actions, { name: "Comic Vine", desc: "settings.sources.comicVine", secret: "comicVineKey", source: "comicvine", idle: keyStatus }),
            { name: "Wikidata", desc: t("settings.sources.wikidata") },
            refreshAllRow(actions),
        ],
    };
}
