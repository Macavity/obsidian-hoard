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
    refresh: {
        nothing: "No title has a source id, so there is nothing to refresh.",
        progress: "Refreshing titles… {done} / {total}",
        done: "Done: {refreshed} refreshed, {failed} failed, {skipped} skipped (no source id)",
        cancelled: "Cancelled: {refreshed} refreshed, {failed} failed, {skipped} skipped (no source id)",
    },
    missingTotals: {
        nothing: "No title lacks its totals, so there is nothing to fetch.",
    },
    skills: {
        title: "Hoard agent skills",
        ok: "{target}: installed",
        failed: "{target}: failed ({error})",
    },
    rewrite: {
        nothing: "No notes to rewrite.",
        progress: "Rewriting properties… {done} / {total}",
        done: "Done: {rewritten} rewritten, {failed} failed",
        cancelled: "Cancelled: {rewritten} rewritten, {failed} failed",
        doneFailed: "Done: {rewritten} notes rewritten, {failed} failed: {names}.",
        cancelledFailed: "Cancelled: {rewritten} notes rewritten, {failed} failed: {names}.",
    },
    favorite: {
        failed: "Could not save the favorite.",
    },
    bulk: {
        removed: { one: "Deleted {count} title.", other: "Deleted {count} titles." },
        removeFailed: "Deleted {done}, {failed} could not be deleted: {names}. See the developer console for details.",
        statusSet: { one: "Set {status} on {count} title.", other: "Set {status} on {count} titles." },
        statusFailed: "Set {status} on {done}, {failed} failed: {names}. See the developer console for details.",
    },
    api: {
        requestFailed: "The request failed. Check your connection.",
        unknownService: "The service",
        providerMessage: "{service}: {text}",
        tmdbTokenRequired: "TMDB needs an access token. Add one in the settings.",
        keyRequired: "{service} needs an API key. Add one in the settings.",
        auth: {
            tmdb: "TMDB refused the credential. The settings expect the long API read access token (v4, starts with \"eyJ\"), not the short v3 key.",
            omdb: "OMDb refused the key. A new key only works after you click the activation link in OMDb's email.",
            other: "{service} refused your credential.",
        },
        rateLimited: {
            omdb: "OMDb's daily limit is used up. It resets at midnight UTC.",
            tenrai: "Tenrai is limiting requests. Wait a few seconds and try again.",
            anilist: "AniList is limiting requests. Wait a moment and try again.",
            other: "{service} is limiting requests. Wait a moment and try again.",
        },
        serverKeyless: "{service} is unavailable right now (HTTP {status}). Try again later.",
        server: "{service} is unavailable right now (HTTP {status}). Your key is not the cause; try again later.",
        notFound: "{service} found nothing for this request.",
        parse: "{service} sent a response that could not be read.",
        network: "{service} cannot be reached. Check your connection.",
        failed: "The {service} request failed (HTTP {status}).",
        short: {
            failed: "Failed",
            noKey: "No key",
            auth: "Credential refused",
            rateLimited: "Rate limited",
            server: "Unavailable",
            notFound: "Not found",
            parse: "Unreadable",
            network: "Unreachable",
            http: "Failed (HTTP {status})",
        },
    },
} as const;

export default notices;
