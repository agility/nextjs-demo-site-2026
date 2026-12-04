import { DateTime } from "luxon"
import type { ContentList } from "@agility/content-fetch"
import type { ImageField } from "@agility/nextjs"
import { getContentList } from "@/lib/cms/getContentList"
import { getItemPaths } from "@/lib/cms/getSitemapNode"
import type { IPost } from "../types/IPost"
import { defaultLocale, locales } from "@/lib/i18n/config"
import { decodeHtmlEntities } from "@/lib/utils"

export interface IPostMin {

	contentID: number
	title: string
	date: string
	url: string
	category: string
	image: ImageField
	author: string
	authorImage: ImageField | null
	excerpt: string
}

interface LoadPostsProp {
	/** The sitemap channel. Post URLs come from the configured one (AGILITY_SITEMAP), which is what callers pass. */
	sitemap: string
	locale: string
	skip: number
	take: number
	/** Read staging content instead of published. */
	preview?: boolean
}

/**
 * Get a list of posts and resolve the URLs for each post from the sitemap.
 * @param param0
 * @returns
 */
export const getPostListing = async ({ locale, skip, take, preview = false }: LoadPostsProp) => {


	try {



		// get posts...
		const rawPosts: ContentList = await getContentList<IPost>({
			preview,
			referenceName: "posts",
			languageCode: locale,
			contentLinkDepth: 2,
			take,
			skip,
			locale,
			sort: "fields.postDate",
			direction: "desc",
			// only the fields read below (each post's tags and other fields are left out; linked items keep theirs).
			// Add a field here before reading it.
			fields: "fields.heading,fields.postDate,fields.content,fields.image,fields.category,fields.author",
		})

		// resolve dynamic urls: each listed post's page in the sitemap, as a small
		// cached lookup (lib/cms/getSitemapNode.ts), not the whole flat sitemap
		const dynamicUrls = await getItemPaths({
			locale,
			contentIDs: rawPosts.items.map((post) => post.contentID),
			preview,
		})

		const posts: IPostMin[] = rawPosts.items.map((post: any) => {

			const category = post.fields.category?.fields.name || "Uncategorized"
			const author = post.fields.author?.fields.name || ""
			const authorImage = post.fields.author?.fields.headShot || null
			const date = DateTime.fromJSDate(new Date(post.fields.postDate)).toFormat("LLL. dd, yyyy")
			let url = dynamicUrls[post.contentID] || "#"

			if (locale !== defaultLocale) {
				url = `/${locale}${url}`
			}

			//to get the excerpt, we can use the first 250 characters of the post "content" field
			//but we also have to convert it from HTML to plain text
			//we also want to ensure we end on a complete sentence, so we will truncate it to the last period before the 250th character
			//if there is no content, we will use an empty string
			//and append "..." to the end
			//this is a simple way to get an excerpt, but it may not be perfect
			let excerpt = post.fields.content || ""
			excerpt = excerpt.replace(/<[^>]*>/g, "") // remove HTML tags
			excerpt = decodeHtmlEntities(excerpt) // decode entities to plain text
			if (excerpt.length > 250) {
				const lastPeriodIndex = excerpt.lastIndexOf(".", 250)
				if (lastPeriodIndex !== -1) {
					excerpt = excerpt.substring(0, lastPeriodIndex + 1)
				} else {
					excerpt = excerpt.substring(0, 250) + "..."
				}
			}

			const image = post.fields.image
				? { ...post.fields.image, label: decodeHtmlEntities(post.fields.image.label) }
				: post.fields.image

			return {
				contentID: post.contentID,
				title: decodeHtmlEntities(post.fields.heading),
				date,
				url,
				category,
				image,
				author,
				authorImage,
				excerpt
			}
		})

		return {
			totalCount: rawPosts.totalCount,
			posts,
		}
	} catch (error) {
		throw new Error(`Error loading data for PostListing: ${error}`)
	}
}

