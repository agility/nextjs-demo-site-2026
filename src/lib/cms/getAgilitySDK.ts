import "server-only";

import agility from '@agility/content-fetch'

/**
 * Build an Agility API client for either published or preview (staging) content.
 *
 * `isPreview` is an EXPLICIT argument here — it is deliberately NOT read from
 * `draftMode()` inside this module.
 *
 * Under Cache Components, `draftMode()` is request-time state. Reading it from
 * the data layer would make every content read request-scoped, so nothing could
 * live inside a `"use cache"` scope and the whole site would render dynamically.
 * Preview is resolved exactly once per request, in `getAgilityContext()`, and
 * threaded down as a plain boolean.
 *
 * `throwOnError`: a 404 still returns `undefined` ("not found"), but any other
 * failure (5xx, timeout, network error, a body that isn't JSON) throws a
 * `FetchApiError`. Inside a `"use cache"` function an `undefined` would be
 * cached, so one failed request under load would become a 404 (or an empty
 * list) until the entry expires; a thrown error is not cached, and the next
 * request tries again.
 *
 * To return only some fields from a list, pass `fields` to getContentList
 * (e.g. "fields.title,fields.slug"). Names are case-sensitive.
 */
export const getAgilitySDK = (isPreview: boolean) => {

	const apiKey = isPreview
		? process.env.AGILITY_API_PREVIEW_KEY
		: process.env.AGILITY_API_FETCH_KEY

	return agility.getApi({
		guid: process.env.AGILITY_GUID,
		apiKey,
		isPreview,
		throwOnError: true,
	});

}

export default getAgilitySDK
