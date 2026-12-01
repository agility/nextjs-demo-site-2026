import { getPageTemplate } from "@/components/agility-pages"
import { type PageProps, getAgilityPage } from "@/lib/cms/getAgilityPage"
import { getAgilityContext } from "@/lib/cms/getAgilityContext"
import { getHomePath, getPrerenderPaths, getSitemapTrail } from "@/lib/cms/getSitemapNode"

import type { Metadata, ResolvingMetadata } from "next"

import { resolveAgilityMetaData } from "@/lib/cms-content/resolveAgilityMetaData"
import { notFound, permanentRedirect } from "next/navigation"
import InlineError from "@/components/InlineError"
import { locales } from "@/lib/i18n/config"
import { Container } from "@/components/container"
import { Navbar } from "@/components/header/navbar"
import { getHeaderContent } from "@/lib/cms-content/getHeaderContent"
import { buildPageJsonLd } from "@/lib/seo/buildPageJsonLd"
import { JsonLd } from "@/lib/seo/JsonLd"
import type { GeoSitemapFlat } from "@agility/geo"
import { localizeUrl } from "@/lib/i18n/localizeUrl"

// NOTE: the `revalidate` and `runtime` route segment configs were removed —
// both are rejected under `cacheComponents`. Freshness now comes from
// cacheLife("days") on each read in src/lib/cms/ plus instant tag
// invalidation from the publish webhook in /api/revalidate. "nodejs" was
// already the default runtime.

/**
 * Generate the list of pages that we want to generate a build time.
 */
export async function generateStaticParams() {

	const allPaths: { locale: string; slug: string[] }[] = [];

	// Generate paths for each locale: a list of paths from the cached sitemap
	// index (lib/cms/sitemapIndex.ts), in sitemap order, without folders and
	// redirects. Published content only: a build must never bake staging content
	// into static pages. The home node is prerendered at the locale root by
	// ../page.tsx, and its own path (/home) redirects there, so it is left out.
	// On a site with thousands of dynamic items, consider prerendering only the
	// top-level pages here and letting the rest render on first request.
	for (const locale of locales) {
		for (const path of await getPrerenderPaths(locale)) {
			allPaths.push({ locale, slug: path.split("/").slice(1) });
		}
	}

	console.log("Pre-rendering", allPaths.length, "static paths across", locales.length, "locales.");
	return allPaths;
}

/**
 * Generate metadata for this page
 */
export async function generateMetadata(
	props: PageProps,
	parent: ResolvingMetadata
): Promise<Metadata> {
	const { params } = props;
	const awaitedParams = await params;

	const { locale, sitemap, isDevelopmentMode, isPreview } = await getAgilityContext(awaitedParams.locale);
	const agilityData = await getAgilityPage({ params });
	if (!agilityData.page) return {};
	return await resolveAgilityMetaData({
		agilityData,
		locale,
		sitemap,
		isDevelopmentMode,
		isPreview,
		parent,
	});
}
export default async function Page({ params }: PageProps) {

	const agilityData = await getAgilityPage({ params });
	if (!agilityData.page) notFound();

	const AgilityPageTemplate = getPageTemplate(agilityData.pageTemplateName || "");

	//get the search params from global data (since they are added in getAgilityPage)
	const globalSearchParams = agilityData.globalData?.["searchParams"] || {};

	// The header (with the language switcher) is rendered here so it can use the
	// current page's sitemap node - pageID and, for dynamic pages, contentID -
	// to resolve the equivalent page when switching locales.
	const { locale, isPreview } = await getAgilityContext((await params).locale);
	const node = agilityData.sitemapNode;
	// Small cached reads, not the whole flat sitemap (lib/cms/getSitemapNode.ts):
	// the home node's own path, and the nodes on this page's breadcrumb trail.
	const [header, homePath] = await Promise.all([
		getHeaderContent({ locale, preview: isPreview }),
		getHomePath(locale, isPreview),
	]);
	const isHome = node.path === homePath;
	const trail = await getSitemapTrail({ locale, path: isHome ? "/" : node.path, preview: isPreview });

	// The home page is served at the locale root ("/", "/fr"), never at its own
	// sitemap path. The proxy already redirects /home; this covers any request
	// that reaches the page without going through it. See lib/cms/homePage.ts.
	const requestedSlug = ((await params).slug || []).filter((s) => s && !s.startsWith("~~~"));
	if (requestedSlug.length > 0 && isHome) {
		const query = new URLSearchParams(globalSearchParams as Record<string, string>).toString();
		permanentRedirect(localizeUrl("/", locale) + (query ? `?${query}` : ""));
	}

	// ONE schema.org @graph for the page: site entities, WebPage + breadcrumbs,
	// the editor's GEO tab JSON-LD, and content model mappings (a Post becomes a
	// BlogPosting). See lib/seo/buildPageJsonLd.ts.
	const jsonLd = buildPageJsonLd({
		agilityData,
		sitemap: trail as GeoSitemapFlat,
		homePath,
		locale,
		siteName: header?.siteName || "Galaxy Tech",
		logoUrl: header?.logo?.url,
	});

	return (
		<>
			{jsonLd && <JsonLd data={jsonLd} />}
			{header && (
				<Container>
					<Navbar
						header={header}
						locale={locale}
						locales={locales}
						pageID={node?.pageID}
						contentID={node?.contentID}
					/>
				</Container>
			)}
			<main data-agility-page={agilityData.page?.pageID} data-agility-dynamic-content={agilityData.sitemapNode.contentID}>
				{AgilityPageTemplate ? (
					<AgilityPageTemplate {...agilityData} searchParams={globalSearchParams} />
				) : (
					<InlineError message={`No template found for page template name: ${agilityData.pageTemplateName}`} />
				)}
			</main>
		</>
	);
}
