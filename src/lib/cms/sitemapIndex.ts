import agility from "@agility/content-fetch"

/**
 * A compact, lossless, in-process index of the Agility flat sitemap.
 *
 * WHY: the flat sitemap lists every page AND every item of every dynamic list page. A site with a large archive can
 * reach tens of thousands of nodes and many megabytes: a large legacy magazine site had 2,000 articles under 15
 * dynamic list pages, which made 30,000 nodes and 13.5 MB of JSON. Reading the whole sitemap in a render is expensive
 * because Next's default `"use cache"` handler stores each entry as a serialized stream and decodes a NEW object on
 * every hit: a few reads per request means a few full copies per request, and under load that runs serverless
 * functions out of memory.
 *
 * So the sitemap is downloaded once, reduced to this index (each dynamic item's text stored once, plus per-section
 * exceptions) and the raw JSON is dropped. Renders read single nodes through small cached lookups (./getSitemapNode.ts),
 * and the proxy's published-path check uses the same index (./publishedPaths.ts).
 *
 * Lossless and order-preserving: a dynamic node that doesn't fit its section's shape is kept whole, every node keeps
 * its position, and `nodes()` yields the original sitemap exactly, in order. `find` returns the first match and
 * `lastPathForContentID` the last, as `Object.values(sitemap).find(...)` and a forEach-overwrite would.
 *
 * Plain module: no Next.js cache calls, so the proxy can use it too.
 */

export interface SitemapNode {
	title: string
	name: string
	pageID: number
	contentID?: number
	menuText: string
	visible: { menu: boolean; sitemap: boolean }
	path: string
	redirect: unknown
	isFolder: boolean
	[key: string]: unknown
}

type ItemText = { title: string; name: string; menuText: string }

interface Section {
	parent: string
	pageID: number
	visible: SitemapNode["visible"]
	/** lower-cased item name -> contentID, in sitemap order */
	members: Map<string, number>
	/** each member's position in the original sitemap, aligned with `members` insertion order */
	orders: number[]
	/** per-section exceptions to the shared item text */
	overrides: Map<number, Partial<ItemText>>
	/** contentIDs already in this section: a second node for the same item is stored whole, so overrides stay per item */
	ids: Set<number>
}

const parentOf = (path: string) => {
	const i = path.lastIndexOf("/")
	return i > 0 ? path.slice(0, i) : ""
}

const pushTo = <K, V>(map: Map<K, V[]>, key: K, value: V) => {
	const list = map.get(key)
	if (list) list.push(value)
	else map.set(key, [value])
}

export class SitemapIndex {
	/** Ordinary nodes (pages, folders, redirects, and any dynamic node that doesn't fit its section), by stored path */
	private pages = new Map<string, { node: SitemapNode; order: number }>()
	/** lower-cased key -> keys of ordinary nodes, in sitemap order */
	private pagesLower = new Map<string, string[]>()
	/** lower-cased node.path -> keys of ordinary nodes, in sitemap order (the key is normally the path; not always) */
	private pagesPathLower = new Map<string, string[]>()
	/** Dynamic list sections by stored parent path */
	private sections = new Map<string, Section>()
	/** lower-cased parent path -> stored parent paths, in first-seen order */
	private sectionsLower = new Map<string, string[]>()
	/** Shared item text per contentID (first section seen) */
	private items = new Map<number, ItemText>()
	/** contentID -> key (path) of the LAST node with that contentID (resolving item URLs, as a forEach-overwrite does) */
	private lastByContentID = new Map<number, string>()
	/** The home node's path: the first node that is neither a folder nor a redirect */
	readonly homePath: string | undefined
	/** Number of nodes in the original sitemap */
	readonly size: number

	constructor(raw: Record<string, SitemapNode> | null | undefined) {
		let home: string | undefined
		let order = 0
		for (const [key, node] of Object.entries(raw ?? {})) {
			if (home === undefined && !node.isFolder && !node.redirect) home = node.path
			if (!this.addDynamic(key, node, order)) {
				this.pages.set(key, { node, order })
				pushTo(this.pagesLower, key.toLowerCase(), key)
				if (typeof node.path === "string") pushTo(this.pagesPathLower, node.path.toLowerCase(), key)
			}
			if (typeof node.contentID === "number") this.lastByContentID.set(node.contentID, key)
			order++
		}
		this.homePath = home
		this.size = order
	}

	/** Store a dynamic item node in its section. False when it doesn't fit (it is then stored whole). */
	private addDynamic(key: string, node: SitemapNode, order: number): boolean {
		const contentID = node.contentID
		if (!(typeof contentID === "number" && contentID > 0) || node.isFolder !== false || node.redirect !== null) return false
		const parent = parentOf(key)
		if (!parent || key !== node.path || key !== `${parent}/${node.name}`) return false
		const keys = Object.keys(node)
		if (keys.length !== 9 || typeof node.visible !== "object" || node.visible === null || Object.keys(node.visible ?? {}).length !== 2) return false

		let section = this.sections.get(parent)
		if (!section) {
			section = { parent, pageID: node.pageID, visible: { menu: node.visible.menu, sitemap: node.visible.sitemap }, members: new Map(), orders: [], overrides: new Map(), ids: new Set() }
			this.sections.set(parent, section)
			pushTo(this.sectionsLower, parent.toLowerCase(), parent)
		}
		const lowerName = node.name.toLowerCase()
		if (
			node.pageID !== section.pageID ||
			node.visible.menu !== section.visible.menu ||
			node.visible.sitemap !== section.visible.sitemap ||
			section.members.has(lowerName) ||
			section.ids.has(contentID) ||
			// the rebuilt node uses the Fetch API's key order; anything else is stored whole
			keys.join() !== "title,name,pageID,menuText,visible,path,redirect,isFolder,contentID" ||
			Object.keys(node.visible).join() !== "menu,sitemap"
		)
			return false

		const shared = this.items.get(contentID)
		if (!shared) {
			this.items.set(contentID, { title: node.title, name: node.name, menuText: node.menuText })
		} else {
			const diff: Partial<ItemText> = {}
			if (shared.title !== node.title) diff.title = node.title
			if (shared.name !== node.name) diff.name = node.name
			if (shared.menuText !== node.menuText) diff.menuText = node.menuText
			if (Object.keys(diff).length) section.overrides.set(contentID, diff)
		}
		section.members.set(lowerName, contentID)
		section.ids.add(contentID)
		section.orders.push(order)
		return true
	}

	private build(section: Section, contentID: number): SitemapNode {
		const text = { ...this.items.get(contentID)!, ...section.overrides.get(contentID) }
		// same key order as the Fetch API, so a rebuilt node is identical to the original
		return {
			title: text.title,
			name: text.name,
			pageID: section.pageID,
			menuText: text.menuText,
			visible: { menu: section.visible.menu, sitemap: section.visible.sitemap },
			path: `${section.parent}/${text.name}`,
			redirect: null,
			isFolder: false,
			contentID,
		}
	}

	/** The node stored at exactly this path. */
	get(path: string): SitemapNode | undefined {
		const page = this.pages.get(path)
		if (page) return page.node
		const parent = parentOf(path)
		const section = this.sections.get(parent)
		if (!section) return undefined
		const contentID = section.members.get(path.slice(parent.length + 1).toLowerCase())
		if (contentID === undefined) return undefined
		const node = this.build(section, contentID)
		return node.path === path ? node : undefined
	}

	/**
	 * Every node matching case-insensitively, in sitemap order: by its flat-sitemap key (`by: "key"`, as page routing
	 * looks nodes up) or by its `path` field (`by: "path"`, as @agility/geo does). The two differ only when a key
	 * isn't the node's path.
	 */
	private allLower(path: string, by: "key" | "path" = "key"): { node: SitemapNode; order: number }[] {
		const lower = path.toLowerCase()
		const out: { node: SitemapNode; order: number }[] = []
		for (const stored of (by === "key" ? this.pagesLower : this.pagesPathLower).get(lower) ?? []) out.push(this.pages.get(stored)!)
		const name = lower.slice(lower.lastIndexOf("/") + 1)
		for (const parent of this.sectionsLower.get(parentOf(lower)) ?? []) {
			const section = this.sections.get(parent)!
			let i = 0
			for (const [memberName, contentID] of section.members) {
				if (memberName === name) out.push({ node: this.build(section, contentID), order: section.orders[i] })
				i++
			}
		}
		return out.sort((a, b) => a.order - b.order)
	}

	/** The node at this path: exact match first, then the first case-insensitive match. */
	resolve(path: string): SitemapNode | undefined {
		return this.get(path) ?? this.allLower(path)[0]?.node
	}

	/** Is there a node at exactly this path? Cheap: builds nothing. */
	has(path: string): boolean {
		if (this.pages.has(path)) return true
		const parent = parentOf(path)
		const section = this.sections.get(parent)
		if (!section) return false
		const contentID = section.members.get(path.slice(parent.length + 1).toLowerCase())
		return contentID !== undefined && this.build(section, contentID).path === path
	}

	get homeNode(): SitemapNode | undefined {
		return this.homePath === undefined ? undefined : this.get(this.homePath)
	}

	/** The FIRST node (in sitemap order) for a pageID, and for a contentID too when given. */
	find(pageID: number, contentID?: number): SitemapNode | undefined {
		let best: { node: SitemapNode; order: number } | undefined
		for (const entry of this.pages.values()) {
			if (entry.node.pageID === pageID && (contentID == null || entry.node.contentID === contentID)) {
				best = entry
				break
			}
		}
		for (const section of this.sections.values()) {
			if (section.pageID !== pageID) continue
			let i = 0
			for (const id of section.members.values()) {
				if (contentID == null || id === contentID) {
					if (!best || section.orders[i] < best.order) best = { node: this.build(section, id), order: section.orders[i] }
					break
				}
				i++
			}
		}
		return best?.node
	}

	/** The path of the LAST node (in sitemap order) with this contentID. */
	lastPathForContentID(contentID: number): string | undefined {
		return this.lastByContentID.get(contentID)
	}

	/**
	 * The nodes on a path's breadcrumb trail ("/a", "/a/b", "/a/b/c"), matched case-insensitively, in sitemap order, as a
	 * small flat sitemap. Enough for @agility/geo's breadcrumbs, which need only the ancestors and the page itself.
	 */
	trail(path: string): Record<string, SitemapNode> {
		const segments = path.trim().replace(/\/+$/, "").split("/").filter(Boolean)
		const found: { node: SitemapNode; order: number }[] = []
		let current = ""
		for (const segment of segments) {
			current += `/${segment}`
			found.push(...this.allLower(current, "path"))
		}
		const out: Record<string, SitemapNode> = {}
		for (const { node } of found.sort((a, b) => a.order - b.order)) out[node.path] = node
		return out
	}

	/**
	 * Every [key, node] pair, in the original sitemap order (the key is the flat sitemap's object key, normally the
	 * node's path). Builds nodes lazily; don't collect them all at once on a large site.
	 */
	*entries(): Generator<[string, SitemapNode]> {
		// merge the ordinary nodes and each section's members by their original position
		type Head = { key: string; node: SitemapNode; order: number }
		type Cursor = { next: () => Head | undefined; head?: Head }
		const cursors: Cursor[] = []
		const pageIt = this.pages.entries()
		cursors.push({
			next: () => {
				const r = pageIt.next()
				return r.done ? undefined : { key: r.value[0], node: r.value[1].node, order: r.value[1].order }
			},
		})
		for (const section of this.sections.values()) {
			const memberIt = section.members.values()
			let i = 0
			cursors.push({
				next: () => {
					const r = memberIt.next()
					if (r.done) return undefined
					const node = this.build(section, r.value)
					return { key: node.path, node, order: section.orders[i++] }
				},
			})
		}
		for (const c of cursors) c.head = c.next()
		for (;;) {
			let min: Cursor | undefined
			for (const c of cursors) if (c.head && (!min || c.head.order < min.head!.order)) min = c
			if (!min) return
			yield [min.head!.key, min.head!.node]
			min.head = min.next()
		}
	}

	/** Every node, in the original sitemap order. */
	*nodes(): Generator<SitemapNode> {
		for (const [, node] of this.entries()) yield node
	}
}

/* ---------- loading ---------- */

/** Download a locale's flat sitemap and index it. Throws when Agility can't be reached. */
export const loadSitemapIndex = async (locale: string, preview: boolean): Promise<SitemapIndex> => {
	// throwOnError: a failed download throws (see getAgilitySDK.ts), so it is never indexed as an empty sitemap
	const client = agility.getApi({
		guid: process.env.AGILITY_GUID,
		apiKey: preview ? process.env.AGILITY_API_PREVIEW_KEY : process.env.AGILITY_API_FETCH_KEY,
		isPreview: preview,
		throwOnError: true,
	})
	// callers memoise the index: keep the (possibly large) response out of Next's fetch cache
	client.config.fetchConfig = { cache: "no-store" }
	const raw = (await client.getSitemapFlat({ channelName: process.env.AGILITY_SITEMAP || "website", languageCode: locale })) as Record<string, SitemapNode> | null
	// The Fetch API returns null for a sitemap it hasn't synced yet (a newly enabled instance): an empty index.
	return new SitemapIndex(raw)
}

interface Entry {
	index: SitemapIndex
	/** the version token it was loaded for (renders), or undefined (proxy) */
	version?: string
	expires: number
}

const entries = new Map<string, Entry>()
const inFlight = new Map<string, Promise<SitemapIndex>>()

const load = (key: string, locale: string, version: string | undefined, ttlMs: number): Promise<SitemapIndex> => {
	const flightKey = `${key}:${version ?? ""}`
	let p = inFlight.get(flightKey)
	if (!p) {
		p = loadSitemapIndex(locale, false)
			.then((index) => {
				entries.set(key, { index, version, expires: Date.now() + ttlMs })
				return index
			})
			.finally(() => inFlight.delete(flightKey))
		inFlight.set(flightKey, p)
	}
	return p
}

/**
 * The published index for a version token (see getSitemapNode.ts): reused while the token is unchanged, downloaded
 * again (once per process) when it changes. The token lives in the Next cache under the sitemap tag, so a publish
 * webhook that revalidates the tag gives every instance a new token and a fresh index.
 */
export const getPublishedSitemapIndex = async (locale: string, version: string): Promise<SitemapIndex> => {
	const key = `render:${locale}`
	const entry = entries.get(key)
	if (entry && entry.version === version) return entry.index
	return load(key, locale, version, Number.POSITIVE_INFINITY)
}

/**
 * The published index for the proxy, which can't use the Next cache: reloaded after a 60-second TTL (concurrent
 * requests share one download). If the reload fails, the previous index is kept; with no index at all it throws.
 * A page published in the CMS becomes reachable through the proxy within the TTL at worst.
 */
const PROXY_TTL_MS = 60_000
export const getProxySitemapIndex = async (locale: string): Promise<SitemapIndex> => {
	const key = `proxy:${locale}`
	const entry = entries.get(key)
	if (entry && entry.expires >= Date.now()) return entry.index
	try {
		return await load(key, locale, undefined, PROXY_TTL_MS)
	} catch (error) {
		if (entry) {
			console.error("Sitemap refresh failed; keeping the previous index.", error)
			return entry.index
		}
		throw error
	}
}

/**
 * Drop this process's indexes for a locale (all locales when omitted). Called by the publish webhook so the instance
 * that receives it refreshes immediately. Other instances refresh through the version token (renders) or the TTL (proxy).
 */
export const invalidateSitemapIndex = (locale?: string) => {
	for (const key of [...entries.keys()]) if (!locale || key.endsWith(`:${locale}`)) entries.delete(key)
}
