---
type: Module
title: Design system
description: Which shared UI building block to use for what (list stack, detail, forms, inputs, helpers) and how a module composes a list tab from them.
source:
  - src/design-system/ListTab.ts
  - src/design-system/TabToolbar.ts
  - src/design-system/CardsView.ts
  - src/design-system/ShelfSection.ts
  - src/design-system/ListView.ts
  - src/design-system/DetailFrame.ts
  - src/design-system/FormShell.ts
  - src/design-system/EntryEditModal.ts
  - src/design-system/PlatformField.ts
  - src/design-system/ReadingTab.ts
  - src/design-system/ReadingDetailModal.ts
  - src/design-system/ReadingForm.ts
  - src/design-system/GapIcons.ts
  - src/design-system/GapsModal.ts
  - src/modules/watchlist/ui/WatchlistTab.ts
  - src/modules/comics/ui/comicsTab.ts
source_commit: f99f1aa6787879068fcb2cfd8d61796ffed30287
---

# Design system (`src/design-system/`)

Owner-neutral Obsidian DOM components, one `.ts` + `.css` (+ `.test.ts`) each. Rule of the layer: **knows no Type**; every
text arrives already translated, every label/colour is resolved by the caller (modules: [watchlist](watchlist.md),
[comics](comics.md)). Pure logic it uses lives in [shared-listing](shared-listing.md).

## List stack

```mermaid
flowchart TD
  HV[app/HoardView] --> VT[ViewTabs]
  VT -->|mount per tab| LT[ListTab]
  LT --> TT[TabToolbar] --> LTB[ListToolbar]
  TT --> SB[SearchBox] & AB[ActionBar]
  TT -.opens.-> FP[FilterPanel via ListPopovers] & SP[SortPopover]
  LT -->|view=cards| CV[CardsView] --> SS[ShelfSection] --> CG[CardGrid]
  SS --> SH[Shelf] --> PC[PosterCard]
  CG --> PC
  LT -->|view=list| LV[ListView] --> RT[RowTable]
  CG --> GW[GridWindow]
  RT --> RW[rowWindow]
```

| Block | Renders / takes |
|---|---|
| `ViewTabs` `renderViewTabs(host, tabs, active, onSwitch)` | tab row + one panel; only the active `ViewTab {id,label,icon,mount}` is mounted, a switch destroys it. Caller (`HoardView`) keeps the active id |
| `ListTab` `new ListTab(host, ListTabSpec, isPhone)` | frame of one list tab: holds `ListState`, on every change runs search, filter, sort (`render()`), saves the stored part, mounts `CardsView` or `ListView`, hosts selection mode. Keeps at most one popover (filters or sort) open: opening one, or the view menu, closes the other, since one opened by keyboard is not closed by an outside mousedown. `searchFor(q)`, `destroy()` |
| `TabToolbar` | search, saved filter, Filters, Sort, Select, view switch, "+"; action bar while a selection exists. Takes a `ToolbarHost` of callbacks |
| `ListToolbar` `renderListToolbar` | header row layout with slots; phone: search and actions as two crossfading panes |
| `SearchBox` | debounced (250 ms) input with clear and help buttons: `onInput`, `onHelp` |
| `ActionBar` | the selection bar: red ✕ delete + a select that sets a status (`statuses` from `TabToolbar`) |
| `ListPopovers` | `openListFilters` (FilterPanel on a draft of `ListFilters`, nothing applies before Apply), `openViewMenu`; section helpers `statusSection`, `ratingSection`, `categorySection`, `platformSection`, `optionsOf` |
| `FilterPanel` (+`filterDraft`) | popover of `FilterSectionSpec`s (checkbox options, optional exclusive row), include/exclude all; `openFilterPanel` |
| `SortPopover` | `openSortPopover(anchor, {keys, texts, choice, onChange})`: first and second criterion with direction |
| `CardsView` | card view: count line + rows gear + all shelf sections in one scroller; `CardsSpec` (card model, menu, `shown`, size, empty icon); `cardSizeOf`, `askForMissingCover` (only cards in view are built, a missing cover is queued) |
| `ShelfSection` `renderSection` | draws one `ShelfSection` (strip, buckets with one grid each, flat grid) with the tri-state select box while selecting |
| `Shelf` | header `Label (N)` with select box, one scrolling strip of cards, empty hint |
| `CardGrid` (+`GridWindow`) | poster grid that keeps only visible rows plus overscan in the DOM; `CARD_SIZE_WIDTHS`, `computeGridMetrics`. Window maths is DOM-free in `GridWindow` |
| `PosterCard` `renderPosterCard(CardModel, opts)` | cover/letter placeholder, status badge, corner icon, title, type badge, year, progress, ⋮ menu (`CardMenuItem`) |
| `ListView` | list view: count line over a `RowTable`; row click opens the entry; shared cell helpers `renderTitleCell`, `renderRatingCell`, `renderTextCell`, `renderBadgeCell` |
| `RowTable` (+`rowWindow`) | windowed fixed-height table; `RowColumn {id,label,width,hideWhenNarrow}`, owner's `renderCell` |
| `CountLine`, `TypeBadge`, `IconButton` | count line over a view; coloured or plain badge; `createIconButton` (`framed`/`sm`). The count line has a slot after its text; `ListTab` fills it with `GapIcons` when the spec has `gaps` (cards and list view alike) |
| `GapIcons` `renderGapIcons(parent, texts, onOpen)` | the ⚠ (fillable) and ⓘ (needs another source) buttons with a count each, CSS block `hoard-missing-icons`; `set({fillable, elsewhere})` hides an empty one and the whole block at 0/0. On a tab the counts are distinct entries per category, not gaps. `mountDetailGaps(slot, DetailGaps, id)` draws the same icons for one entry and follows `onChange` |
| `GapsModal` `openGapsModal(app, GapsModalSpec)` | the "Missing data" dialog: rows (`GapRow`: title, kind, reason) in two groups, "Fetching again may help" with a "Fetch again (N)" button and "Needs another source"; a row click opens the entry, "Open settings" shows when a reason is a missing key. Redraws from `rows()` on every `onChange` and unsubscribes on close |
| `ShelfCustomizeModal`, `SearchHelpModal` | rows dialog (toggle/move shelves, applies at once); search help from owner's field list (`SearchHelpField {name,text,number}`) |

## Composing a tab

A module builds a `ListTabSpec<E, R>` (`ListTab.ts`) and wraps it in a `ViewTab`; `app/wiring/watchlist.ts` and
`app/wiring/comics.ts` do `mount: host => new ListTab(host, spec, isPhone)`. The spec is everything the frame needs from an owner:

- data: `entries {list, onChange}`, `state {load, save}` (a [`ListStateStore`](shared-listing.md)), `redrawOn`, `searchOn` (redraw only while a search is active)
- logic: `shelves` (`ShelfSpec`), `search`, `comparator`, `filters(entries)`, `sortKeys`, `statuses`
- views: `cards` (`model`, `menu`, `shown`, `size`, `emptyIcon`), `rows` (`model`, `columns(phone)`, `renderCell`)
- actions: `bulk` (`ListBulk`), `open` (`detail`, optional `add`, `searchHelp`, `shelfCustomize`), `texts` (`ListTabTexts`)
- optional `gaps` (`ListGaps`: `counts()`, `onChange`, `open()`, icon texts): the missing-data icons in the count line; built by `app/wiring/gapsSpec.ts` (`listGaps`), not by the module

Reference implementations: `modules/watchlist/ui/WatchlistTab.ts` (`watchlistTabSpec`) and `modules/comics/ui/comicsTab.ts`
(`comicsTabSpec`); comics has no add/edit when `openAdd`/`openEdit` are undefined (no "+", no Edit in the card menu).

## Detail

| Block | Use |
|---|---|
| `DetailFrame` | `markDetailRoot` (root class, phone layout), `buildDetailHeader(root, phone)` → `{cover, heading, title, titleSlot, body}` (`titleSlot` sits beside the title; the detail view mounts `mountDetailGaps` there), `openNoteOrWarn`, `confirmRemoval` |
| `DetailHeader` | `paintDetailCover`, `renderBadgeTail` (`BadgeTail.platforms`: coloured `.hoard-detail__platform` pills before the categories) |
| `DetailBar` | `renderDetailBar(host, percent)` thin progress bar |
| `DetailFields` | over a `FieldEditor {current, edit(change)}`: `paintRating`, `renderNotes`, `standardDates`/`renderDates`, footer |
| `InlineEdit` | `startInlineEdit(host, opts)` input in place of a title |
| `refreshRun` | `runWithNotice(key, run, failed, message)`: one run per key, `setBusy`, one notice per result |
| `favoriteToggle` | `toggleFavorite` for any `EntryBase` without the Date Modified stamp |

## Reading owners

What the owners whose entries are read (comics, books) share beyond the blocks above. Each owner hands in a
`StatusVocabulary` (`statusVocabulary.ts`: `picks`, `label`, `knows`, `change`; helpers `statusPicks`, `statusChoices`,
`statusPillOptions`, `statusColor`), its colours, wording and own parts.

| Block | Use |
|---|---|
| `ReadingTab` | `readingTabSpec(parts)` → `ListTabSpec`: authors shown from the owner's sources, covers asked for cards in view, card menu Edit / favourite / "Refresh cover"; `noSources`, `statusBulk` (delete and status through the vocabulary), `readingFilterSections` (Status, Rating, Category, Platform) |
| `ReadingRows` | `readingRow`, `readingColumns(phone, labels)`, `renderReadingCell`: title with progress line, author, rating, status |
| `ReadingDetailModal` | abstract detail view: queued progress (`queueChange` → `writer.queueSave`), other edits one after the other, header (cover, title, authors, publisher, status pill, badges), rating, notes, dates, footer, history, the entry's gap icons next to the title when the actions carry `gaps` (`mountDetailGaps`), the lock button of `Totals Locked` (`lockToggle`) at the head of the progress section (labels from `texts().lock`; `queueLockingChange` for a click that locks by itself, with a notice once written); the owner implements `statuses`, `colors`, `texts`, `withReleaseDate`, `paintStats`, `progressMode`, `mountProgress` |
| `Counter` | `mountCounter`: −1, read field, +1 and the total field; texts and `data-*` names from the owner, `bounded` turns −1/+1 off at the limits (`hoard-counter*`) |
| `DetailSources` | `renderDetailSources`: a link per source (https only), muted line without one, refresh button busy over a repaint (`hoard-detail-sources*`) |
| `DetailBar` `paintDetailStats` | the progress line, with percent label and bar once the total is known |
| `refreshRun` `noticedRefresh` | one refresh kind with its notice keys: `run(id, run)`, `isRunning(id)` |
| `ReadingForm` | `mountReadingForm(host, opts, body)`: title, author, category, platform, status, rating, the owner's `fields` (may return a submit check; call `changed` after a total changed), the lock row of `Totals Locked` (`ruleToggleField` with the owner's `lock` texts; shown when editing or when `opts.lockRule` is given, which switches it on live while the draft deviates), cover, link, dates, `sourceIds` on edit; `formBase` (settings, layout, names taken, categories and authors in use); `readingAdd(parts, kind, toEntry)`: `formStart` (the `formBase` of an add form) and `saver(ctx)` (the add save sequence over `saveFetched`) for the comics' and books' creators |
| `ReadingEditModal` | `EntryEditModal` around the owner's form: `{ draftOf, mount, lockRule? }` (`lockRule(before, draft)` becomes the form's lock rule); `openedDraft` for "only what changed" |
| `FetchedForm` `saveFetched` | saves the entry of add step 2: create, notice, keep the sources' answer, `done(id)` |

## Forms

`FormShell` (`formRoot`, `submitSection` with `DuplicateGuard`, `FormHandle`), `FormRows` (`formRow`, `textField`, `numberField`,
`choiceField`, `textAreaField`, `formButtons`, `runWhileBusy`), `FormFields` (`ratingField`, `dateField`), `FetchedForm`
(`mountFetchedForm`: add step 2, loading line then the owner's form; fetch failure starts from the hit alone), `EntryEditModal`
(abstract dialog around an owner form: open, save via `EditTarget`, close; a failed write keeps it open), `DuplicateGuard` (asks once
before saving a taken name), `ConfirmModal` (`confirmAction`). Add-dialog search results: `SectionedResults` + `ResultCard`
(used by `modules/add/ui/AddWizardModal.ts`).

## Inputs

`ChipsInput` (`chipsField`: free-text chips with suggestions, Enter/comma adds; option `restrict` accepts only a suggestion typed as its value or label, stored in its spelling, other text is discarded; `labelOf` shows chips and suggestions translated while values stay as stored, and the suggestion filter matches value or label; `colorOf` colours a chip, none draws it neutral; a chip's × keeps the focus in the field, so text typed there is not added before the removal), `PlatformField` (`platformField`: restricted, coloured, translated platform chips from a configured `{name, color}` list plus the entry's own values, case-insensitive, hint as placeholder only while the list is empty; `platformPills`: the detail badges, same colour rule; shared by watchlist and comics), `DatePicker` (`createDatePicker`, European/American mask,
`lenient` also accepts `YYYY-MM-DD`; the calendar hangs on the field's own document and measures and follows that window, so it works in popouts), `PillSelect` (`renderPillSelect` coloured menu pill), `StarRating` (`renderStarRating`, 5 tiers, optional
halves, a click on the set value reports 0), `SearchBox`.

## Helpers

`selection` (set operations: `toggleOne`, `toggleMany`, `selectStateOf`, `hiddenSelected`, `pruneSelection`), `listBulk`
(`deleteSelected`/`setStatusSelected`: confirm, one notice with numbers and failed names), `listTexts` (`ListTabTexts` type), `isInside`
(event target test that works in popout windows), `rowWindow`, `GridWindow`, `refreshRun`.

## Change here

New list column/card field: the owner's `rowModel`/`cardModel` (comics and books: `ReadingRows`), not here. New shared chrome (toolbar button, popover): `TabToolbar`/`ListTab` plus
`ListTabTexts` in `listTexts.ts`. Dead-CSS check requires class names as literals (see comment in `ListView.ts`).

Button CSS: rules are element-qualified (`button.hoard-*`) to outrank core's `button:not(.clickable-icon)`. Padding goes in a
rule of its own, `button.hoard-x:not(.clickable-icon) { padding: … }`: core's `.is-tablet button:not(.clickable-icon)` (0,2,1)
would otherwise replace it on tablets (oval icon buttons, spread stars, #40). Only padding: the raised specificity would let any
other property beat the component rules that size the button. `scripts/check-button-padding.mjs` enforces both in `pnpm lint`.
