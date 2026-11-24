import { Plugin, getLanguage } from "obsidian";
import { setLanguage } from "../shared/i18n";
import { compose } from "./wiring/compose";

export default class HoardPlugin extends Plugin {
    override onload(): void {
        // First, so everything registered with text below already sees the host language.
        setLanguage(getLanguage());
        compose(this);
    }

    override onunload(): void {
        // Obsidian releases everything registered through this.register*(); explicit cleanup goes here.
    }
}
