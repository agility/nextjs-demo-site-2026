import "server-only";

import { cache } from "react"
import { cacheLife, cacheTag } from "next/cache"
import { connection } from "next/server"
import { getPublishedSitemapIndex, loadSitemapIndex, type SitemapIndex, type SitemapNode } from "./sitemapIndex"

/**
 * Sitemap reads for renders: one node, one path or a short list per call, NEVER the whole flat sitemap.
 * See ./sitemapIndex.ts for why.
 *
 * Published reads:
 * - `sitemapVersion(locale)` is a tiny cached token under the sitemap tag (`agility-sitemap-flat-{locale}`, a CONTRACT
 *   with /api/revalidate). When the publish webhook revalidates that tag, the next read gets a new token.
 * - Each lookup is a small `"use cache"` entry keyed by (locale, ..., token), under the same tag. A miss reads the
 *   in-process index for that token, which is downloaded at most once per process per token.
 * So freshness is the same as caching the whole flat sitemap under that tag: instant on a publish webhook, otherwise
 * cacheLife("days"). The difference is that a render decodes a few hundred bytes instead of the whole sitemap.
 *
 * Preview reads skip the Next cache (`connection()`) and download the sitemap fresh, once per request (React `cache`),
 * so an editor's new page shows up immediately.
 */

const tag = (locale: string) => cacheTag(`agility-sitemap-flat-${locale}`)

const sitemapVersion = async (locale: string): Promise<string> => {
	"use cache"
	tag(locale)
	cacheLife("days")
	return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
}

const publishedIndex = async (locale: string, version: string) => getPublishedSitemapIndex(locale, version)

/** One preview download per request, shared by every lookup in that request. */
const previewIndex = cache((locale: string): Promise<SitemapIndex> => loadSitemapIndex(locale, true))

/** Run `fn` against the right index: preview (fresh, per request) or published (cached by version). */
const withIndex = async <T>(locale: string, preview: boolean, published: (version: string) => Promise<T>, fn: (index: SitemapIndex) => T): Promise<T> => {
	if (preview) {
		await connection()
		return fn(await previewIndex(locale))
	}
	return published(await sitemapVersion(locale))
}

/* ---------- the node a request path renders ---------- */

const lookup = (index: SitemapIndex, path: string): SitemapNode | null => (path === "/" ? index.homeNode : index.get(path)) ?? null

const cachedNode = async (locale: string, path: string, version: string) => {
	"use cache"
	tag(locale)
	cacheLife("days")
	return lookup(await publishedIndex(locale, version), path)
}

/** The sitemap node stored at exactly this path ("/" is the home node), or null. */
export const getSitemapNode = ({ locale, path, preview = false }: { locale: string; path: string; preview?: boolean }) =>
	withIndex(locale, preview, (v) => cachedNode(locale, path, v), (index) => lookup(index, path))

/* ---------- the home node ---------- */

const cachedHomePath = async (locale: string, version: string) => {
	"use cache"
	tag(locale)
	cacheLife("days")
	return (await publishedIndex(locale, version)).homePath ?? null
}

/** The home node's own sitemap path (e.g. "/home"). It is served at the locale root (see ./homePage.ts). */
export const getHomePath = (locale: string, preview = false): Promise<string | null> =>
	withIndex(locale, preview, (v) => cachedHomePath(locale, v), (index) => index.homePath ?? null)

/** The public, locale-less path for a sitemap path: "/" for the home node, otherwise unchanged. */
export const toPublicPath = async (path: string | undefined, locale: string, preview = false): Promise<string> => {
	if (!path || path === "/") return "/"
	return path === (await getHomePath(locale, preview)) ? "/" : path
}

/* ---------- finding a page by ID ---------- */

const cachedFindPath = async (locale: string, pageID: number, contentID: number | null, version: string) => {
	"use cache"
	tag(locale)
	cacheLife("days")
	return (await publishedIndex(locale, version)).find(pageID, contentID ?? undefined)?.path ?? null
}

/** The stored path of the first node for a pageID (and contentID, for a dynamic page) in a locale, or null. */
export const findSitemapPath = ({ locale, pageID, contentID, preview = false }: { locale: string; pageID: number; contentID?: number; preview?: boolean }) =>
	withIndex(locale, preview, (v) => cachedFindPath(locale, pageID, contentID ?? null, v), (index) => index.find(pageID, contentID)?.path ?? null)

const cachedItemPaths = async (locale: string, contentIDs: number[], version: string) => {
	"use cache"
	tag(locale)
	cacheLife("days")
	const index = await publishedIndex(locale, version)
	return Object.fromEntries(contentIDs.map((id) => [id, index.lastPathForContentID(id) ?? null])) as Record<number, string | null>
}

/** The sitemap path of each content item's dynamic page (the last node with that contentID), or null. */
export const getItemPaths = ({ locale, contentIDs, preview = false }: { locale: string; contentIDs: number[]; preview?: boolean }) =>
	withIndex(locale, preview, (v) => cachedItemPaths(locale, contentIDs, v), (index) =>
		Object.fromEntries(contentIDs.map((id) => [id, index.lastPathForContentID(id) ?? null])) as Record<number, string | null>)

/* ---------- small node lists ---------- */

const cachedTrail = async (locale: string, path: string, version: string) => {
	"use cache"
	tag(locale)
	cacheLife("days")
	return (await publishedIndex(locale, version)).trail(path)
}

/** The nodes on a path's breadcrumb trail, as a small flat sitemap (for @agility/geo breadcrumbs). */
export const getSitemapTrail = ({ locale, path, preview = false }: { locale: string; path: string; preview?: boolean }) =>
	withIndex(locale, preview, (v) => cachedTrail(locale, path, v), (index) => index.trail(path))

export interface ListedPage {
	/** the flat sitemap's key (normally the same as `path`) */
	key: string
	title: string
	path: string
	/** "/" for the home node (`key` or `path` is the home path), otherwise unchanged */
	publicKey: string
	publicPath: string
	/** `visible.sitemap` is truthy */
	inSitemap: boolean
	/** `visible.sitemap` is not explicitly false */
	notHidden: boolean
}

const listPages = (index: SitemapIndex): ListedPage[] => {
	const out: ListedPage[] = []
	const pub = (p: string) => (!p || p === "/" || p === index.homePath ? "/" : p)
	for (const [key, node] of index.entries()) {
		if (node.isFolder || node.redirect) continue
		out.push({
			key,
			title: node.title,
			path: node.path,
			publicKey: pub(key),
			publicPath: pub(node.path),
			inSitemap: Boolean(node.visible?.sitemap),
			notHidden: node.visible?.sitemap !== false,
		})
	}
	return out
}

const cachedPages = async (locale: string, version: string) => {
	"use cache"
	tag(locale)
	cacheLife("days")
	return listPages(await publishedIndex(locale, version))
}

/**
 * Every published page and dynamic item that renders (not folders or redirects), in sitemap order, with just the
 * fields sitemap.xml, llms.txt and the MCP page list use. Published only.
 */
export const getPublishedPages = async (locale: string): Promise<ListedPage[]> => cachedPages(locale, await sitemapVersion(locale))

const cachedPrerenderPaths = async (locale: string, version: string) => {
	"use cache"
	tag(locale)
	cacheLife("days")
	const index = await publishedIndex(locale, version)
	const out: string[] = []
	for (const node of index.nodes()) {
		if (node.redirect !== null || node.isFolder === true || node.path === index.homePath) continue
		out.push(node.path)
	}
	return out
}

/** Paths to prerender at build: every node that renders, except folders, redirects and the home node's own path. */
export const getPrerenderPaths = async (locale: string): Promise<string[]> => cachedPrerenderPaths(locale, await sitemapVersion(locale))
