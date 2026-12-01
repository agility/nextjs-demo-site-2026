import "server-only";

import agility from '@agility/content-fetch'
import { strictClient } from './strictClient'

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
 * The client is strict (./strictClient.ts): a failed request throws instead of
 * coming back as `undefined`, so an API error is never cached as a 404.
 * `opts.fields` makes list reads return only those fields.
 */
export const getAgilitySDK = (isPreview: boolean, opts?: { fields?: string }) => {

	const apiKey = isPreview
		? process.env.AGILITY_API_PREVIEW_KEY
		: process.env.AGILITY_API_FETCH_KEY

	return strictClient(agility.getApi({
		guid: process.env.AGILITY_GUID,
		apiKey,
		isPreview
	}), opts);

}

export default getAgilitySDK
