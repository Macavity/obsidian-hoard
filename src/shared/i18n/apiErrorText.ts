import { ApiError, isKeylessSource, type ApiErrorReason, type ApiSource } from '../api/apiError';
import { t, type TranslationKey } from './index';

const API_LABELS: Record<ApiSource, string> = {
    tmdb: 'TMDB',
    omdb: 'OMDb',
    tenrai: 'Tenrai',
    anilist: 'AniList',
    cinemeta: 'Cinemeta',
    comicvine: 'Comic Vine',
    wikidata: 'Wikidata',
    openlibrary: 'Open Library',
    unknown: 'The API', // developer messages only; user text names the unknown service through i18n
};

/** Name of a service in developer-facing messages. */
export function apiLabel(source: ApiSource): string {
    return API_LABELS[source];
}

/** How a reason reads. */
interface ReasonText {
    /** chip label; may name {status} */
    short: TranslationKey;
    /** the sentence; may name {service} and {status} */
    text: TranslationKey;
    /** services with a sentence of their own for this reason */
    textFor?: Partial<Record<ApiSource, TranslationKey>>;
    /** the sentence for a service that takes no credential */
    textKeyless?: TranslationKey;
    /** the service's own explanation, when it sent one, says more than our status code */
    providerExplains?: true;
}

/** One row per reason. A new reason does not compile until its row is complete. */
const REASONS: Record<ApiErrorReason, ReasonText> = {
    'no-key': {
        short: 'notices.api.short.noKey',
        text: 'notices.api.keyRequired',
        textFor: { tmdb: 'notices.api.tmdbTokenRequired' },
    },
    auth: {
        short: 'notices.api.short.auth',
        text: 'notices.api.auth.other',
        textFor: {
            // the v3 key and the v4 token sit side by side on TMDB's own settings page
            tmdb: 'notices.api.auth.tmdb',
            omdb: 'notices.api.auth.omdb',
        },
    },
    'rate-limited': {
        short: 'notices.api.short.rateLimited',
        text: 'notices.api.rateLimited.other',
        textFor: {
            omdb: 'notices.api.rateLimited.omdb',
            tenrai: 'notices.api.rateLimited.tenrai',
            anilist: 'notices.api.rateLimited.anilist',
        },
    },
    'not-found': { short: 'notices.api.short.notFound', text: 'notices.api.notFound' },
    server: {
        short: 'notices.api.short.server',
        text: 'notices.api.server',
        textKeyless: 'notices.api.serverKeyless',
        providerExplains: true,
    },
    http: { short: 'notices.api.short.http', text: 'notices.api.failed', providerExplains: true },
    parse: { short: 'notices.api.short.parse', text: 'notices.api.parse' },
    network: { short: 'notices.api.short.network', text: 'notices.api.network' },
};

/** Service name for user text; the unknown source reads "The service" in the user's language. */
function serviceName(source: ApiSource): string {
    return source === 'unknown' ? t('notices.api.unknownService') : API_LABELS[source];
}

function sentenceKey(rule: ReasonText, source: ApiSource): TranslationKey {
    const keyless = isKeylessSource(source) ? rule.textKeyless : undefined;
    return rule.textFor?.[source] ?? keyless ?? rule.text;
}

const asSentence = (text: string): string => (/[.!?]$/.test(text) ? text : `${text}.`);

/** Maps any error from an API call to a short, user-facing explanation. */
export function apiErrorMessage(err: unknown): string {
    if (!(err instanceof ApiError)) return t('notices.api.requestFailed');
    const rule = REASONS[err.reason];
    const service = serviceName(err.source);
    // only where we have nothing better than a status code: our own auth / quota / no-key wording
    // names the actual fix, which beats a terse provider string
    if (rule.providerExplains && err.providerMessage) {
        return t('notices.api.providerMessage', { service, text: asSentence(err.providerMessage) });
    }
    return t(sentenceKey(rule, err.source), { service, status: err.status ?? '?' });
}

/** Chip-sized label for the same error; the full sentence goes in a detail line. */
export function apiErrorShort(err: unknown): string {
    if (!(err instanceof ApiError)) return t('notices.api.short.failed');
    return t(REASONS[err.reason].short, { status: err.status ?? '?' });
}
