import { type App, Modal } from "obsidian";

/** Kind of a query part: v value, f field prefix, o operator, p punctuation. */
type PartKind = "v" | "f" | "o" | "p";
type Part = readonly [kind: PartKind, text: string];

// spelled out so the dead-CSS check finds each class as a literal
const PART_CLASS: Record<PartKind, string> = {
    v: "hoard-search-help__query-value",
    f: "hoard-search-help__query-field",
    o: "hoard-search-help__query-operator",
    p: "hoard-search-help__query-punctuation",
};

// abstract on purpose: colour words, never real titles or people; order matches `SearchHelpTexts.examples`
const EXAMPLES: readonly (readonly Part[])[] = [
    [["v", "red"], ["p", " "], ["v", "blue"]],
    [["o", '"'], ["v", "red blue"], ["o", '"']],
    [["f", "director:"], ["v", "red"]],
    [["v", "red"], ["p", " "], ["o", "|"], ["p", " "], ["v", "blue"]],
    [["v", "red"], ["p", " "], ["o", "-"], ["v", "blue"]],
    [["f", "year:"], ["o", ">"], ["v", "2020"]],
    [["f", "cast:"], ["v", "red"], ["p", " "], ["f", "studio:"], ["v", "blue"], ["p", " "], ["f", "rating:"], ["o", ">="], ["v", "4"]],
];

export interface SearchHelpTexts {
    /** All already translated. */
    title: string;
    intro: string;
    /** One explanation per fixed example query, in order: both words, phrase, one field, either/or, minus, range, mix. */
    examples: readonly string[];
    /** Heading of the text-field chips. */
    searches: string;
    /** Heading of the number-field chips. */
    numberRanges: string;
    note: string;
}

export interface SearchHelpField {
    name: string;
    text: boolean;
    number: boolean;
}

/** The "?" dialog: syntax examples in colour, the fields that take text and numbers, a closing note. */
class SearchHelpModal extends Modal {
    constructor(
        app: App,
        private readonly texts: SearchHelpTexts,
        private readonly fields: readonly SearchHelpField[],
    ) {
        super(app);
    }

    override onOpen(): void {
        const { contentEl, texts } = this;
        contentEl.addClass("hoard-search-help");
        this.setTitle(texts.title);
        contentEl.createDiv({ cls: "hoard-search-help__intro", text: texts.intro });
        this.renderExamples(contentEl.createDiv({ cls: "hoard-search-help__list" }));
        this.renderFields(contentEl.createDiv({ cls: "hoard-search-help__fields" }));
        contentEl.createDiv({ cls: "hoard-search-help__note", text: texts.note });
    }

    override onClose(): void {
        this.contentEl.empty();
    }

    private renderExamples(list: HTMLElement): void {
        EXAMPLES.forEach((parts, i) => {
            const row = list.createDiv({ cls: "hoard-search-help__row" });
            const query = row.createDiv({ cls: "hoard-search-help__query" });
            for (const [kind, text] of parts) query.createSpan({ cls: PART_CLASS[kind], text });
            row.createDiv({ cls: "hoard-search-help__says", text: this.texts.examples[i] ?? "" });
        });
    }

    private renderFields(wrap: HTMLElement): void {
        const textFields = this.fields.filter((f) => f.text);
        const numberFields = this.fields.filter((f) => f.number);
        wrap.createDiv({ cls: "hoard-search-help__fields-title", text: this.texts.searches });
        const textRow = wrap.createDiv({ cls: "hoard-search-help__chips" });
        for (const f of textFields) textRow.createSpan({ cls: "hoard-search-help__chip hoard-search-help__query-field", text: f.name });
        if (textFields.length === 0) textRow.createSpan({ cls: "hoard-search-help__chip", text: "—" });
        if (numberFields.length === 0) return;
        wrap.createDiv({ cls: "hoard-search-help__fields-title", text: this.texts.numberRanges });
        const numberRow = wrap.createDiv({ cls: "hoard-search-help__chips" });
        for (const f of numberFields) numberRow.createSpan({ cls: "hoard-search-help__chip hoard-search-help__query-operator", text: `${f.name}:` });
    }
}

/** Opens the search help dialog; `fields` are the ones the current view searches. */
export function openSearchHelp(app: App, texts: SearchHelpTexts, fields: readonly SearchHelpField[]): void {
    new SearchHelpModal(app, texts, fields).open();
}
