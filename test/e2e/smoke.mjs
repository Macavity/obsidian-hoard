// Integration smoke against the registered test vault: deploys the current build, runs the e2e steps, resets the vault.
// Obsidian must be running with hoard-test-vault open (`pnpm vault:open` once). Option: --only <step>.
import { ensureVault, pnpm, warnIfHidden } from "../../scripts/lib/cli.mjs";
import { closeModals } from "./ui.mjs";
import { parseArgs, runSteps } from "./runner.mjs";
import { addLinkStep } from "./steps/addLink.mjs";
import { addManualStep } from "./steps/addManual.mjs";
import { addSearchStep } from "./steps/addSearch.mjs";
import { agentSkillsStep } from "./steps/agentSkills.mjs";
import { collectionStep } from "./steps/collection.mjs";
import { comicsAddManualStep } from "./steps/comicsAddManual.mjs";
import { comicsAddSearchStep } from "./steps/comicsAddSearch.mjs";
import { comicsChaptersStep } from "./steps/comicsChapters.mjs";
import { comicsEditStep } from "./steps/comicsEdit.mjs";
import { comicsMultiSelectStep } from "./steps/comicsMultiSelect.mjs";
import { comicsSearchStep } from "./steps/comicsSearch.mjs";
import { comicsTabStep } from "./steps/comicsTab.mjs";
import { comicsVolumesStep } from "./steps/comicsVolumes.mjs";
import { creditClickStep } from "./steps/creditClick.mjs";
import { creditsManualStep } from "./steps/creditsManual.mjs";
import { detailEditStep } from "./steps/detailEdit.mjs";
import { favoriteStep } from "./steps/favorite.mjs";
import { filterStep } from "./steps/filter.mjs";
import { gridStep } from "./steps/grid.mjs";
import { listViewStep } from "./steps/listView.mjs";
import { loadStep } from "./steps/load.mjs";
import { multiSelectStep } from "./steps/multiSelect.mjs";
import { rewriteAllStep } from "./steps/rewriteAll.mjs";
import { searchStep } from "./steps/search.mjs";
import { settingsToggleStep } from "./steps/settingsToggle.mjs";
import { shelvesStep } from "./steps/shelves.mjs";
import { sortingStep } from "./steps/sorting.mjs";
import { sourcesDetailStep } from "./steps/sourcesDetail.mjs";
import { sourcesEditStep } from "./steps/sourcesEdit.mjs";
import { sourcesSettingsStep } from "./steps/sourcesSettings.mjs";
import { statusEpisodeStep } from "./steps/statusEpisode.mjs";

const cleanup = async () => {
    await closeModals();
};

const opts = parseArgs(process.argv.slice(2));
let failures = [];
try {
    ensureVault();
    warnIfHidden();
    pnpm("vault:link-test"); // first: the reset seeds the folder the link points to
    pnpm("vault:reset");
    pnpm("build");
    pnpm("reload");
    const steps = [
        loadStep,
        settingsToggleStep,
        gridStep,
        detailEditStep,
        statusEpisodeStep,
        addManualStep,
        addSearchStep,
        addLinkStep,
        sourcesDetailStep,
        creditsManualStep,
        sourcesEditStep,
        collectionStep,
        sourcesSettingsStep,
        shelvesStep,
        searchStep,
        filterStep,
        sortingStep,
        listViewStep,
        creditClickStep,
        multiSelectStep,
        favoriteStep,
        rewriteAllStep,
        comicsTabStep,
        comicsAddManualStep,
        comicsChaptersStep,
        comicsVolumesStep,
        comicsEditStep,
        comicsSearchStep,
        comicsMultiSelectStep,
        comicsAddSearchStep,
        agentSkillsStep,
    ];
    failures = await runSteps(steps, { ...opts, cleanup });
} catch (e) {
    failures.push(`smoke: ${e instanceof Error ? e.message : String(e)}`);
} finally {
    try {
        pnpm("vault:reset");
    } catch (e) {
        failures.push(`smoke: final reset failed: ${e instanceof Error ? e.message : String(e)}`);
    }
}
if (failures.length > 0) {
    console.error(`smoke failed:\n${failures.map((f) => `  - ${f}`).join("\n")}`);
    process.exit(1);
}
console.log("smoke ok");
