/**
 * Offline check of src/lib/cms/sitemapIndex.ts: builds a synthetic flat sitemap with the shapes a large site has
 * (the same items under several dynamic list pages, folders, redirects, case variants, a per-section text override,
 * duplicates that don't fit a section) and asserts the index rebuilds every node exactly, in order.
 *
 *   npx tsx scripts/test-sitemap-index.ts            # synthetic sitemap, no keys needed
 *   npx tsx scripts/test-sitemap-index.ts live       # also checks each configured locale's live sitemap (.env.local)
 */
import assert from "node:assert/strict"
import { readFileSync, existsSync } from "node:fs"
import { SitemapIndex, type SitemapNode } from "../src/lib/cms/sitemapIndex"

const node = (n: Partial<SitemapNode> & { path: string }): SitemapNode => ({
	title: n.title ?? n.path,
	name: n.name ?? n.path.split("/").pop()!,
	pageID: n.pageID ?? 1,
	menuText: n.menuText ?? n.title ?? n.path,
	visible: n.visible ?? { menu: true, sitemap: true },
	path: n.path,
	redirect: n.redirect ?? null,
	isFolder: n.isFolder ?? false,
	...(n.contentID !== undefined ? { contentID: n.contentID } : {}),
})

const synthetic = (): Record<string, SitemapNode> => {
	const raw: Record<string, SitemapNode> = {}
	const add = (n: SitemapNode, key = n.path) => (raw[key] = n)
	add(node({ path: "/folder", isFolder: true, pageID: 0 }))
	add(node({ path: "/home", pageID: 2 }))
	add(node({ path: "/About-Us", pageID: 3 }))
	add(node({ path: "/about-us", pageID: 4 })) // a case variant of another page
	add(node({ path: "/old", pageID: 5, redirect: { url: "/home", target: "_self" } }))
	add(node({ path: "/blog", pageID: 6 }))
	const sections = [
		{ parent: "/blog", pageID: 10, visible: { menu: false, sitemap: true } },
		{ parent: "/news", pageID: 11, visible: { menu: false, sitemap: false } },
		{ parent: "/archive", pageID: 12, visible: { menu: false, sitemap: false } },
	]
	for (let i = 1; i <= 50; i++) {
		for (const s of sections) {
			const title = `Post ${i}`
			add(node({ path: `${s.parent}/post-${i}`, name: `post-${i}`, title, menuText: s.parent === "/archive" ? ` ${title}` : title, pageID: s.pageID, contentID: 100 + i, visible: s.visible }))
		}
		if (i === 25) add(node({ path: "/contact", pageID: 7 })) // a page in the middle of the items
	}
	// doesn't fit its section: a different pageID, a duplicate name in another case, an extra key, a mismatched key
	add(node({ path: "/blog/odd-one", pageID: 99, contentID: 500 }))
	add(node({ path: "/blog/POST-1", name: "POST-1", pageID: 10, contentID: 101, visible: { menu: false, sitemap: true } }))
	add({ ...node({ path: "/blog/extra", pageID: 10, contentID: 501, visible: { menu: false, sitemap: true } }), extra: true })
	add(node({ path: "/blog/keyed", pageID: 10, contentID: 502, visible: { menu: false, sitemap: true } }), "/blog/keyed-differently")
	// the same item twice in one section under different names (an old slug), plus in another section
	add(node({ path: "/a", pageID: 20 }))
	add(node({ path: "/a/x", pageID: 21, contentID: 5, title: "X", menuText: "X" }))
	add(node({ path: "/a/x-old", pageID: 21, contentID: 5, title: "X (old)", menuText: "Old X" }))
	add(node({ path: "/b/x", pageID: 22, contentID: 5, title: "X", menuText: "X" }))
	add(node({ path: "/a/y", pageID: 21, contentID: 6, title: "Y", menuText: "Y" }))
	return raw
}

const check = (label: string, raw: Record<string, SitemapNode>) => {
	const index = new SitemapIndex(raw)
	const keys = Object.keys(raw)
	assert.equal(index.size, keys.length, `${label}: size`)

	// every node, exactly, by get()
	for (const key of keys) {
		const original = raw[key]
		if (key === original.path) assert.deepEqual(index.get(key), original, `${label}: get(${key})`)
		assert.equal(index.has(key), true, `${label}: has(${key})`)
	}

	// entries() rebuilds the whole sitemap, in order, keys included
	const rebuilt = [...index.entries()]
	assert.deepEqual(rebuilt.map(([k]) => k), keys, `${label}: entries() order`)
	assert.equal(JSON.stringify(Object.fromEntries(rebuilt)), JSON.stringify(raw), `${label}: entries() content`)

	// the home node: the first node that is neither a folder nor a redirect
	assert.equal(index.homePath, Object.values(raw).find((n) => !n.isFolder && !n.redirect)?.path, `${label}: homePath`)

	// find: the FIRST match, as Object.values(sitemap).find(...)
	const pageIDs = new Set(Object.values(raw).map((n) => n.pageID))
	for (const n of Object.values(raw)) {
		const expectFirst = (pageID: number, contentID?: number) =>
			Object.values(raw).find((x) => (contentID != null ? x.pageID === pageID && x.contentID === contentID : x.pageID === pageID))
		assert.deepEqual(index.find(n.pageID, n.contentID), expectFirst(n.pageID, n.contentID), `${label}: find(${n.pageID}, ${n.contentID})`)
	}
	for (const id of pageIDs) assert.deepEqual(index.find(id), Object.values(raw).find((x) => x.pageID === id), `${label}: find(${id})`)

	// lastPathForContentID: the LAST key with that contentID, as a forEach-overwrite
	const last = new Map<number, string>()
	for (const key of keys) if (typeof raw[key].contentID === "number") last.set(raw[key].contentID!, key)
	for (const [id, key] of last) assert.equal(index.lastPathForContentID(id), key, `${label}: lastPathForContentID(${id})`)

	// resolve: exact key first, then the first case-insensitive key match
	for (const key of keys) {
		const upper = key.toUpperCase()
		const exact = raw[upper]
		const firstCi = keys.find((k) => k.toLowerCase() === key.toLowerCase())
		assert.deepEqual(index.resolve(upper), exact ?? (firstCi ? raw[firstCi] : undefined), `${label}: resolve(${upper})`)
	}

	// trail: every node on the path's breadcrumb trail (case-insensitive), in sitemap order
	for (const key of keys.slice(0, 200)) {
		const prefixes = new Set<string>()
		let cur = ""
		for (const seg of key.split("/").filter(Boolean)) prefixes.add((cur += `/${seg}`).toLowerCase())
		const expected = Object.values(raw).filter((x) => prefixes.has(x.path.toLowerCase()))
		assert.deepEqual(Object.values(index.trail(key)), expected, `${label}: trail(${key})`)
	}

	assert.equal(index.get("/no-such-page"), undefined)
	assert.equal(index.has("/no-such-page"), false)
	console.log(`ok  ${label}: ${keys.length} nodes`)
}

check("synthetic", synthetic())
check("empty", {})

const live = async () => {
	if (!existsSync(".env.local")) throw new Error("live: no .env.local")
	const env = Object.fromEntries(
		readFileSync(".env.local", "utf8")
			.split(/\r?\n/)
			.filter((l) => /^[A-Z_]+=/.test(l))
			.map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^["']|["']$/g, "")])
	)
	const { default: agility } = await import("@agility/content-fetch")
	const client = agility.getApi({ guid: env.AGILITY_GUID, apiKey: env.AGILITY_API_FETCH_KEY, isPreview: false })
	for (const locale of (env.AGILITY_LOCALES || "en-us").split(",").map((l) => l.trim())) {
		const raw = (await client.getSitemapFlat({ channelName: env.AGILITY_SITEMAP || "website", languageCode: locale })) as Record<string, SitemapNode>
		check(`live ${locale}`, raw ?? {})
	}
}

if (process.argv[2] === "live") {
	live().catch((error) => {
		console.error(error)
		process.exit(1)
	})
}
