import { defaultLocale, locales, removeLocaleFromPathname, getLocaleFromPathname } from "@/lib/i18n/config"
import { localizeUrl } from "@/lib/i18n/localizeUrl"
import { getProxySitemapIndex, type SitemapIndex } from "./sitemapIndex"

/**
 * Paths this app serves itself. They are NOT in the Agility sitemap, so the
 * published-path check has to let them through — anything answered by a route
 * handler or a file convention rather than by the CMS belongs here.
 *
 * Add to this when you add a hand-written route, or it will 404 in production
 * while working perfectly in `next dev` (the check is skipped in dev).
 */
const APP_PATHS = new Set([
	"/",
	"/sitemap.xml",
	"/robots.txt",
	"/llms.txt",
	//MUST stay listed. The proxy builds its 404 body by fetching this page, and
	//that fetch goes back through the proxy — if this path were not app-owned,
	//the check would 404 it, which would fetch it again, and the request would
	//hang forever. (It did.)
	"/_not-found",
])

/** Route prefixes this app owns. */
const APP_PREFIXES = [
	"/api",    // route handlers (also excluded by the proxy matcher)
	"/_next",
]

export const isAppPath = (path: string): boolean => {
	if (APP_PATHS.has(path)) return true
	//NOTE: the path-boundary test matters. A bare `startsWith` prefix test would
	//also match any path merely STARTING with those letters — "/api-reference"
	//would be swallowed by "/api" — so require an exact match or a real "/".
	return APP_PREFIXES.some(p => path === p || path.startsWith(`${p}/`))
}

/**
 * The published sitemap index for a locale, from lib/cms/sitemapIndex.ts:
 * compact, held once per process, refreshed after a 60-second TTL (concurrent
 * requests share one download; a stale index is kept if the refresh fails).
 *
 * NOTE: this deliberately does NOT go through a `"use cache"` function.
 * `"use cache"`/`cacheTag()` only work inside a render or cache scope —
 * calling one from the proxy throws "`cacheTag()` can only be called inside a
 * \"use cache\" function". So the proxy keeps its own index.
 *
 * The TTL is the main freshness mechanism here (revalidateTag cannot reach
 * module scope; /api/revalidate drops this process's index, but other
 * instances wait for the TTL), so a page published in the CMS becomes
 * reachable within the TTL at worst. Keep it short.
 *
 * Undefined if Agility is unreachable and there is no index yet (fail open).
 */
const getEntry = async (locale: string): Promise<SitemapIndex | undefined> => {
	try {
		return await getProxySitemapIndex(locale)
	} catch (error) {
		console.error("Could not load the sitemap to validate paths — failing open.", error)
		return undefined
	}
}

/** Split a request path into its locale and the locale-less sitemap path. */
const splitLocale = (pathname: string) => {
	const localePrefix = getLocaleFromPathname(pathname, locales)
	const locale = localePrefix || defaultLocale
	const path = localePrefix ? (removeLocaleFromPathname(pathname, localePrefix) || "/") : pathname
	return { locale, path }
}

/**
 * Where to redirect a request for the home node's own sitemap path.
 *
 * The home page is served at the locale root (see ./homePage.ts), so `/home`
 * goes to `/` and `/fr/home` to `/fr`. Returns null for every other path.
 */
export const homePageRedirect = async (pathname: string): Promise<string | null> => {
	const { locale, path } = splitLocale(pathname)
	if (path === "/") return null

	const entry = await getEntry(locale)
	if (!entry?.homePath) return null

	return path.replace(/\/$/, "") === entry.homePath ? localizeUrl("/", locale) : null
}

/**
 * Is this a path the CMS publishes?
 *
 * Returns true for anything this app owns, anything in the published flat
 * sitemap, and — deliberately — for EVERYTHING if Agility cannot be reached.
 * Failing open means a CMS outage degrades to the old soft-404 behaviour
 * rather than taking the whole site offline.
 */
export const isPublishedPath = async (pathname: string): Promise<boolean> => {

	if (isAppPath(pathname)) return true

	//strip the locale prefix — the sitemap stores locale-less paths
	const { locale, path } = splitLocale(pathname)

	if (path === "/") return true

	//fail open: no entry means Agility could not be reached
	const entry = await getEntry(locale)
	if (!entry) return true

	//tolerate a trailing slash
	return entry.has(path) || entry.has(path.replace(/\/$/, ""))
}
