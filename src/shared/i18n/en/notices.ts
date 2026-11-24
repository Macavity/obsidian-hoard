const notices = {
    manager: {
        editLost: 'An edit of "{id}" was not saved: its note can no longer be read.',
        invalidYaml: 'Could not update "{file}": its properties are not valid YAML.',
        renameTargetExists: '"{target}" already exists; the note keeps its old file name.',
        sharedConfigUnreadable: "Hoard: the settings block in {file} is unreadable; settings were not saved.",
    },
} as const;

export default notices;
