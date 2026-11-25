import { ApiError } from './apiError';
import type { Http } from './http';
import { missingAsNull, postJson } from './http';
import { positiveId } from './fields';
import { at, readString } from '../domain/read';

const ANILIST_URL = 'https://graphql.anilist.co';
const QUERY = 'query ($id: Int) { Media(id: $id, type: ANIME) { idMal } }';

/** GraphQL reports some failures as 200 with `errors`; those throw. */
function failureIn(json: unknown): ApiError | null {
    const message = readString(at(json, 'errors', 0, 'message'));
    if (!message) return null;
    const reason = /rate limit|too many/i.test(message) ? 'rate-limited' : 'http';
    return new ApiError('anilist', reason, 'anilist answered with an error', { providerMessage: message });
}

/** The MyAnimeList id linked to an AniList anime; 0 when there is none or AniList does not know the id. */
export async function malIdOfAniList(http: Http, anilistId: number): Promise<number> {
    if (!positiveId(anilistId)) return 0;
    const json = await missingAsNull(postJson(http, 'anilist', ANILIST_URL, { query: QUERY, variables: { id: anilistId } }));
    const failure = failureIn(json);
    if (failure) throw failure;
    return positiveId(at(json, 'data', 'Media', 'idMal'));
}
