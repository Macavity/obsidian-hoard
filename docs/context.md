# Context

Glossary of the plugin's domain language. No implementation details.

## Terminology

- Use **"properties"** when referring to YAML metadata at the top of Markdown files.

### Entry

One tracked work (a series, a film, a comic run), stored as exactly one note in the vault. Entry is the shared base concept: the fields every tracked work has, regardless of where its data comes from.

### Type

What an entry is: `Movie`, `Series`, `Anime` or `Comic`. Fixed vocabulary; it decides what progress means for the entry: a film is simply completed once, a series is watched episode by episode, a comic is read by chapters or by volumes. A comic of any origin (manga, manhwa, manhua, western comic, webtoon) is one Type, `Comic`. For a comic the source of its data follows from the source ids of the entry, not from the Type.

### Category

The user's own classification of an entry. Freely definable and changeable; an entry can have several. A label for grouping and display with no effect on behaviour and no effect on where the entry is stored.

### Source kind

What a data source calls the form of a work: manga, manhwa, manhua, one-shot, doujinshi, comic, graphic novel, webcomic, comic strip. Finer than the Type and not stored with the entry. Its only use is to prefill the Category when an entry is added.

### Season

A section of a series or anime with its own episodes, its own progress and its own release date. A season that is not released yet does not count towards the entry's total or progress.

### Volume

A section of a comic that the user ticks as read, with its own release date; the counterpart of a season, but without chapters of its own. A volume that is not released yet does not count towards the entry's total or progress.

### Shelf

A row of the card view: a strip such as "Recently added", or a grouping of the library by Type, status or Category. The user switches shelves on and off and orders them.

### Favourite

An entry the user marked with the heart. It has its own shelf and filter.

### Progress

How far the user has got through an entry. What it consists of follows from the Type: none for a film, episodes per Season. A comic counts chapters or volumes, one of the two per entry; online readers only know chapters, so chapters are the default.
