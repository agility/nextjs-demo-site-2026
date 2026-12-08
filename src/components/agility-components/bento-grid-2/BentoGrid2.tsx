import { Link } from "@/components/link"
import { Container } from "@/components/container"
import { getContentItem } from "@/lib/cms/getContentItem"
import { getContentList } from "@/lib/cms/getContentList"
import type { ContentItem, ImageField, UnloadedModuleProps, URLField } from "@agility/nextjs"
import { AgilityPic } from "@agility/nextjs"
import { clsx } from "clsx"
import {
	ArrowRight,
	ArrowUp,
	CalendarCheck,
	ChartColumn,
	Code,
	Globe,
	Layers,
	MessageCircle,
	Shield,
	Sparkles,
	Users,
	Zap,
	type LucideIcon,
} from "lucide-react"

interface IBentoGrid2 {
	eyebrow?: string
	heading: string
	description?: string
	cTA?: URLField
	cards: { referencename: string }
}

type CardStyle = "feature" | "photo" | "light" | "accent"
type CardSize = "small" | "wide" | "large"
type CardColor = "violet" | "coral" | "emerald" | "sky" | "indigo"

interface IBentoGrid2Card {
	title: string
	eyebrow?: string
	badge?: string
	description?: string
	cardStyle?: CardStyle
	size?: CardSize
	color?: CardColor
	icon?: string
	image?: ImageField
	tags?: string
	prompt?: string
	link?: URLField
}

const ICONS: Record<string, LucideIcon> = {
	code: Code,
	globe: Globe,
	calendar: CalendarCheck,
	sparkles: Sparkles,
	chart: ChartColumn,
	chat: MessageCircle,
	shield: Shield,
	bolt: Zap,
	layers: Layers,
	users: Users,
}

// Footprint on the grid: 1 column on mobile, 2 on tablet, 4 on desktop.
const SIZE_CLASSES: Record<CardSize, string> = {
	small: "lg:col-span-1",
	wide: "md:col-span-2",
	large: "md:col-span-2 lg:row-span-2",
}

// Feature cards: a deep gradient behind light text.
const FEATURE_BG: Record<CardColor, string> = {
	violet: "bg-linear-to-br from-[#1e1b4b] via-[#3b1d8f] to-[#7c3aed]",
	indigo: "bg-linear-to-br from-[#0f172a] via-[#1e1b4b] to-[#4338ca]",
	coral: "bg-linear-to-br from-[#431407] via-[#9a3412] to-[#f26b5b]",
	emerald: "bg-linear-to-br from-[#022c22] via-[#065f46] to-[#10b981]",
	sky: "bg-linear-to-br from-[#082f49] via-[#075985] to-[#0ea5e9]",
}

// Accent cards: a bright gradient behind white text.
const ACCENT_BG: Record<CardColor, string> = {
	coral: "bg-linear-to-br from-[#f26b5b] to-[#f79a3e]",
	violet: "bg-linear-to-br from-[#7c3aed] to-[#4f46e5]",
	indigo: "bg-linear-to-br from-[#312e81] to-[#1e1b4b]",
	emerald: "bg-linear-to-br from-[#10b981] to-[#0d9488]",
	sky: "bg-linear-to-br from-[#0ea5e9] to-[#2563eb]",
}

// Light cards: the icon tile colour.
const ICON_TILE: Record<CardColor, string> = {
	violet: "bg-[#6d4aff] text-white",
	indigo: "bg-[#4338ca] text-white",
	coral: "bg-[#f26b5b] text-white",
	emerald: "bg-[#22c08a] text-white",
	sky: "bg-[#0ea5e9] text-white",
}

const splitTags = (tags?: string) =>
	(tags ?? "")
		.split(",")
		.map((t) => t.trim())
		.filter(Boolean)

/**
 * A link that makes the whole card clickable (its ::after covers the card)
 * while the visible text stays a normal, accessible link.
 */
function CardLink({ link, className }: { link: URLField; className?: string }) {
	return (
		<a
			href={link.href}
			target={link.target || undefined}
			className={clsx(
				"inline-flex items-center gap-2 text-sm font-semibold after:absolute after:inset-0 after:z-20 after:rounded-[inherit]",
				"focus-visible:outline-none",
				className,
			)}
			data-agility-field="link"
		>
			{link.text}
			<ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-1" />
		</a>
	)
}

function Eyebrow({ text, badge, className }: { text?: string; badge?: string; className?: string }) {
	if (!text && !badge) return null
	return (
		<p className={clsx("flex items-center gap-1.5 text-xs font-semibold tracking-[0.14em] uppercase", className)}>
			{badge && (
				<>
					<span aria-hidden className="size-1.5 rounded-full bg-current" />
					<span data-agility-field="badge">{badge}</span>
					{text && <span aria-hidden>·</span>}
				</>
			)}
			{text && <span data-agility-field="eyebrow">{text}</span>}
		</p>
	)
}

function Tags({ tags, variant }: { tags: string[]; variant: "light" | "accent" }) {
	if (tags.length === 0) return null
	// Short codes (EN, FR, DE) read best as a stack of overlapping circles.
	const asCircles = tags.every((t) => t.length <= 3)

	if (asCircles) {
		return (
			<ul className="mt-6 flex" data-agility-field="tags">
				{tags.map((tag) => (
					<li
						key={tag}
						className={clsx(
							"-ml-2 flex size-10 items-center justify-center rounded-full text-xs font-semibold first:ml-0",
							variant === "accent"
								? "bg-white text-gray-950 ring-2 ring-[#f58a4a]/40"
								: "bg-gray-950 text-white ring-2 ring-white dark:bg-white dark:text-gray-950 dark:ring-gray-900",
						)}
					>
						{tag}
					</li>
				))}
			</ul>
		)
	}

	return (
		<ul className="mt-5 flex flex-wrap gap-2" data-agility-field="tags">
			{tags.map((tag) => (
				<li
					key={tag}
					className={clsx(
						"rounded-full px-3.5 py-1.5 text-sm font-medium",
						variant === "accent"
							? "bg-white/20 text-white ring-1 ring-white/30"
							: "bg-white text-gray-900 ring-1 ring-gray-200 dark:bg-white/5 dark:text-gray-100 dark:ring-white/15",
					)}
				>
					{tag}
				</li>
			))}
		</ul>
	)
}

function IconTile({ icon, className }: { icon?: string; className: string }) {
	const Icon = icon ? ICONS[icon] : undefined
	if (!Icon) return null
	return (
		<div className={clsx("flex size-12 items-center justify-center rounded-2xl shadow-sm", className)}>
			<Icon aria-hidden className="size-6" strokeWidth={1.75} />
		</div>
	)
}

function BentoCard({ card }: { card: ContentItem<IBentoGrid2Card> }) {
	const {
		contentID,
		fields: {
			title,
			eyebrow,
			badge,
			description,
			cardStyle = "light",
			size = "small",
			color = "violet",
			icon,
			image,
			tags,
			prompt,
			link,
		},
	} = card

	const tagList = splitTags(tags)
	const hasLink = Boolean(link?.href)

	const shell = clsx(
		"group relative isolate flex flex-col overflow-hidden rounded-3xl",
		"transition duration-300 ease-out hover:-translate-y-1 hover:shadow-xl hover:shadow-indigo-500/15",
		"hover:ring-2 hover:ring-[#5b4cf0] has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-[#5b4cf0]",
		SIZE_CLASSES[size],
	)

	if (cardStyle === "feature") {
		return (
			<article className={clsx(shell, FEATURE_BG[color], "text-white")} data-agility-component={contentID}>
				<div className="p-8 sm:p-10">
					<Eyebrow text={eyebrow} badge={badge} className="text-[#34d399]" />
					<h3
						className="mt-4 max-w-xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl/[1.1]"
						data-agility-field="title"
					>
						{title}
					</h3>
					{description && (
						<p className="mt-4 max-w-xl text-base/7 text-white/80" data-agility-field="description">
							{description}
						</p>
					)}
					{hasLink && <CardLink link={link!} className="mt-6 text-white" />}
				</div>

				{image?.url && (
					<div className="relative mx-8 mt-auto min-h-56 flex-1 overflow-hidden rounded-t-2xl sm:mx-10 lg:min-h-64">
						<AgilityPic
							image={image}
							className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
							fallbackWidth={800}
							sources={[
								{ media: "(min-width: 1024px)", width: 900 },
								{ media: "(max-width: 1023px)", width: 700 },
							]}
							data-agility-field="image"
						/>
						{prompt && (
							<div className="absolute inset-x-4 bottom-6 z-10 sm:inset-x-8">
								<div className="mx-auto flex max-w-lg items-center gap-3 rounded-full bg-white py-2 pr-2 pl-3 text-gray-900 shadow-xl shadow-black/20">
									<span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#6d4aff] text-white">
										<Sparkles aria-hidden className="size-3.5" />
									</span>
									<span className="min-w-0 flex-1 truncate text-sm font-medium" data-agility-field="prompt">
										“{prompt}”
									</span>
									<span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#f26b5b] text-white">
										<ArrowUp aria-hidden className="size-4" />
									</span>
								</div>
							</div>
						)}
					</div>
				)}
			</article>
		)
	}

	if (cardStyle === "photo") {
		return (
			<article
				className={clsx(shell, "min-h-72 justify-end bg-[#1e1b4b] text-white")}
				data-agility-component={contentID}
			>
				{image?.url && (
					<AgilityPic
						image={image}
						className="absolute inset-0 -z-10 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
						fallbackWidth={700}
						sources={[
							{ media: "(min-width: 1024px)", width: size === "small" ? 500 : 900 },
							{ media: "(max-width: 1023px)", width: 700 },
						]}
						data-agility-field="image"
					/>
				)}
				<div
					aria-hidden
					className="absolute inset-0 -z-10 bg-linear-to-t from-[#1b1745] via-[#1b1745]/75 to-[#1b1745]/5"
				/>
				<div className="p-8 sm:p-10">
					<Eyebrow text={eyebrow} badge={badge} className="text-[#f8a35c]" />
					<h3
						className="mt-2 text-2xl font-semibold tracking-tight text-balance sm:text-[1.75rem]/[1.2]"
						data-agility-field="title"
					>
						{title}
					</h3>
					{description && (
						<p className="mt-3 max-w-2xl text-base/7 text-white/80" data-agility-field="description">
							{description}
						</p>
					)}
					{hasLink && <CardLink link={link!} className="mt-5 text-white" />}
				</div>
			</article>
		)
	}

	if (cardStyle === "accent") {
		return (
			<article className={clsx(shell, ACCENT_BG[color], "p-8 text-white sm:p-10")} data-agility-component={contentID}>
				<IconTile icon={icon} className="bg-white/20 text-white ring-1 ring-white/25" />
				<Eyebrow text={eyebrow} badge={badge} className={clsx("text-white/85", icon && "mt-8")} />
				<h3 className="mt-2 text-2xl font-semibold tracking-tight text-balance" data-agility-field="title">
					{title}
				</h3>
				{description && (
					<p className="mt-3 text-base/7 text-white/85" data-agility-field="description">
						{description}
					</p>
				)}
				<Tags tags={tagList} variant="accent" />
				{hasLink && <CardLink link={link!} className="mt-6 text-white" />}
			</article>
		)
	}

	// light
	return (
		<article
			className={clsx(shell, "bg-white p-8 ring-1 ring-gray-200/70 sm:p-10 dark:bg-gray-900 dark:ring-white/10")}
			data-agility-component={contentID}
		>
			<IconTile icon={icon} className={ICON_TILE[color]} />
			<Eyebrow text={eyebrow} badge={badge} className={clsx("text-[#e8604c]", icon && "mt-8")} />
			<h3
				className="mt-2 text-2xl font-semibold tracking-tight text-balance text-gray-950 dark:text-white"
				data-agility-field="title"
			>
				{title}
			</h3>
			{description && (
				<p className="mt-3 text-base/7 text-gray-600 dark:text-gray-400" data-agility-field="description">
					{description}
				</p>
			)}
			<Tags tags={tagList} variant="light" />
			{hasLink && <CardLink link={link!} className="mt-6 text-[#4f46e5] dark:text-indigo-300" />}
		</article>
	)
}

/**
 * Bento Grid 2: a section header (eyebrow, heading, description, button) above a
 * densely packed 4-column grid of mixed cards. Each card picks its own style
 * (feature, photo, light, accent) and size (small 1×1, wide 2×1, large 2×2).
 */
export const BentoGrid2 = async ({ module, languageCode, isPreview }: UnloadedModuleProps) => {
	const {
		fields: { eyebrow, heading, description, cTA, cards },
		contentID,
	} = await getContentItem<IBentoGrid2>({
		preview: isPreview,
		contentID: module.contentid,
		languageCode,
	})

	const cardList = cards?.referencename
		? await getContentList<IBentoGrid2Card>({
				preview: isPreview,
				referenceName: cards.referencename,
				languageCode,
				take: 30,
			})
		: { items: [] as ContentItem<IBentoGrid2Card>[] }

	return (
		<section className="py-20 sm:py-28" data-agility-component={contentID}>
			<Container>
				<div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
					<div className="max-w-3xl">
						{eyebrow && (
							<p
								className="text-sm font-semibold tracking-[0.14em] text-[#4f46e5] uppercase dark:text-indigo-300"
								data-agility-field="eyebrow"
							>
								{eyebrow}
							</p>
						)}
						<h2
							className="mt-4 text-4xl font-semibold tracking-tight text-balance text-[#14123a] sm:text-5xl/[1.08] dark:text-white"
							data-agility-field="heading"
						>
							{heading}
						</h2>
						{description && (
							<p
								className="mt-6 max-w-2xl text-lg/8 text-gray-600 dark:text-gray-400"
								data-agility-field="description"
							>
								{description}
							</p>
						)}
					</div>
					{cTA?.href && (
						<div className="shrink-0" data-agility-field="cTA">
							<Link
								href={cTA.href}
								target={cTA.target || undefined}
								className="inline-flex items-center gap-2 rounded-full bg-[#14123a] px-7 py-3.5 text-base font-semibold whitespace-nowrap text-white shadow-lg shadow-indigo-950/20 transition hover:bg-[#2a2670] dark:bg-white dark:text-gray-950 dark:hover:bg-gray-200"
							>
								{cTA.text}
								<ArrowRight aria-hidden className="size-4" />
							</Link>
						</div>
					)}
				</div>

				<div className="mt-14 grid grid-flow-dense grid-cols-1 gap-6 md:grid-cols-2 lg:auto-rows-[minmax(18rem,auto)] lg:grid-cols-4">
					{cardList.items.map((card) => (
						<BentoCard key={card.contentID} card={card as ContentItem<IBentoGrid2Card>} />
					))}
				</div>
			</Container>
		</section>
	)
}

export default BentoGrid2
