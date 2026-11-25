const notices = {
    manager: {
        editLost: 'An edit of "{id}" was not saved: its note can no longer be read.',
        invalidYaml: 'Could not update "{file}": its properties are not valid YAML.',
        writeFailed: 'Could not save "{name}". See the developer console for details.',
        createFailed: 'Could not add "{name}". See the developer console for details.',
        renameTargetExists: '"{target}" already exists; the note keeps its old file name.',
        sharedConfigUnreadable: "Hoard: the settings block in {file} is unreadable; settings were not saved.",
    },
    app: {
        loadFailed: "Hoard could not load its notes. See the developer console for details.",
        newerLocalData: "Hoard: data.json was written by a newer plugin version. Device settings are not saved until you update.",
        baseFilterMissing: "Hoard: the folder filter in {file} was not found; the base view may list other notes.",
    },
} as const;

export default notices;
