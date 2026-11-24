export default {
    manager: {
        editLost: 'Eine Änderung an „{id}“ wurde nicht gespeichert: Die Notiz ist nicht mehr lesbar.',
        invalidYaml: '„{file}“ konnte nicht aktualisiert werden: Die Eigenschaften sind kein gültiges YAML.',
        renameTargetExists: '„{target}“ existiert bereits; die Notiz behält ihren alten Dateinamen.',
        sharedConfigUnreadable: "Hoard: Der Einstellungsblock in {file} ist nicht lesbar; die Einstellungen wurden nicht gespeichert.",
    },
} as const;
