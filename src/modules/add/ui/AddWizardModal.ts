import { type App, Modal } from "obsidian";
import { renderResultCard } from "../../../design-system/ResultCard";
import { createSectionedResults, type SectionedResults } from "../../../design-system/SectionedResults";
import { t, type TranslationKey } from "../../../shared/i18n";
import { apiErrorMessage } from "../../../shared/i18n/apiErrorText";
import type { AddFormHandle, AddHit, AddKind, AddProvider, AddSearch, AddWizardOptions } from "../domain/provider";
import { orderKinds } from "../domain/sectionOrder";

const DEBOUNCE_MS = 600;

/** What a provider made of the query: its hit, or why a link it owns could not be resolved. */
type Resolution = { provider: AddProvider; hit: AddHit } | { message: string };

/** What the sections of one search have reported so far; the status line is written from it. */
interface SearchRun {
    outstanding: number;
    anyHit: boolean;
    anyError: boolean;
    notes: string[];
}

const kindLabelOne = (kind: AddKind): string => t(`add.wizard.kindOne.${kind}` satisfies TranslationKey);
const kindLabel = (kind: AddKind): string => t(`add.wizard.kind.${kind}` satisfies TranslationKey);

/**
 * The add dialog. Step 1 searches every kind at once into sections and offers an entry by hand per kind;
 * step 2 hands the chosen hit (or a blank entry) to the form of the provider that owns the kind.
 */
export class AddWizardModal extends Modal {
    private readonly owners = new Map<AddKind, AddProvider>();
    private readonly kinds: readonly AddKind[];
    private results: SectionedResults<AddHit> | null = null;
    private searchEl: HTMLElement | null = null;
    private inputEl: HTMLInputElement | null = null;
    private stepEl: HTMLElement | null = null;
    private statusEl: HTMLElement | null = null;
    /** True from a query that may be a link until its lookup answers; no search has started in that window. */
    private resolving = false;
    private form: AddFormHandle | null = null;
    private query = "";
    /** Bumped by every query and by close; an answer only counts while its number is current. */
    private generation = 0;
    private debounce: number | null = null;

    constructor(
        app: App,
        private readonly providers: readonly AddProvider[],
        private readonly opts: AddWizardOptions,
        private readonly isPhone: () => boolean,
    ) {
        super(app);
        for (const provider of providers) {
            for (const kind of provider.kinds) {
                if (!this.owners.has(kind)) this.owners.set(kind, provider);
            }
        }
        this.kinds = orderKinds(this.owners.keys(), opts.first);
    }

    override onOpen(): void {
        this.setTitle(t("add.wizard.title"));
        this.contentEl.addClass("hoard-add-wizard");
        const search = this.contentEl.createDiv({ cls: "hoard-add-wizard__search" });
        this.searchEl = search;
        this.mountQueryInput(search);
        const results = createSectionedResults<AddHit>({
            list: this.isPhone(),
            renderItem: (host, hit, select) => {
                const card = renderResultCard(host, {
                    thumbUrl: hit.thumbUrl,
                    title: hit.title,
                    meta: hit.meta,
                    marked: hit.inLibrary ? t("add.wizard.inLibrary") : undefined,
                    onSelect: () => select(card),
                });
                return card;
            },
            onSelect: (_key, hit) => this.openForm(hit.kind, hit),
        });
        results.mount(search);
        this.results = results;
        this.resetSections();
        this.statusEl = search.createDiv({ cls: "hoard-add-wizard__status" });
        this.setStatus(null);
        this.mountManualRow(search);
        if (this.opts.query) this.runQuery(this.opts.query);
    }

    override onClose(): void {
        this.generation++;
        this.clearDebounce();
        this.form?.destroy();
        this.form = null;
        this.results?.destroy();
        this.results = null;
        this.searchEl = null;
        this.inputEl = null;
        this.stepEl = null;
        this.statusEl = null;
        this.contentEl.empty();
    }

    private mountQueryInput(parent: HTMLElement): void {
        const input = parent.createEl("input", {
            cls: "hoard-add-wizard__query",
            attr: { type: "text", placeholder: t("add.wizard.placeholder") },
        });
        this.inputEl = input;
        input.value = this.opts.query ?? "";
        input.addEventListener("input", () => {
            this.clearDebounce();
            this.debounce = window.setTimeout(() => this.runQuery(input.value), DEBOUNCE_MS);
        });
        input.addEventListener("keydown", (e) => {
            if (e.key !== "Enter") return;
            this.clearDebounce();
            this.runQuery(input.value);
        });
        input.focus();
    }

    private mountManualRow(parent: HTMLElement): void {
        const row = parent.createDiv({ cls: "hoard-add-wizard__manual" });
        for (const kind of this.kinds) {
            const btn = row.createEl("button", { text: t("add.wizard.manualAs", { kind: kindLabelOne(kind) }), attr: { type: "button" } });
            btn.addEventListener("click", () => this.openForm(kind, null));
        }
    }

    /** The line under the results: what there is to know about them. Null hides it. */
    private setStatus(text: string | null): void {
        if (!this.statusEl) return;
        this.statusEl.setText(text ?? "");
        this.statusEl.toggleClass("is-hidden", text === null);
    }

    private resetSections(): void {
        this.results?.setSections(this.kinds.map((key) => ({ key, label: kindLabel(key) })));
    }

    private clearDebounce(): void {
        if (this.debounce !== null) window.clearTimeout(this.debounce);
        this.debounce = null;
    }

    private runQuery(raw: string): void {
        const results = this.results;
        if (!results) return;
        this.query = raw.trim();
        const gen = ++this.generation;
        this.resolving = false;
        this.setStatus(null);
        if (!this.query) {
            this.resetSections();
            return;
        }
        const resolvers = this.providers.filter((p) => p.resolveUrl !== undefined);
        if (resolvers.length === 0) {
            this.search(gen, this.query);
            return;
        }
        for (const kind of this.kinds) results.setLoading(kind);
        this.resolving = true;
        void this.resolveThenSearch(gen, this.query, resolvers);
    }

    private async resolveThenSearch(gen: number, query: string, resolvers: readonly AddProvider[]): Promise<void> {
        const found = await Promise.all(resolvers.map((provider) => this.resolveWith(provider, query)));
        if (gen !== this.generation) return;
        this.resolving = false;
        const match = found.find((f): f is { provider: AddProvider; hit: AddHit } => f !== null && "hit" in f && this.owners.has(f.hit.kind));
        if (match) {
            // the user may have opened a form while the link was being looked up; leave it alone
            if (this.form) return;
            // the sections still show "searching"; reset them so Back lands on a clean step 1
            this.resetSections();
            this.openFormWith(match.provider, match.hit.kind, match.hit);
            return;
        }
        // a link a provider owns is never searched as text
        const failure = found.find((f): f is { message: string } => f !== null && "message" in f);
        if (failure) {
            this.resetSections();
            this.setStatus(failure.message);
            return;
        }
        this.search(gen, query);
    }

    private async resolveWith(provider: AddProvider, query: string): Promise<Resolution | null> {
        try {
            const answer = await provider.resolveUrl?.(query);
            if (!answer) return null;
            return "message" in answer ? { message: answer.message } : { provider, hit: answer };
        } catch (err) {
            // a lookup that fails is not "not found": say what went wrong
            return { message: apiErrorMessage(err) };
        }
    }

    private search(gen: number, query: string): void {
        const run: SearchRun = { outstanding: 0, anyHit: false, anyError: false, notes: [] };
        for (const kind of this.kinds) {
            const provider = this.owners.get(kind);
            if (!provider) continue;
            run.outstanding++;
            this.results?.setLoading(kind);
            // an async wrapper turns a synchronous throw into a rejection of this kind only
            void (async () => provider.search(kind, query))().then(
                (answer) => this.searched(gen, run, kind, answer),
                (err: unknown) => this.searchFailed(gen, run, kind, err),
            );
        }
    }

    private searched(gen: number, run: SearchRun, kind: AddKind, answer: AddSearch): void {
        if (gen !== this.generation) return;
        run.outstanding--;
        this.results?.setResults(kind, answer.hits);
        if (answer.hits.length > 0) run.anyHit = true;
        if (answer.note && !run.notes.includes(answer.note)) run.notes.push(answer.note);
        this.writeStatus(run);
    }

    private searchFailed(gen: number, run: SearchRun, kind: AddKind, err: unknown): void {
        if (gen !== this.generation) return;
        run.outstanding--;
        run.anyError = true;
        this.results?.setError(kind, apiErrorMessage(err));
        this.writeStatus(run);
    }

    /** The notes of the sections so far; "No matches." in front once every section answered, empty and without an error. */
    private writeStatus(run: SearchRun): void {
        const empty = run.outstanding === 0 && !run.anyHit && !run.anyError;
        const parts = empty ? [t("add.wizard.noMatches"), ...run.notes] : run.notes;
        this.setStatus(parts.length > 0 ? parts.join(" ") : null);
    }

    private openForm(kind: AddKind, hit: AddHit | null): void {
        const provider = this.owners.get(kind);
        if (provider) this.openFormWith(provider, kind, hit);
    }

    private openFormWith(provider: AddProvider, kind: AddKind, hit: AddHit | null): void {
        if (this.form || !this.searchEl) return;
        this.clearDebounce();
        if (this.resolving) {
            // an entry by hand was picked while a link was still being looked up: drop that lookup
            this.generation++;
            this.resolving = false;
            this.resetSections();
        }
        this.searchEl.hide();
        const step = this.contentEl.createDiv({ cls: "hoard-add-wizard__step" });
        this.stepEl = step;
        const back = step.createEl("button", { cls: "hoard-add-wizard__back", text: t("add.wizard.back"), attr: { type: "button" } });
        back.addEventListener("click", () => this.closeForm());
        const host = step.createDiv({ cls: "hoard-add-wizard__form" });
        this.form = provider.renderForm(host, {
            kind,
            hit,
            query: this.inputEl?.value.trim() ?? this.query,
            back: () => this.closeForm(),
            done: (result) => {
                this.close();
                this.opts.onAdded?.(result);
            },
        });
    }

    private closeForm(): void {
        this.form?.destroy();
        this.form = null;
        this.stepEl?.remove();
        this.stepEl = null;
        this.searchEl?.show();
    }
}
