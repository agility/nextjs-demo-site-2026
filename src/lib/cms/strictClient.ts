/**
 * Make an Agility Fetch API client tell "not found" apart from "failed".
 *
 * The SDK's makeRequest (@agility/content-fetch 2.x and 3.x) swallows every error: a 404, a 5xx, a timeout and a
 * network failure all come back as `undefined`. Inside a `"use cache"` function that `undefined` is then CACHED, so
 * one failed request under load becomes a 404 page (or an empty list) that is served until the entry expires.
 *
 * This replaces makeRequest on the client: a 404 still returns `undefined`, anything else THROWS, so the render fails
 * with an error that is not cached and the next request retries.
 *
 * `fields` (optional) is added to content LIST requests as the Fetch API's `fields` parameter, e.g.
 * "fields.title,fields.slug": only those fields come back, which keeps cached list entries small. Field names are
 * case-sensitive and must match the API's casing (a wrong name returns empty `fields`, not an error). Filters, paging,
 * sort order and totalCount are unaffected. SDK 3.x supports `fields` natively; 2.x can't send it, hence this option.
 */

type ReqConfig = { baseURL: string; url: string; headers?: Record<string, string> }
type Client = { config: { fetchConfig?: Record<string, unknown>; isPreview?: boolean }; makeRequest: (req: ReqConfig) => Promise<unknown> }

export const strictClient = <T>(client: T, opts?: { fields?: string }): T => {
	const c = client as unknown as Client

	c.makeRequest = async (req: ReqConfig) => {
		let fullUrl = `${req.baseURL}${req.url}`
		if (opts?.fields && /^\/list\//.test(req.url)) {
			fullUrl += `${fullUrl.includes("?") ? (fullUrl.endsWith("&") ? "" : "&") : "?"}fields=${encodeURIComponent(opts.fields)}`
		}
		const init: RequestInit & Record<string, unknown> = {
			...(c.config.fetchConfig ?? {}),
			method: "GET",
			headers: { ...req.headers, "Content-Type": "application/json", Accept: "application/json" },
		}
		if (c.config.isPreview) {
			init.cache = "no-store"
			delete init.next
		}
		const res = await fetch(fullUrl, init)
		if (res.status === 404) return undefined
		if (!res.ok) throw new Error(`Agility Fetch API ${res.status} ${res.statusText} for ${req.url}`)
		return res.json()
	}
	return client
}
