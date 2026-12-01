/**
 * The home page lives at the site root.
 *
 * In the Agility sitemap the home page is an ordinary node with its own path
 * (`/home` on this site), but it is served at `/` (and `/fr` for French). The
 * home node is the FIRST sitemap node that renders something: not a folder,
 * not a redirect. That is the node `getAgilityPage` renders for `/`.
 *
 * Every public URL built from a sitemap path maps the home node's path to `/`,
 * so canonical links, hreflang alternates, JSON-LD, sitemap.xml, llms.txt and
 * the locale switcher all agree that the home page is `/`. The proxy redirects
 * the node's own path (`/home`) to `/` with a 308.
 *
 * Renders don't call these helpers on the whole flat sitemap any more: they use
 * `getHomePath` / `toPublicPath` in ./getSitemapNode.ts, which read the home
 * path from the cached sitemap index (./sitemapIndex.ts applies the same rule).
 * These plain functions remain for code that already holds a flat sitemap
 * object (a script, or a webhook that downloaded one).
 */

interface SitemapNodeLike {
	path: string
	isFolder?: boolean
	redirect?: unknown
}

/** The home node: the first sitemap node that is neither a folder nor a redirect. */
export const findHomeNode = <T extends SitemapNodeLike>(sitemap: Record<string, T>): T | undefined =>
	Object.values(sitemap).find((node) => !node.isFolder && !node.redirect)

/**
 * The public, locale-less path for a sitemap path: `/` for the home node,
 * otherwise the path unchanged. Pass the result to `localizeUrl` to add the
 * locale prefix (`/` becomes `/fr`).
 */
export const toPublicPath = (path: string | undefined, sitemap: Record<string, SitemapNodeLike>): string => {
	if (!path || path === "/") return "/"
	return path === findHomeNode(sitemap)?.path ? "/" : path
}
