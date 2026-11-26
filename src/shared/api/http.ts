import { ApiError, httpError, type ApiSource } from './apiError';

export interface HttpRequest { url: string; headers?: Record<string, string>; method?: string; body?: string }
/** `headers` (names lower-cased) is filled by transports that can read them, e.g. for `Retry-After`. */
export interface HttpResponse { status: number; text: string; headers?: Record<string, string> }

/** The transport. Resolves for every status; rejects only when no answer came. Injected, so the clients stay pure. */
export type Http = (req: HttpRequest) => Promise<HttpResponse>;

export const API_TIMEOUT_MS = 8000;

export interface JsonOptions {
    headers?: Record<string, string>;
    /** the request carries a login for a service that also answers without one */
    credentialSent?: boolean;
}

/** Never puts the address or the transport's message into the error: either may carry a key. */
function withTimeout(source: ApiSource, request: Promise<HttpResponse>): Promise<HttpResponse> {
    let timer: number | undefined;
    const timeout = new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => reject(new ApiError(source, 'network', `${source} request timed out`)), API_TIMEOUT_MS);
    });
    return Promise.race([request, timeout])
        .catch((err: unknown) => {
            throw err instanceof ApiError ? err : new ApiError(source, 'network', `${source} request failed`);
        })
        .finally(() => window.clearTimeout(timer));
}

async function requestJson(http: Http, source: ApiSource, req: HttpRequest, credentialSent: boolean): Promise<unknown> {
    const res = await withTimeout(source, http(req));
    if (res.status < 200 || res.status >= 300) throw httpError(source, res.status, res.text, credentialSent);
    try {
        const data: unknown = JSON.parse(res.text);
        return data;
    } catch {
        throw new ApiError(source, 'parse', `${source} sent no JSON`, { status: res.status });
    }
}

/** GET and parse. Timeout → network, non-2xx → classified by `httpError`, broken JSON → parse. */
export function getJson(http: Http, source: ApiSource, url: string, opts: JsonOptions = {}): Promise<unknown> {
    return requestJson(http, source, { url, method: 'GET', headers: opts.headers ?? {} }, opts.credentialSent ?? false);
}

/** POST a JSON body and parse the answer, with the same classification as `getJson`. */
export function postJson(http: Http, source: ApiSource, url: string, body: unknown): Promise<unknown> {
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
    return requestJson(http, source, { url, method: 'POST', headers, body: JSON.stringify(body) }, false);
}

/** A record the service does not have is null; every other failure stays an error. */
export async function missingAsNull<T>(call: Promise<T>): Promise<T | null> {
    try {
        return await call;
    } catch (err) {
        if (err instanceof ApiError && err.reason === 'not-found') return null;
        throw err;
    }
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => window.setTimeout(resolve, ms));

/** Runs tasks one at a time, each starting at least `gapMs` after the previous one started. */
export function createThrottle(gapMs: number): <T>(task: () => Promise<T>) => Promise<T> {
    let queue: Promise<unknown> = Promise.resolve();
    let lastStart = Number.NEGATIVE_INFINITY;
    return <T>(task: () => Promise<T>): Promise<T> => {
        const run = queue.then(async () => {
            const wait = Math.min(gapMs, lastStart + gapMs - Date.now());
            if (wait > 0) await sleep(wait);
            lastStart = Date.now();
            return task();
        });
        queue = run.catch(() => undefined);
        return run;
    };
}
