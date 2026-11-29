import type { LookupResult } from './lookup';
import { at, readString } from '../domain/read';

/** Which service a failed request went to. */
export type ApiSource = 'tmdb' | 'omdb' | 'tenrai' | 'anilist' | 'cinemeta' | 'comicvine' | 'wikidata' | 'openlibrary' | 'unknown';

/** Why it failed. 'no-key' = none set; 'auth' = the credential was rejected. */
export type ApiErrorReason =
    | 'no-key' | 'auth' | 'rate-limited' | 'not-found' | 'server' | 'http' | 'parse' | 'network';

/** A failed API request. The message is English and for developers; user text comes from the reason. */
export class ApiError extends Error {
    readonly source: ApiSource;
    readonly reason: ApiErrorReason;
    readonly status?: number;
    /** the service's own wording, when it sent one worth showing verbatim */
    readonly providerMessage?: string;

    constructor(
        source: ApiSource,
        reason: ApiErrorReason,
        message: string,
        facts: { status?: number; providerMessage?: string } = {},
    ) {
        super(message);
        this.name = 'ApiError';
        this.source = source;
        this.reason = reason;
        this.status = facts.status;
        this.providerMessage = facts.providerMessage;
    }
}

const KEYLESS_SOURCES: ReadonlySet<ApiSource> = new Set<ApiSource>(['tenrai', 'anilist', 'cinemeta', 'wikidata', 'openlibrary']);

/** A service that answers without a credential: "rejected your credentials" is only the cause when one was sent. */
export const isKeylessSource = (source: ApiSource): boolean => KEYLESS_SOURCES.has(source);

/** A response outside 2xx, as the rules see it. */
interface FailedResponse {
    source: ApiSource;
    status: number;
    body: string;
    /** the service takes no credential and none went out with the request */
    anonymous: boolean;
}

/** One line of the classification: every condition it names must hold. */
interface HttpRule {
    /** only for this service */
    source?: ApiSource;
    /** only for a request without a credential to a service that takes none */
    anonymous?: true;
    status: (status: number) => boolean;
    /** the body must match as well */
    body?: RegExp;
    reason: ApiErrorReason;
}

const denied = (status: number): boolean => status === 401 || status === 403;
const exactly = (code: number) => (status: number): boolean => status === code;

/**
 * Status and body → reason; the first rule that matches decides, no match is 'http'. A service's
 * special case goes above the general rule for the same status.
 */
const HTTP_RULES: readonly HttpRule[] = [
    // a service without credentials refusing to serve is an outage, never a bad credential:
    // AniList answers 403 with "the API has been temporarily disabled" during theirs
    { anonymous: true, status: denied, reason: 'server' },
    // OMDb answers 401 for a bad key and for an exhausted quota alike
    { source: 'omdb', status: denied, body: /limit/i, reason: 'rate-limited' },
    { status: denied, reason: 'auth' },
    { status: exactly(429), reason: 'rate-limited' },
    { status: exactly(404), reason: 'not-found' },
    { status: (status) => status >= 500, reason: 'server' },
];

function matches(rule: HttpRule, failed: FailedResponse): boolean {
    return (rule.source === undefined || rule.source === failed.source)
        && (rule.anonymous === undefined || failed.anonymous)
        && rule.status(failed.status)
        && (rule.body === undefined || rule.body.test(failed.body));
}

/**
 * The service's own explanation, when the body carries one: GraphQL `errors[0].message` (AniList,
 * on failed and 200 responses alike) or a top-level `message` (Jikan-schema services say which upstream broke).
 * '' when there is none.
 */
function providerMessageFrom(body: string): string {
    try {
        const data: unknown = JSON.parse(body);
        return readString(at(data, 'errors', 0, 'message')).trim() || readString(at(data, 'message')).trim();
    } catch {
        return '';
    }
}

/**
 * The error for a response outside 2xx. `credentialSent`: the request carried a login for a
 * service that also answers without one, so a 401 or 403 is that login being rejected.
 */
export function httpError(source: ApiSource, status: number, body: string, credentialSent = false): ApiError {
    const failed: FailedResponse = { source, status, body, anonymous: KEYLESS_SOURCES.has(source) && !credentialSent };
    const reason = HTTP_RULES.find((rule) => matches(rule, failed))?.reason ?? 'http';
    return new ApiError(source, reason, `${source} returned ${status}`, {
        status,
        providerMessage: providerMessageFrom(body),
    });
}

/** What a background check or a detail lookup does with a reason: failed = worth retrying soon, nokey = no usable credential, notfound = nothing for this identity. */
const OUTCOMES: Record<ApiErrorReason, Exclude<LookupResult<never>['status'], 'found'>> = {
    'no-key': 'nokey',
    auth: 'nokey',
    'rate-limited': 'failed',
    'not-found': 'notfound',
    server: 'failed',
    http: 'failed',
    parse: 'failed',
    network: 'failed',
};

/** A source's failure as a lookup outcome; anything that is no ApiError is worth a retry. */
export function lookupOfError(err: unknown): LookupResult<never> {
    return { status: err instanceof ApiError ? OUTCOMES[err.reason] : 'failed' };
}
