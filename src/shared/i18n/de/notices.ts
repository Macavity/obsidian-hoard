export default {
    manager: {
        editLost: 'Eine Änderung an „{id}“ wurde nicht gespeichert: Die Notiz ist nicht mehr lesbar.',
        invalidYaml: '„{file}“ konnte nicht aktualisiert werden: Die Eigenschaften sind kein gültiges YAML.',
        writeFailed: '„{name}“ konnte nicht gespeichert werden. Details stehen in der Entwicklerkonsole.',
        createFailed: '„{name}“ konnte nicht angelegt werden. Details stehen in der Entwicklerkonsole.',
        renameTargetExists: '„{target}“ existiert bereits; die Notiz behält ihren alten Dateinamen.',
        sharedConfigUnreadable: "Hoard: Der Einstellungsblock in {file} ist nicht lesbar; die Einstellungen wurden nicht gespeichert.",
    },
    app: {
        loadFailed: "Hoard konnte seine Notizen nicht laden. Details stehen in der Entwicklerkonsole.",
        newerLocalData: "Hoard: data.json stammt von einer neueren Plugin-Version. Geräteeinstellungen werden erst nach einem Update gespeichert.",
        baseFilterMissing: "Hoard: Der Ordnerfilter in {file} wurde nicht gefunden; die Base-Ansicht kann andere Notizen anzeigen.",
    },
} as const;
