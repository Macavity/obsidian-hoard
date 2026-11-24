import { Plugin } from "obsidian";
import { compose } from "./wiring/compose";

export default class HoardPlugin extends Plugin {
	override onload(): void {
		compose(this);
	}

	override onunload(): void {}
}
