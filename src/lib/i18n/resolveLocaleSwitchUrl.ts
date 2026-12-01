import "server-only"
import { findSitemapPath, toPublicPath } from "@/lib/cms/getSitemapNode"
import { localizeUrl } from "./localizeUrl"
import { isValidLocale, locales } from "./config"

interface ResolveArgs {
	targetLocale: string
	pageID: number
	contentID?: number
	/** Read staging content instead of published. */
	preview?: boolean
}

/**
 * Resolve the equivalent URL for a page in another locale, given the current
 * page's sitemap node (pageID, plus contentID for dynamic pages).
 *
 *   - dynamic pages (a contentID is supplied): match on BOTH pageID and
 *     contentID. A dynamic page's pageID is shared across every item in the
 *     list, so the contentID pins down the specific item; both are stable
 *     across locales for properly locale-linked content.
 *   - other pages (no contentID): match on pageID alone.
 *
 * The lookup is a small cached read of the target locale's sitemap index
 * (lib/cms/getSitemapNode.ts), not the whole flat sitemap.
 *
 * @returns the target-locale URL, or `null` when no equivalent page exists.
 */
export const resolveLocaleSwitchUrl = async ({
	targetLocale,
	pageID,
	contentID,
	preview = false,
}: ResolveArgs): Promise<string | null> => {
	if (!isValidLocale(targetLocale, locales)) return null
	if (!Number.isFinite(pageID) || pageID <= 0) return null

	const targetPath = await findSitemapPath({ locale: targetLocale, pageID, contentID, preview })
	if (!targetPath) return null

	// The home node is served at the locale root, not at its own sitemap path.
	return localizeUrl(await toPublicPath(targetPath, targetLocale, preview), targetLocale)
}
