import type { Http, HttpRequest } from '../http';

/** A canned answer: `body` is sent as JSON, `text` verbatim; status defaults to 200. */
export interface FakeResponse { status?: number; body?: unknown; text?: string }

/** Test stand-in for the transport: the first route whose text occurs in the URL answers; unmatched URLs get 404. */
export function fakeHttp(routes: [match: string, response: FakeResponse][]): Http & { calls: HttpRequest[] } {
    const calls: HttpRequest[] = [];
    const http = (req: HttpRequest): Promise<{ status: number; text: string }> => {
        calls.push(req);
        const hit = routes.find(([match]) => req.url.includes(match))?.[1] ?? { status: 404, text: '' };
        return Promise.resolve({ status: hit.status ?? 200, text: hit.text ?? JSON.stringify(hit.body) });
    };
    return Object.assign(http, { calls });
}
