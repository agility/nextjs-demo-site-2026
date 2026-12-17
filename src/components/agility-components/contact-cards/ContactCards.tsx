import { Container } from "@/components/container"
import { getContentItem } from "@/lib/cms/getContentItem"
import { getContentList } from "@/lib/cms/getContentList"
import type { ContentItem, UnloadedModuleProps } from "@agility/nextjs"
import { clsx } from "clsx"

interface IContactCards {
	heading: string
	description?: string
	showDivider?: string | boolean
	cards: { referencename: string }
}

interface IContactCard {
	title: string
	email?: string
	phone?: string
	address?: string
}

// Agility returns Boolean fields as the string "true"/"false".
const isTrue = (value?: string | boolean) => value === true || value === "true"

const toTelHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`

function ContactCard({ card }: { card: ContentItem<IContactCard> }) {
	const {
		contentID,
		fields: { title, email, phone, address },
	} = card

	const addressLines = (address ?? "")
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter(Boolean)

	return (
		<div className="rounded-2xl bg-gray-50 p-10 dark:bg-white/5" data-agility-component={contentID}>
			<h3 className="text-base/7 font-semibold text-gray-950 dark:text-white" data-agility-field="title">
				{title}
			</h3>
			{(email || phone) && (
				<dl className="mt-3 space-y-1 text-sm/6 text-gray-600 dark:text-gray-400">
					{email && (
						<div>
							<dt className="sr-only">Email</dt>
							<dd>
								<a
									href={`mailto:${email}`}
									className="font-semibold text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300"
									data-agility-field="email"
								>
									{email}
								</a>
							</dd>
						</div>
					)}
					{phone && (
						<div className="mt-1">
							<dt className="sr-only">Phone number</dt>
							<dd>
								<a href={toTelHref(phone)} className="hover:text-gray-950 dark:hover:text-white" data-agility-field="phone">
									{phone}
								</a>
							</dd>
						</div>
					)}
				</dl>
			)}
			{addressLines.length > 0 && (
				<address
					className="mt-3 space-y-1 text-sm/6 text-gray-600 not-italic dark:text-gray-400"
					data-agility-field="address"
				>
					{addressLines.map((line, i) => (
						<p key={i}>{line}</p>
					))}
				</address>
			)}
		</div>
	)
}

/**
 * Contact Cards: a heading and description on the left, a two-column grid of
 * contact or location cards on the right. Stack several on a page (e.g. "Get in
 * touch" then "Locations") and turn on Show Divider for the later ones.
 */
export const ContactCards = async ({ module, languageCode, isPreview }: UnloadedModuleProps) => {
	const {
		fields: { heading, description, showDivider, cards },
		contentID,
	} = await getContentItem<IContactCards>({
		preview: isPreview,
		contentID: module.contentid,
		languageCode,
	})

	const cardList = cards?.referencename
		? await getContentList<IContactCard>({
				preview: isPreview,
				referenceName: cards.referencename,
				languageCode,
				take: 30,
			})
		: { items: [] as ContentItem<IContactCard>[] }

	return (
		<Container className="py-16 sm:py-24" data-agility-component={contentID}>
			<div
				className={clsx(
					"grid grid-cols-1 gap-10 lg:grid-cols-3",
					isTrue(showDivider) && "border-t border-gray-100 pt-16 sm:pt-24 dark:border-white/10",
				)}
			>
				<div>
					<h2
						className="text-4xl font-semibold tracking-tight text-pretty text-gray-950 dark:text-white"
						data-agility-field="heading"
					>
						{heading}
					</h2>
					{description && (
						<p className="mt-4 text-base/7 text-gray-600 dark:text-gray-400" data-agility-field="description">
							{description}
						</p>
					)}
				</div>
				<div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:col-span-2 lg:gap-8">
					{cardList.items.map((card) => (
						<ContactCard key={card.contentID} card={card as ContentItem<IContactCard>} />
					))}
				</div>
			</div>
		</Container>
	)
}

export default ContactCards
