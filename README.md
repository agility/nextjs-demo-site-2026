# Agility CMS Next.js Demo Site

> Modern headless CMS website with AI-powered search, internationalization, and advanced caching

A production-ready Next.js demo site showcasing Agility CMS integration with React 19, TypeScript, Tailwind CSS v4, and AI-powered search capabilities.

## 🎯 Get This Reference Implementation

This is a fully-featured reference implementation showcasing Agility CMS capabilities. To get your own copy of this solution:

**[Contact our sales team](https://agilitycms.com/contact-us/get-a-demo)** and we'll clone this solution for you and help you get set up with a POC (Proof of Concept).

Our team will:
- Clone the complete solution to your environment
- Set up your Agility CMS instance with the content models
- Help you configure the necessary integrations
- Guide you through the setup process

---

## ✨ Features

- **Headless CMS Integration** - Full Agility CMS integration with dynamic page routing
- **AI-Powered Search** - Azure OpenAI + Algolia integration for intelligent content search
- **Internationalization** - Multi-locale support with clean URL routing
- **Cache Components (PPR)** - `"use cache"` + long TTLs, invalidated the instant an editor publishes
- **Preview Mode** - Draft content preview with Agility CMS integration
- **Audience & Region Personalization** - URL-based personalization system
- **View Transitions** - Smooth page transitions using React ViewTransition API
- **Type Safety** - Strongly-typed environment variables and CMS content
- **Machine-readable** - `/llms.txt`, clean `.md` for every page, and an MCP server at `/api/mcp`
- **Modern Stack** - Next.js 16.3.5, React 19.3, Tailwind CSS v4, TypeScript

## 🧱 Build an Agility Website from Scratch

Use this repository as an implementation reference, but do not start by copying
all of its advanced features. Build one published CMS page end to end first, then
add preview, caching, localization, and optional integrations.

### 1. Create the CMS contract

In a new Agility instance, create:

1. A sitemap channel named `website` (or choose another name and use it everywhere).
2. A locale such as `en-us`.
3. A page model named `Main Template` with a zone whose reference name is
   `main-content-zone`.
4. A component model named `RichTextArea` with an HTML field named `textblob`.
5. A published page using `Main Template`, with a `RichTextArea` instance in that
   zone.

Treat CMS page model names, zone names, component names, and field names as
integration contracts. The React names and registries must resolve to them.

### 2. Scaffold the frontend

```bash
npx create-next-app@latest my-agility-site --typescript --tailwind --eslint --app
cd my-agility-site
npm install @agility/nextjs @agility/content-fetch
```

For the production architecture in this repository, use Next.js 16+ and enable
Cache Components:

```typescript
const nextConfig = {
  cacheComponents: true,
}
```

### 3. Add the Agility credentials

Create `.env.local` directly:

```env
AGILITY_GUID=
AGILITY_API_FETCH_KEY=
AGILITY_API_PREVIEW_KEY=
AGILITY_SECURITY_KEY=
AGILITY_LOCALES=en-us
AGILITY_SITEMAP=website
```

The fetch API key reads published content. The preview API key reads staging
content. `AGILITY_SECURITY_KEY` validates preview links and is not the
revalidation webhook secret.

### 4. Implement the CMS data layer

Copy and adapt these server-only pieces in this order:

1. `src/lib/cms/getAgilitySDK.ts` selects published versus preview credentials.
2. `src/lib/cms/getAgilityContext.ts` resolves locale and preview state.
3. `src/lib/cms/getContentItem.ts`, `getContentList.ts`, `getPage.ts`,
   `getSitemapFlat.ts`, and `getSitemapNested.ts` split cached published reads
   from uncached preview reads.
4. `src/lib/cms/getAgilityPage.ts` resolves a route from sitemap to page and then
   loads a dynamic item when present.

`draftMode()` must be read only in `getAgilityContext()`. Thread `isPreview` into
each CMS read as an ordinary argument so published reads can remain cached.

### 5. Wire routes and Agility zones

Use the following files as the reference implementation:

- `src/app/[locale]/[...slug]/page.tsx` resolves the CMS sitemap route, template,
  metadata, navigation, and JSON-LD.
- `src/app/[locale]/page.tsx` and `src/app/page.tsx` delegate root URLs to the
  same resolver.
- `src/components/agility-pages/index.ts` maps the normalized page-template name.
  `Main Template` becomes `MainTemplate`.
- `src/components/agility-pages/MainTemplate.tsx` renders the
  `main-content-zone`.
- `src/components/agility-components/index.ts` maps CMS component names to React
  components.

The CMS zone and registry names must match exactly apart from case.

### 6. Implement the first component

Use an async Server Component:

```tsx
import { getContentItem } from "@/lib/cms/getContentItem"
import { renderHTML, type UnloadedModuleProps } from "@agility/nextjs"

interface RichText {
  textblob: string
}

export default async function RichTextArea({
  module,
  languageCode,
  isPreview,
}: UnloadedModuleProps) {
  const { fields, contentID } = await getContentItem<RichText>({
    contentID: module.contentid,
    languageCode,
    preview: isPreview,
  })

  return (
    <section data-agility-component={contentID}>
      <div
        data-agility-field="textblob"
        data-agility-html
        dangerouslySetInnerHTML={renderHTML(fields.textblob)}
      />
    </section>
  )
}
```

Register it in `src/components/agility-components/index.ts`. Use `AgilityPic`,
not Next.js `<Image>`, for images supplied by Agility.

### 7. Add production behavior

Add these capabilities together, after the basic published page works:

1. Preview and exit-preview routes in `src/app/api/preview/`.
2. Dynamic-item deep links in `src/app/api/dynamic-redirect/`.
3. Proxy handling in `src/proxy.ts`, plus matching `beforeFiles` rewrites in
   `next.config.mjs` so preview survives a CDN cache hit.
4. Tag-based revalidation in `src/app/api/revalidate/route.ts`. Every cache tag
   must match the corresponding `cacheTag(...)` call in the CMS data layer.
5. A publish webhook in Agility pointing at `/api/revalidate`, protected by
   `WH_SECRET_REVALIDATE`.
6. Production 404 validation, draft-safe cache headers, and hand-written route
   exemptions in `src/lib/cms/publishedPaths.ts`.

Only adopt `npm run prebuild` when using this repository's redirect bloom-filter
cache.

### 8. Validate the first vertical slice

```bash
npm run lint
npm run dev
```

Confirm:

- the published CMS page renders at its sitemap URL;
- staging content does not leak into the published view;
- preview resolves the unpublished version;
- the page template and component registries do not fall through to their
  fallback components;
- a publish invalidates the correct cached content;
- an unknown path is a real 404 in production.

Then add locales, shared site chrome, dynamic lists, personalization, analytics,
SEO/GEO, AI search, machine-readable routes, and MCP one feature at a time. The
complete agent-oriented checklist and implementation invariants are in
[`AGENTS.md`](AGENTS.md#building-an-agility-website-from-scratch).

## 🤖 For AI Coding Assistants

This project includes comprehensive instructions for AI coding assistants. **See [`AGENTS.md`](AGENTS.md)** for complete development guidelines, architecture patterns, CMS integration details, and coding conventions.

The `AGENTS.md` file provides:
- Complete project architecture and patterns
- Agility CMS integration guidelines
- Component conventions and standards
- TypeScript patterns and type definitions
- Development workflows and best practices
- Common gotchas and debugging tips

Supported AI assistants: Cursor, GitHub Copilot, Windsurf, Claude Code, OpenAI Codex, and Google Jules.

## 🚀 Quick Start

### Prerequisites

- Node.js 20.9+ (required by Next.js 16)
- npm or yarn
- Agility CMS instance (get one at [agilitycms.com](https://agilitycms.com))

### Installation

```bash
# Clone the repository
git clone <repository-url>
cd demosite2025

# Install dependencies
npm install

# Create .env.local with your Agility CMS credentials
```

### Environment Variables

Create a `.env.local` file with the following required variables:

```env
# Agility CMS Configuration
AGILITY_GUID=your-instance-guid
AGILITY_API_FETCH_KEY=your-fetch-api-key
AGILITY_API_PREVIEW_KEY=your-preview-api-key
AGILITY_SECURITY_KEY=your-security-key
AGILITY_LOCALES=en-us,fr-ca,es-mx
AGILITY_SITEMAP=website
AGILITY_PATH_REVALIDATE_DURATION=60

# Optional: make `next dev` serve PUBLISHED content instead of staging.
# Local dev shows editors' unpublished work by default.
# FORCE_PUBLISHED=1

# PostHog Analytics (Optional)
NEXT_PUBLIC_POSTHOG_KEY=your-posthog-key
NEXT_PUBLIC_POSTHOG_HOST=https://app.posthog.com

# Node Environment
NODE_ENV=development

# Build Hook (Optional - for redirect rebuilds)
BUILD_HOOK_URL=https://your-build-hook-url
# The revalidate webhook's whsec_ secret (tick "Enable secure delivery" on the webhook in Agility).
# Once set, /api/revalidate rejects requests without a valid signature.
WH_SECRET_REVALIDATE=whsec_...
```

### Development

```bash
# Start development server (Turbopack is the default in Next 16)
npm run dev

# Serve published content locally instead of staging
FORCE_PUBLISHED=1 npm run dev

# Run prebuild (rebuilds redirect cache - required before production build)
npm run prebuild

# Build for production
npm run build

# Start production server
npm run start

# Run linter (`eslint .` — `next lint` was removed in Next 16)
npm run lint
```

**⚠️ Important**: Always run `npm run prebuild` before `npm run build` to rebuild the redirect cache.

## 📁 Project Structure

```
src/
├── app/                    # Next.js App Router
│   ├── [locale]/          # Internationalized routes
│   │   └── [...slug]/     # Dynamic page routes
│   └── api/               # API routes
│       ├── ai/            # AI search endpoints
│       ├── preview/       # Preview mode handling
│       ├── revalidate/    # Cache revalidation webhook
│       └── dynamic-redirect/ # Content ID redirects
├── components/
│   ├── agility-components/ # CMS-connected components
│   ├── agility-pages/      # Page templates
│   ├── ai-agent/          # AI chat interface
│   ├── ai-elements/       # AI-powered UI elements
│   ├── ai-search/         # AI search components
│   ├── header/            # Navigation components
│   └── footer/            # Footer components
├── lib/
│   ├── cms/               # Agility CMS SDK wrappers
│   ├── cms-content/       # Content processing utilities
│   ├── ai/                # AI integration utilities
│   ├── posthog/           # Analytics integration
│   ├── hooks/             # React hooks
│   ├── i18n/              # Internationalization config
│   ├── types/             # TypeScript definitions
│   └── utils/             # Utility functions
└── public/                # Static assets
```

## 🏗️ Architecture

### Headless CMS Pattern

Content managed in Agility CMS → API fetching → Next.js rendering

- **Page Routing**: Dynamic via Agility's sitemap
- **Content Zones**: `<ContentZone name="main-content-zone">` renders CMS modules
- **Module System**: Components auto-registered via `getModule()` function

### Key File Relationships

- `src/proxy.ts` → Handles preview, redirects, i18n routing
- `src/lib/cms/` → All CMS API abstractions with caching
- `src/components/agility-components/` → CMS-bound components

## 🎨 Technology Stack

- **Framework**: Next.js 16.3.5 (App Router)
- **React**: 19.3.0
- **TypeScript**: 5.x
- **Styling**: Tailwind CSS v4 (CSS-file based)
- **CMS**: Agility CMS (@agility/nextjs 16.2.1)
- **Animations**: Motion 12.23.0
- **AI**: Azure OpenAI + Algolia
- **Analytics**: PostHog
- **Icons**: Heroicons v2, React Icons

## 📝 Key Concepts

### CMS Component Registration

All Agility CMS components must be registered in `src/components/agility-components/index.ts`:

```typescript
import { ComponentName } from "./ComponentName"

const allModules = [
  { name: "ComponentName", module: ComponentName },
  // ... other modules
]
```

### Standard Component Pattern

```typescript
export const ComponentName = async ({ module, languageCode, isPreview }: UnloadedModuleProps) => {
  const { fields, contentID } = await getContentItem<IComponentType>({
    contentID: module.contentid,
    languageCode,
    preview: isPreview, // REQUIRED: published reads are cached, preview reads are not
  })

  return (
    <div data-agility-component={contentID}>
      <div data-agility-field="fieldName">{fields.fieldName}</div>
    </div>
  )
}
```

### Nested Content Fetching

```typescript
// Get parent content with nested reference
const { fields: { nestedRef: { referencename } } } = await getContentItem<MainType>({
  contentID: module.contentid,
  languageCode,
  preview: isPreview,
})

// Fetch nested collection separately
const nestedItems = await getContentList<NestedType>({
  referenceName: referencename,
  languageCode,
  preview: isPreview,
  take: 20
})
```

### Image Handling

Always use `<AgilityPic>` for Agility CMS images:

```typescript
import { AgilityPic } from "@agility/nextjs"

<AgilityPic
  image={imageField}
  fallbackWidth={600}
  className="w-full h-auto"
  data-agility-field="image"
/>
```

### Rich Text Rendering

Use `renderHTML()` from Agility SDK:

```typescript
import { renderHTML } from "@agility/nextjs"

<div
  data-agility-field="textblob"
  data-agility-html
  className="prose dark:prose-invert"
  dangerouslySetInnerHTML={renderHTML(htmlField)}
/>
```

## 🌍 Internationalization

The site supports multiple locales with clean URL routing:

- **Default Locale**: No path prefix (e.g., `/blog`)
- **Other Locales**: Explicit prefix (e.g., `/fr/blog`, `/es/blog`)

Locales are configured via `AGILITY_LOCALES` environment variable (comma-separated).

## 🎯 Audience & Region Personalization

URL-based personalization system using query parameters:

```typescript
// Client component
const { selectedAudience, setAudience } = useAudienceRegionParams(audiences, regions)

// Server component
const audienceContentID = await getAudienceContentID(searchParams, locale)
```

## 🔄 Caching & Revalidation

The site runs on **Cache Components** (`cacheComponents: true`), Next 16's Partial
Prerendering model. Every page is a static shell with request-time parts streamed in.

- **Published reads** are wrapped in `"use cache"` + `cacheTag(...)` + `cacheLife("days")`
- **Preview reads** bypass the cache entirely (`await connection()`)
- **Tag format**: `agility-content-{contentID|referenceName}-{locale}`,
  `agility-page-{pageID}-{locale}`, `agility-sitemap-flat-{locale}`
- **Webhook**: `/api/revalidate` receives Agility publish events and calls
  `revalidateTag(tag, "max")` — so long TTLs cost nothing; publishing is instant

**`preview` is an explicit parameter, never ambient state.** `draftMode()` is read in
exactly one place (`getAgilityContext()`) and threaded down. Reintroducing a
`draftMode()` call inside `src/lib/cms/` makes every read request-scoped and stops the
whole site prerendering.

**Route segment configs `revalidate` / `runtime` / `dynamic` / `dynamicParams` are
rejected** under `cacheComponents`. So are unstable values (`new Date()`, `Date.now()`,
`Math.random()`) outside a cached scope.

See [AGENTS.md](AGENTS.md) for the full rules.

## 🔍 AI Search

AI-powered search using Azure OpenAI and Algolia:

- **Endpoint**: `/api/ai/search`
- **Features**: Streaming responses, tool calling, rate limiting
- **Components**: Chat interface, message history, markdown rendering

## 🤖 Machine-readable surfaces

For crawlers and AI assistants that never execute JavaScript:

| Surface | What it is |
|---|---|
| `/llms.txt` | [llmstxt.org](https://llmstxt.org) index — curated prose plus a page list generated from the CMS sitemap |
| `/{any-page}.md` | That page as clean markdown (e.g. `/about-us.md`) |
| `/api/mcp` | MCP server: `list_pages`, `get_page`, `search_content` |
| JSON-LD | One `@graph` per page, built by [`@agility/geo`](https://www.npmjs.com/package/@agility/geo) in `src/lib/seo/buildPageJsonLd.ts`: Organization and WebSite, the WebPage (typed by the editor's GEO tab Page Type) with a BreadcrumbList, any JSON-LD the editor typed into the GEO tab, and content model mappings from `src/lib/seo/contentModelMappings.ts` (a blog Post becomes a BlogPosting). Components that need their own block (FAQ, pricing) reference the shared nodes by `@id`. Every block is rendered through `<JsonLd>` (`src/lib/seo/JsonLd.tsx`), which escapes `<`, `>` and `&` so editor text can't close the script tag |

All of them read through the same cached CMS getters the HTML pages use, so they can
never disagree with the rendered site and they revalidate on the same publish webhook.

## 🚢 Deployment

### Pre-build Steps

1. Set all required environment variables
2. Run `npm run prebuild` to rebuild redirect cache
3. Run `npm run build` for production build

### Environment-Specific Notes

- **Preview Mode**: Automatically enabled in development
- **Redirects**: Bloom filter cache must be rebuilt before production
- **Cache Revalidation**: Configure webhook in Agility CMS to point to `/api/revalidate`

## 📚 Documentation

### Where the docs live

This site's documentation lives on the main Agility docs site, starting at **[Using the Advanced Next.js Demo Site](https://agilitycms.com/docs/nextjs/using-the-advanced-next-js-demo-site)**. It covers the content model, personalization, analytics, AI search and MCP, view transitions and multi-locale routing. `/docs` on the demo site redirects there.

**Note**: For generic Agility CMS training and documentation, see the [Official Agility CMS Training Guide](https://agilitycms.com/docs/training-guide).

### Quick Reference
- [AI Agent Instructions](AGENTS.md) - Comprehensive development guidelines (single source of truth)
- [Cursor Rules](.cursorrules) - Cursor-specific file (references AGENTS.md)
- [Copilot Instructions](.github/copilot-instructions.md) - GitHub Copilot-specific file (references AGENTS.md)
- [Windsurf Rules](.windsurf/rules/project.md) - Windsurf-specific file (references AGENTS.md)
- [Claude Context](CLAUDE.md) - Stub file pointing to AGENTS.md

### Full Documentation
- **[Using the Advanced Next.js Demo Site](https://agilitycms.com/docs/nextjs/using-the-advanced-next-js-demo-site)** - Overview, content model and setup
- [Audience and Region Personalization](https://agilitycms.com/docs/nextjs/audience-and-region-personalization-with-next-js)
- [Analytics Layer with PostHog](https://agilitycms.com/docs/nextjs/analytics-layer-with-posthog-in-next-js)
- [AI Search, Clean Markdown and an MCP Server](https://agilitycms.com/docs/nextjs/ai-search-markdown-and-mcp-endpoints)
- [Shared-Element Page Transitions](https://agilitycms.com/docs/nextjs/view-transitions-with-next-js)
- [Multi-Locale Support with Next.js](https://agilitycms.com/docs/nextjs/multi-locale-support-with-next-js)
- [Agility App URL Patterns](https://agilitycms.com/docs/developers/agility-app-url-patterns)

**External Resources:**
- [Official Agility CMS Docs](https://agilitycms.com/docs) - Agility CMS documentation
- [Official Training Guide](https://agilitycms.com/docs/training-guide) - Generic Agility CMS training

## 🐛 Common Issues

### Preview Mode Not Working
- Ensure `agilitypreviewkey` param is present (not just `AgilityPreview`)
- Check that `AGILITY_API_PREVIEW_KEY` is set correctly
- Preview is handled **twice on purpose** — by `src/proxy.ts` (uncached requests) and by
  `beforeFiles` rewrites in `next.config.mjs` (cached ones). Vercel and Netlify serve
  prerendered pages straight from the edge *without invoking the proxy*, so deleting
  either side silently breaks preview on exactly the pages that matter most.

### Redirects Not Working
- Run `npm run prebuild` before building
- Check that `data/redirections-bloom-filter.json` exists

### Components Not Rendering
- Verify component is registered in `src/components/agility-components/index.ts`
- Check that component name matches Agility CMS module name (case-insensitive)
- If an **entire content zone** is empty while the build is green and the page returns
  200, check template-name normalization in `src/lib/cms/getAgilityPage.ts`: the CMS
  returns the display name ("Main Template") and the registry is keyed by component
  name ("MainTemplate")

### A New Route 404s in Production but Works in `next dev`
`src/proxy.ts` validates every path against the published sitemap and answers 404
itself (the check is skipped in dev). Add hand-written routes to `APP_PATHS` or
`APP_PREFIXES` in `src/lib/cms/publishedPaths.ts`.

### Cache Not Updating
- Verify webhook is configured in Agility CMS
- Check `/api/revalidate` endpoint is accessible
- Check the webhook's Delivery History in Agility for errors. A 401 means `WH_SECRET_REVALIDATE` doesn't match the webhook's secret (`AGILITY_SECURITY_KEY` validates preview requests, not webhooks)

## 🤝 Contributing

1. Follow existing code patterns and conventions
2. Register new components in `index.ts`
3. Use TypeScript for all new code
4. Follow Tailwind CSS v4 patterns
5. Add proper TypeScript interfaces for CMS content
6. Test with multiple locales if applicable

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🔗 Resources

- [Agility CMS Documentation](https://agilitycms.com/docs)
- [Next.js Documentation](https://nextjs.org/docs)
- [Tailwind CSS v4](https://tailwindcss.com/docs)
- [React 19](https://react.dev)

## 🌐 Live Demo

- **Production Site**: [demo.agilitycms.com](https://demo.agilitycms.com)
- **GitHub Repository**: [github.com/agility/nextjs-demo-site-2025](https://github.com/agility/nextjs-demo-site-2025)

---

Built with ❤️ using [Agility CMS](https://agilitycms.com) and [Next.js](https://nextjs.org)
