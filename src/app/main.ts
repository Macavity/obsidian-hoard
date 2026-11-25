import { Plugin, getLanguage } from "obsidian";
import { setLanguage } from "../shared/i18n";
import { type Composition, compose } from "./wiring/compose";

export default class HoardPlugin extends Plugin {
    private composition: Composition | null = null;

    override onload(): void {
        // First, so everything registered with text below already sees the host language.
        setLanguage(getLanguage());
        this.composition = compose(this);
    }

    override onunload(): void {
        // Obsidian cannot await unload: the pending writes are started here and finish on their own.
        this.composition?.unload().catch((error: unknown) => console.error("[Hoard] could not save on unload", error));
    }
}
