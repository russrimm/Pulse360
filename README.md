# Pulse 360°

> _Stay ahead. Stay informed. Stay in control._

**Pulse 360°** is a product-agnostic news and update portal that unifies Microsoft's official update streams — Microsoft 365, Azure, Fabric, Power Platform, Dynamics 365, Copilot, and the Microsoft Security Response Center (MSRC) — into a single fast, filterable, dark-mode-first dashboard.

Live site: **<https://www.mspulse360.app>**

Built with the Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4, and Radix UI. Server Components do the heavy lifting; client components add interactivity. Vercel is the production hosting target.

[![Pulse 360° home page](public/screenshots/home-dark.png)](https://www.mspulse360.app)

_The Pulse 360° landing dashboard. More captures in [Screenshots](#screenshots)._

---

## Table of Contents

- [What it does](#what-it-does)
- [Screenshots](#screenshots)
- [Tech stack](#tech-stack)
- [Architecture overview](#architecture-overview)
- [Data sources](#data-sources)
- [Project structure](#project-structure)
- [Quick start](#quick-start)
- [Configuration](#configuration)
  - [Required environment variables](#required-environment-variables)
  - [Optional environment variables](#optional-environment-variables)
  - [Guided Report](#guided-report)
  - [Optional: AI Insights](#optional-ai-insights)
  - [Creating the Microsoft Entra app registration](#creating-the-microsoft-entra-app-registration)
  - [Database (Prisma)](#database-prisma)
- [Running the app](#running-the-app)
- [Routes reference](#routes-reference)
  - [Pages](#pages)
  - [API routes](#api-routes)
- [Using the site](#using-the-site)
- [Testing](#testing)
- [Regenerating screenshots](#regenerating-screenshots)
- [Linting, formatting, and type checks](#linting-formatting-and-type-checks)
- [Deployment](#deployment)
- [Security notes](#security-notes)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)
- [License](#license)
- [Contact](#contact)

---

## What it does

Pulse 360° pulls signals from the official Microsoft update channels and renders them in a consistent UI with the same filtering, search, and drill-through behavior across every product area:

- **Microsoft 365 Message Center** — live tenant messages via Microsoft Graph (`/admin/serviceAnnouncement/messages`)
- **Weekly Customer Briefing** — a Power Platform / Copilot Studio briefing built from Message Center (action-needed first), with an editable draft, Outlook-safe email HTML, and a one-click 7-day digest export (CSV, Markdown, JSON)
- **Guided Report** — a three-step wizard (`/guided-report`) that combines Message Center, Microsoft 365 updates, release plans, Azure updates, Service Health (with post-incident review links), MSRC security updates, and product news for a date range and product filters, then exports PowerPoint (`.pptx`), Word-friendly HTML, CSV, or Markdown. See [Guided Report](#guided-report)
- **Microsoft 365 Service Health** — tenant service status, incidents, and advisories via Microsoft Graph (`/admin/serviceAnnouncement/healthOverviews` and `/issues`), with a Post-incident reviews section and download links for resolved issues that have one
- **Azure Service Health** — Azure Resource Health events, emerging issues, resource availability, and impacted resources for a chosen subscription via the Azure Resource Manager REST API (`/azure-service-health`)
- **MSRC Security Updates** — official CVRF data from `api.msrc.microsoft.com`, with month picker, per-CVE cards, KB articles, downloads, weakness (CWE) info, and revision history
- **Release Plans** — the AI at Work roadmap (formerly the Microsoft 365 roadmap; now includes Dynamics 365, Power Platform, and Dataverse), Azure, and Fabric release planners
- **Fabric & Power Platform Roadmap** — grouped by product, collapsible, drill-through detail pages
- **Product News** — aggregated RSS/Atom feeds for Power BI, Power Apps, Power Automate, Power Platform, Microsoft News, Tech Community, Learn Blog, Copilot, Copilot Studio, Azure AI Foundry, Azure AI/ML, Semantic Kernel, VS Code, Windows, and Microsoft Fabric Blog
- **AI at Work / Azure Updates** — dedicated feeds with per-item detail pages
- **Microsoft Product Lifecycle** — end-of-support and retirement dates from the official Microsoft Lifecycle export
- **Optional AI Insights** — plain-language impact summaries per item and a "top 5 most impactful changes this week" digest using Azure OpenAI, OpenAI, or GitHub Models; hidden entirely unless a provider is configured
- **Copilot and Agentic Platform** — interactive chart of Microsoft Copilot, agent, and platform products across six layers and three trust rails, with search, status filters, release evidence, and Microsoft Learn links (ported from [russrimmerman.com](https://www.russrimmerman.com/copilot-agentic-platform/))- **Global filtering and search** — Product, Area, Date, and Major Changes filters; case- and whitespace-insensitive search

Every list is sorted newest-first, every card is keyboard-navigable, and every page works in both light and dark mode.

## Screenshots

Every image below is a live capture of Pulse 360° taken with `pnpm screenshots` (see
[Regenerating screenshots](#regenerating-screenshots)). They live in `public/screenshots/`, so the
same files back both this README and the in-app [About page](https://www.mspulse360.app/about) tour.

### Home

| Dark                                                    | Light                                                     |
| ------------------------------------------------------- | ---------------------------------------------------------- |
| ![Home – Dark](public/screenshots/home-dark.png) | ![Home – Light](public/screenshots/home-light.png) |

### Microsoft 365 Message Center

`/message-center` — live tenant messages from Microsoft Graph.

| Dark                                                                        | Light                                                                         |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| ![Message Center – Dark](public/screenshots/message-center-dark.png) | ![Message Center – Light](public/screenshots/message-center-light.png) |

### Release Plans hub

`/release-plans` — entry point for the three release planners: AI at Work roadmap, Azure, and Fabric. A note on the page explains that Release Planner (`releaseplans.microsoft.com`) was retired and that its Dynamics 365 and Power Platform plans now live on the AI at Work roadmap. The roadmap, Azure, Fabric, and Copilot Studio pages each show their data source and refresh cadence, and show an "unavailable" state instead of an empty list when the source returns nothing.

| Dark                                                                      | Light                                                                       |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| ![Release Plans – Dark](public/screenshots/release-plans-dark.png) | ![Release Plans – Light](public/screenshots/release-plans-light.png) |

### AI at Work roadmap

`/release-plans/m365` — the AI at Work roadmap (formerly the Microsoft 365 roadmap). Microsoft folded the Dynamics 365, Power Platform, and Dataverse release plans into it in September 2026; use the **Product family** filter to focus on Dynamics 365 or Power Platform and Dataverse. The URL keeps its original path so existing links keep working.

| Dark                                                                                  | Light                                                                                   |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| ![AI at Work roadmap – Dark](public/screenshots/release-plans-m365-dark.png) | ![AI at Work roadmap – Light](public/screenshots/release-plans-m365-light.png) |

### Azure release plans

`/release-plans/azure`

| Dark                                                                            | Light                                                                             |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| ![Azure release plans – Dark](public/screenshots/release-plans-azure-dark.png) | ![Azure release plans – Light](public/screenshots/release-plans-azure-light.png) |

### Microsoft Fabric release plans

`/release-plans/fabric`

| Dark                                                                              | Light                                                                               |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| ![Fabric release plans – Dark](public/screenshots/release-plans-fabric-dark.png) | ![Fabric release plans – Light](public/screenshots/release-plans-fabric-light.png) |

### Fabric &amp; Power Platform roadmap

`/fabric-roadmap` — grouped by product area, collapsible, with drill-through detail pages.

| Dark                                                                        | Light                                                                         |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| ![Fabric Roadmap – Dark](public/screenshots/fabric-roadmap-dark.png) | ![Fabric Roadmap – Light](public/screenshots/fabric-roadmap-light.png) |

### Product News

`/product-news`

| Dark                                                                    | Light                                                                     |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| ![Product News – Dark](public/screenshots/product-news-dark.png) | ![Product News – Light](public/screenshots/product-news-light.png) |

### MSRC security updates

`/msrc`

| Dark                                                    | Light                                                     |
| ------------------------------------------------------- | ---------------------------------------------------------- |
| ![MSRC – Dark](public/screenshots/msrc-dark.png) | ![MSRC – Light](public/screenshots/msrc-light.png) |

### Security &amp; advisories

`/security`

| Dark                                                            | Light                                                             |
| ---------------------------------------------------------------- | ------------------------------------------------------------------ |
| ![Security – Dark](public/screenshots/security-dark.png) | ![Security – Light](public/screenshots/security-light.png) |

### Copilot and Agentic Platform

`/copilot-agentic-platform`

| Dark                                                                                                  | Light                                                                                                   |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| ![Copilot and Agentic Platform – Dark](public/screenshots/copilot-agentic-platform-dark.png) | ![Copilot and Agentic Platform – Light](public/screenshots/copilot-agentic-platform-light.png) |

### Microsoft product lifecycle

`/ms-lifecycle`

| Dark                                                                    | Light                                                                     |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| ![MS Lifecycle – Dark](public/screenshots/ms-lifecycle-dark.png) | ![MS Lifecycle – Light](public/screenshots/ms-lifecycle-light.png) |

### Detail drill-through

`/m365-update/[id]` — representative of every detail page (message, roadmap item, Azure update).

| Dark                                                                                | Light                                                                                 |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| ![AI at Work roadmap item detail – Dark](public/screenshots/m365-update-detail-dark.png) | ![AI at Work roadmap item detail – Light](public/screenshots/m365-update-detail-light.png) |

### About

`/about` — the in-app overview, including the same visual tour.

| Dark                                                      | Light                                                       |
| ---------------------------------------------------------- | ------------------------------------------------------------ |
| ![About – Dark](public/screenshots/about-dark.png) | ![About – Light](public/screenshots/about-light.png) |

---

## Tech stack

| Layer               | Choice                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------- |
| Framework           | **Next.js 16** (App Router, Server Components, Turbopack)                                               |
| Language            | **TypeScript 5.9**                                                                                      |
| UI runtime          | **React 19**                                                                                            |
| Styling             | **Tailwind CSS 4** + `@tailwindcss/typography`                                                          |
| Components          | **Radix UI** primitives (Accordion, Popover, Icons) + Headless UI + Heroicons                           |
| State / data        | **React Query 5** for client cache, **Zustand 5** for filter state, React Server Components for fetches |
| Database (optional) | **Prisma 7** → **PostgreSQL** (generated client lives in `src/generated/prisma`)                        |
| Auth (optional)     | **NextAuth 4** with Microsoft Entra ID (see [Configuration](#configuration))                            |
| Microsoft Graph     | App-only client credentials flow (no user sign-in required for Message Center)                          |
| Feed parsing        | `fast-xml-parser`, `xml2js`, `rss-parser`                                                               |
| Sanitization        | `sanitize-html` with a shared feed allowlist                                                            |
| Telemetry           | Optional analytics and performance monitoring integrations                                              |
| Tests               | **Playwright 1.57** (Chromium, Firefox, WebKit)                                                         |
| Hosting target      | Vercel (Node 22.12+ or 24.0+ with Next.js 16)                                                           |

**Engines:** Node `^22.12.0 || ^24.0.0`, pnpm `>=9.0.0`.

---

## Architecture overview

```
                       ┌────────────────────────────────────┐
                       │            Browser (RSC)           │
                       │  React Server Components hydrate   │
                       │   client islands (filters, modals) │
                       └────────────┬───────────────────────┘
                                    │
                                    ▼
                       ┌────────────────────────────────────┐
                       │     Next.js 16 (App Router)        │
                       │  - Server Components fetch data    │
                       │  - Route handlers act as a server- │
                       │    side proxy for cross-origin /   │
                       │    bot-protected upstreams         │
                       └────┬───────────────┬───────────────┘
                            │               │
              client creds  │               │ public REST / RSS
                            ▼               ▼
            ┌──────────────────────┐  ┌──────────────────────┐
            │   Microsoft Graph    │  │  MSRC CVRF API +     │
            │  (Message Center)    │  │  *.microsoft.com     │
            └──────────────────────┘  │  RSS feeds (allow-   │
                                      │  listed)             │
                                      └──────────────────────┘
```

Key design choices:

- **Server-first data fetching.** `src/lib/api.server.ts` is marked `server-only`. Secrets never reach the browser.
- **No client-side Microsoft Graph tokens.** The browser talks to `/api/messages`; the server holds the Entra app credentials and proxies Graph.
- **Allowlist-secured RSS proxy.** `/api/proxy-rss` only fetches from a fixed list of `*.microsoft.com` hosts to prevent SSRF.
- **Strict MSRC input validation.** `/api/msrc?monthId=...` validates `monthId` against `^\d{4}-[A-Za-z]{3}$` before forwarding.
- **Caching.** Server fetches use Next.js `revalidate` hints (typically 1 hour for news, 24 hours for Graph). The Graph proxy disables caching for paginated responses that may exceed Next.js's 2 MB cache cap.
- **Per-request console silencing in production** (`src/lib/api.server.ts`, `src/app/layout.tsx`) to avoid leaking diagnostic payloads to hosting logs.

---

## Data sources

| Source                                                                                                                                                                                                                        | Used for                          | Auth                                      | Cache                 |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ----------------------------------------- | --------------------- |
| `graph.microsoft.com/v1.0/admin/serviceAnnouncement/messages`                                                                                                                                                                 | M365 Message Center               | App-only OAuth (client credentials)       | 24 h                  |
| `api.msrc.microsoft.com/cvrf/v3.0/updates` and `/cvrf/v3.0/cvrf/{monthId}`                                                                                                                                                    | MSRC CVE data                     | Public                                    | per-request           |
| `releaseplanner.azure-api.net/fabric/fabric-json/?productId=...`                                                                                                                                                              | Fabric roadmap                    | Public                                    | no-store              |
| `www.microsoft.com/releasecommunications/api/v2/m365` (+ `/m365/rss/{id}` for detail)                                                                                                                                         | AI at Work roadmap (incl. Dynamics 365, Power Platform, Dataverse) | Public                                    | no-store / 1 h        |
| `www.microsoft.com/releasecommunications/api/v2/azure`                                                                                                                                                                        | Azure updates                     | Public                                    | 1 h                   |
| `devblogs.microsoft.com/foundry/feed/`                                                                                                                                                                                        | Azure AI Foundry news             | Public RSS                                | 1 h                   |
| `devblogs.microsoft.com/*`, `blogs.windows.com`, `blogs.microsoft.com`, `techcommunity.microsoft.com`, `azure.microsoft.com`, `cloudblogs.microsoft.com`, `powerplatform.microsoft.com`, `www.microsoft.com`, `microsoft.com` | Product News feeds                | Public RSS via `/api/proxy-rss` allowlist | 10 min edge / 1 h app |
| `www.microsoft.com/releasecommunications/api/v2/m365` (filtered to Copilot Studio)                                                                                                                                                                                     | Copilot Studio roadmap items      | Public                                    | 1 h                   |
| `learn.microsoft.com/en-us/lifecycle/products/export/`                                                                                                                                                                        | Microsoft product lifecycle dates | Public                                    | daily                 |
| Bundled catalog snapshot (`src/data/copilot-agentic-platform/`) from `russrimmerman.com/copilot-agentic-platform/`                                                                                                           | Copilot and Agentic Platform chart (product list, descriptions, Learn links, release evidence) | Public (static, ships with the app) | weekly refresh PR (see below) |

If an upstream is down, feed pages show an actionable retry or unavailable state. Proxy routes use `502` or `503` when callers need to distinguish an upstream failure from an empty feed.

### Refreshing the Copilot and Agentic Platform data

The chart is served from JSON bundled with the app, so it never fetches at request time. The data is
refreshed from the author's own page, which embeds the catalog, descriptions, and icons and loads the
release and roadmap evidence from small modules:

```bash
node scripts/update-copilot-agentic-platform-data.mjs            # fetch, validate, rewrite the data files
node scripts/update-copilot-agentic-platform-data.mjs --check    # no writes; exit 1 if the data is out of date
node scripts/update-copilot-agentic-platform-data.mjs --summary out.json   # also write a before/after summary
```

- **Safe by construction.** Everything is fetched and validated (shape, status values, unique ids, every layer non-empty, links on an allowlist of official Microsoft and GitHub hosts, icons are PNG or self-contained SVG) before any file is written. The product count must stay within 80% to 200% of the committed snapshot; use `--allow-large-change` to override after reviewing a legitimate restructure. Failures exit non-zero with a specific message.
- **Deterministic.** Totals are computed from the data, key order and formatting are stable, and unchanged source data produces no diff.
- **Automated.** `.github/workflows/update-copilot-agentic-platform-data.yml` runs every Monday at 03:00 UTC (and on demand). If anything changed it pushes `automation/copilot-agentic-platform-data` and opens or updates a pull request showing the old and new snapshot date and product count; it never pushes to `main`.
- **Limitation.** Pull requests created with the default `GITHUB_TOKEN` do not start the Quality gates workflow. Close and reopen the refresh PR (or push an empty commit to its branch) to run CI before merging. The repository setting "Allow GitHub Actions to create and approve pull requests" must be on. No extra secrets are used.
- **Freshness on the page.** The header shows the catalog snapshot date and the release evidence checked date, both read from the JSON.

---

## Project structure

```
.
├── prisma/
│   └── schema.prisma            # User / Preference / PublishedListing models
├── public/                      # Static assets (icons, images)
│   ├── icons/azure/             # 1,000+ official Azure SVG icons by category
│   ├── images/
│   └── screenshots/             # Doc captures used by the README and /about tour
├── src/
│   ├── app/                     # Next.js App Router
│   │   ├── layout.tsx           # Theme provider, nav, error boundary, RQ provider
│   │   ├── page.tsx             # redirect → /home
│   │   ├── home/                # Landing dashboard
│   │   ├── about/
│   │   ├── message-center/      # M365 Message Center list
│   │   ├── message/[id]/        # Message detail
│   │   ├── m365-updates/        # Legacy path → redirects to /release-plans/m365
│   │   ├── m365-update/[id]/    # AI at Work roadmap item detail
│   │   ├── azure-updates/       # Legacy path → redirects to /release-plans/azure
│   │   ├── azure-update/[id]/   # Azure update detail
│   │   ├── fabric-roadmap/      # Fabric + Power Platform roadmap
│   │   ├── release-plans/       # Hub + /azure, /m365 (AI at Work roadmap), /fabric│   │   ├── msrc/                # MSRC vulnerabilities
│   │   ├── security/            # Security overview
│   │   ├── product-news/        # Aggregated product news + 15+ subroutes
│   │   ├── copilot-agentic-platform/ # Interactive Copilot and agentic platform chart
│   │   ├── powerplatd365/       # Legacy path → redirects (see next.config.js)
│   │   └── api/                 # 20+ route handlers (see below)
│   ├── components/              # Cards, filters, lists, nav, theme toggle
│   ├── data/
│   │   └── copilot-agentic-platform/ # Bundled catalog, descriptions, release/roadmap evidence, icon manifest
│   ├── lib/
│   │   ├── api.server.ts        # `server-only` Graph client (Message Center)
│   │   ├── api.client.ts        # Client-side RSS/news fetchers
│   │   ├── fabricApi.ts         # Fabric roadmap client
│   │   ├── getProductIcon.ts    # Product → icon mapping
│   │   ├── releasePlanIcons.ts
│   │   └── types.ts             # Shared TypeScript types
│   ├── generated/prisma/        # Auto-generated; gitignored
│   └── types/                   # Module declarations for SVG / xml2js
├── tests/                       # Playwright specs
├── playwright.config.ts
├── next.config.js               # Image whitelist, Turbopack root
├── tailwind.config.js
├── postcss.config.js
├── eslint.config.mjs
└── tsconfig.json
```

---

## Quick start

Prereqs: **Node 22.12+ or 24**, **pnpm 9+** (enable with `corepack enable`), and **Git**. Postgres is only required for Message Center persistence.

```bash
git clone https://github.com/russrimm/Pulse360.git
cd Pulse360
pnpm install
# Create .env.local — see Configuration below
pnpm dev
```

Open <http://localhost:3011>. The root path redirects to `/home`. `pnpm install` runs `prisma generate` (via `postinstall`) so the gitignored client in `src/generated/prisma` exists before `pnpm dev`.

> **No env vars?** RSS-driven pages still work. Message Center requires Postgres and Graph configuration. It is served openly when no interactive sign-in provider is configured; configure tenant sign-in to gate it, or set `MESSAGE_CENTER_PUBLIC=false` to block it outright.

## Reusable dotfiles

This repo now includes a reusable dotfiles template set under `.dotfiles/templates/` and a sync script at `scripts/sync-dotfiles.mjs`.

Supported files:

- `.gitignore`
- `.gitattributes`
- `.nvmrc`
- `.npmrc`
- `.prettierrc`
- `.cursorignore`
- `.eslintrc.json`

Sync to current repo (preview only):

```bash
pnpm dotfiles:check
```

Sync to current repo (write missing files, keep differing files):

```bash
pnpm dotfiles:sync
```

Sync to another repo and overwrite differences:

```bash
pnpm dotfiles:sync -- --target ../another-repo --force
```

Auto-populate all repos under a parent folder (safe mode: no overwrites):

```bash
pnpm dotfiles:sync:all
```

Auto-populate all repos and overwrite differing files:

```bash
pnpm dotfiles:sync:all -- --force
```

Control scan depth when auto-populating:

```bash
pnpm dotfiles:sync:all -- --max-depth 2
```

Sync only a subset:

```bash
pnpm dotfiles:sync -- --target ../another-repo --files .gitignore,.nvmrc
```

List available files:

```bash
pnpm dotfiles:sync -- --list
```

### Optional: bootstrap from a global dotfiles repo

If you keep canonical templates in a separate repo, use the bootstrap script. It will:

1. Clone (or update) your central dotfiles repo.
2. Copy templates from that repo into `.dotfiles/templates/` in this project.
3. Run the local sync script automatically.

Set your repo URL once per shell:

```bash
export DOTFILES_REPO_URL=git@github.com:you/dotfiles.git
```

Bootstrap and sync this repo (dry run):

```bash
pnpm dotfiles:bootstrap -- --dry-run
```

Bootstrap and sync this repo (apply changes):

```bash
pnpm dotfiles:bootstrap -- --force
```

Bootstrap and auto-populate all repos under parent folder:

```bash
pnpm dotfiles:bootstrap:all -- --force
```

Use a custom templates folder from the central repo:

```bash
pnpm dotfiles:bootstrap -- --repo git@github.com:you/dotfiles.git --templates-path dotfiles/templates --force
```

### Bootstrap tools, extensions, skills, and agents

Use the manifest-driven bootstrap script to enforce your full developer baseline:

- CLI tools (apt packages)
- npm global packages
- VS Code extensions
- Copilot user assets (skills, agents, prompts)
- repo dotfile templates

Manifest file:

- `.dotfiles/bootstrap-manifest.json`

Copilot user asset source folder:

- `.dotfiles/copilot-user/`

Run bootstrap in dry-run mode:

```bash
pnpm dotfiles:bootstrap -- --repo git@github.com:you/dotfiles.git --all-repos --scan-root .. --dry-run
```

Apply bootstrap for all repos:

```bash
pnpm dotfiles:bootstrap -- --repo git@github.com:you/dotfiles.git --all-repos --scan-root .. --force
```

Skip selected setup phases:

```bash
pnpm dotfiles:bootstrap -- --repo git@github.com:you/dotfiles.git --all-repos --skip-tools --skip-extensions
```

Set your repo URL once:

```bash
export DOTFILES_REPO_URL=git@github.com:you/dotfiles.git
pnpm dotfiles:bootstrap -- --all-repos --scan-root .. --force
```

---

## Configuration

### Required environment variables

Pulse 360° reads its configuration from a `.env.local` file at the repo root (Next.js convention — automatically gitignored).

| Variable              | Required?               | Purpose                                                                                                                                |
| --------------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `AZURE_CLIENT_ID`     | Yes, for Message Center | Application (client) ID of the Entra app registration                                                                                  |
| `AZURE_TENANT_ID`     | Yes, for Message Center | Directory (tenant) ID                                                                                                                  |
| `AZURE_CLIENT_SECRET` | Yes, for Message Center | Client secret value (treat as a password — rotate regularly)                                                                           |
| `AZURE_API_URL`       | No                      | Overrides the Graph base URL. Defaults to `https://graph.microsoft.com/v1.0`. Useful only for Graph national clouds (e.g. Gov, China). |

Create `.env.local` (use placeholders — never commit real secrets):

```ini
# Microsoft Graph — app-only credentials
AZURE_CLIENT_ID=00000000-0000-0000-0000-000000000000
AZURE_TENANT_ID=00000000-0000-0000-0000-000000000000
AZURE_CLIENT_SECRET=replace_with_real_secret_value
# Optional override:
# AZURE_API_URL=https://graph.microsoft.com/v1.0
```

### Required environment variables (Message Center cache)

| Variable       | Purpose                                                                                                                                                                                                     |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL` | Postgres connection string used by Prisma to cache Microsoft Graph **Message Center** updates. Required for the `/message-center` route. See [Database (Prisma) — Neon quickstart](#database-prisma) below. |

### Optional environment variables

| Variable                                                                                                               | Purpose                                                                                                                                                                                   |
| ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXTAUTH_URL`, `NEXTAUTH_SECRET`, `AUTH_AZURE_AD_CLIENT_ID`, `AUTH_AZURE_AD_CLIENT_SECRET`, `AUTH_AZURE_AD_TENANT_ID` | Recommended for production. Enables single-tenant sign-in and protects Message Center list/detail routes. Use an interactive app registration separate from the Graph daemon credentials. |
| `MESSAGE_CENTER_PUBLIC`                                                                                                | Optional override. `true` allows anonymous access even when sign-in is configured. `false` blocks anonymous access (routes fail closed when sign-in is unconfigured). Unset defers to whether sign-in is configured.              |
| `SERVICE_HEALTH_PUBLIC`                                                                                                | Same semantics as `MESSAGE_CENTER_PUBLIC`, applied to `/service-health` and `/api/service-health/m365`.                                                                                  |
| `AZURE_HEALTH_SUBSCRIPTION_IDS` | Optional comma-separated subscription GUIDs for Azure Service Health. When set it is an allowlist (only these subscriptions can be shown, and only if the app identity can also read them) and the first match is the default selection. |
| `AZURE_USE_MANAGED_IDENTITY`, `AZURE_MANAGED_IDENTITY_CLIENT_ID` | Optional. Use an Azure managed identity instead of a client secret for Azure Resource Manager (`true` to opt in; the client ID selects a user-assigned identity). An App Service managed identity is also detected automatically when no client secret is configured. |
| `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_API_KEY`, `AZURE_OPENAI_DEPLOYMENT`, `AZURE_OPENAI_API_VERSION`                | Optional [AI Insights](#optional-ai-insights) using Azure OpenAI (checked first). Endpoint must be an `https://<resource>.openai.azure.com` style host. `AZURE_OPENAI_API_VERSION` defaults to `2024-10-21`. |
| `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_BASE_URL`                                                                    | AI Insights using OpenAI or an OpenAI-compatible endpoint (checked second). `OPENAI_MODEL` defaults to `gpt-4o-mini`; `OPENAI_BASE_URL` must be `https` and defaults to `https://api.openai.com`. |
| `GITHUB_MODELS_TOKEN` (or `GITHUB_TOKEN`), `GITHUB_MODEL`                                                              | AI Insights using GitHub Models (checked last). The token needs the `models:read` permission. `GITHUB_MODEL` defaults to `openai/gpt-4o-mini`. Prefer `GITHUB_MODELS_TOKEN`: many hosts set `GITHUB_TOKEN` for unrelated reasons. |
| `AI_DAILY_LIMIT`                                                                                                       | Maximum model calls per UTC day across all AI routes. Default `200`, maximum `100000`. Cache hits do not count.                                                                          |
| `AI_INSIGHTS_PUBLIC`                                                                                                   | Same semantics as `MESSAGE_CENTER_PUBLIC`, applied to AI routes for public sources (Azure, AI at Work roadmap, Fabric, Product News, release-plan digest). Message Center and Service Health AI use their own flags. |

### Guided Report

`/guided-report` is a server-rendered wizard with no client state: every choice lives in the URL, so a report can be bookmarked or shared, and every step is a plain GET form that works with the keyboard.

1. **Sources.** Message Center, Microsoft 365 updates, Release plans (preview and general availability milestones from the AI at Work roadmap; Release Planner is retired and unused), Azure updates, Service Health, Security updates (MSRC monthly release notes), and Product news (twelve Microsoft blogs).
2. **Dates and filters.** An inclusive UTC date range (default last 30 days, maximum 366 days, quick ranges included) and a product/area filter whose options come from the data in that range.
3. **Preview and export.** One section per source with an explicit state: results, empty, loading, sign-in required, not configured, or unavailable. Downloads: PowerPoint (`.pptx`, built on the server with the `pptxgenjs` package), Word-friendly HTML, CSV, and Markdown.

Design notes:

- **Server loaders only.** Sources reuse the existing server data layers (`getMessageCenterAccess`, `fetchBriefingSources`, the cached M365 and Azure update summaries, `getM365Health`, and the Microsoft feed fetcher); the browser never re-fetches. Product news feeds and the MSRC updates list have no shared loader, so `src/lib/reports/sources.server.ts` reads them directly (keep its feed list in sync with the `/api/*-news` routes).
- **Tenant data is gated.** Message Center and Service Health run behind `getTenantAccess` (`MESSAGE_CENTER_PUBLIC`, `SERVICE_HEALTH_PUBLIC`). A signed-out or unconfigured caller never reaches the loader; the section says why instead.
- **Bounded.** Each source keeps up to 200 items, each loader has a 20 second timeout, the PowerPoint deck shows up to 48 rows per source (CSV carries the full capped list), the date range and filter count are capped, and the export route rate limits bursts.
- **Escaped at the boundary.** Loaders reduce feed HTML to plain text and cap its length. HTML export escapes every value, Markdown escapes table syntax and HTML, CSV prefixes cells that start with `=`, `+`, `-`, `@`, tab, or carriage return, PowerPoint text is plain, and only `https` links (or site paths resolved against the request origin) are emitted.
- **Service Health covers the last 30 days only** (the Graph window the app already loads); the report says so when the range reaches further back. Azure Service Health is subscription-scoped and is not a report source.
- **Optional AI.** When AI Insights is configured, step 3 shows the Message Center "top 5 this week" digest through the shared `AiInsights` slot. It is not part of the exports.

### Optional: AI Insights

AI Insights adds plain-language impact summaries to individual items and a "top 5 most impactful changes this week" digest. It is **off by default**: with no provider configured, `/api/ai/status` reports `{ "enabled": false }`, the AI routes return `503`, and no AI control is rendered anywhere.

- **Provider selection** is by environment variables, first match wins: Azure OpenAI, then OpenAI, then GitHub Models. All three use the OpenAI chat-completions format, so no SDK is needed. Use a chat model such as `gpt-4o-mini`.
- **Where it appears.** A single `AiInsights` component is mounted on Message Center detail, Service Health issue detail, Azure update and AI at Work roadmap detail, Fabric roadmap detail, and Product News cards. Digests appear on the Message Center page and the Release Plans hub (Azure plus AI at Work roadmap, last 7 days). Release Planner (`releaseplans.microsoft.com`) is retired and is not used.
- **Cost controls.** Results are cached in Postgres (`ApiCache`), so identical items are never summarized twice; calls are limited per UTC day (`AI_DAILY_LIMIT`, tracked in `ApiUsage`). Without `DATABASE_URL` the cache and counter are in memory per instance, which only loosely bounds spend on serverless.
- **Access.** Tenant data follows its existing gate (`MESSAGE_CENTER_PUBLIC`, `SERVICE_HEALTH_PUBLIC`, sign-in). Public sources use `AI_INSIGHTS_PUBLIC` with the same semantics, so a deployment with sign-in configured requires sign-in for AI too.
- **Safety.** Keys never leave the server. Message Center, Service Health, Azure, and AI at Work items are resolved server-side from IDs, so the API cannot be used to summarize arbitrary text. Feed text is reduced to plain text, length capped, and fenced as untrusted data in the prompt. Model output is parsed defensively, stripped of HTML and links, and rendered as plain text; links in digests are built by the server, never by the model. Summaries are labeled as AI-generated.

### Creating the Microsoft Entra app registration

The Message Center calls Microsoft Graph with the **application** permission `ServiceMessage.Read.All` (admin-consented, app-only — no user is signed in). Microsoft 365 Service Health (`/service-health`) additionally needs the **application** permission `ServiceHealth.Read.All` on the same app registration (also admin-consented).

1. Sign in to the [Microsoft Entra admin center](https://entra.microsoft.com) as an admin of the tenant whose Message Center you want to surface.
2. **Identity → Applications → App registrations → New registration.** Name it (e.g. `Pulse 360 - Message Center Reader`). Account type: **Single tenant**. Leave redirect URI blank.
3. Copy **Application (client) ID** → `AZURE_CLIENT_ID`.
4. Copy **Directory (tenant) ID** → `AZURE_TENANT_ID`.
5. **Certificates & secrets → New client secret.** Copy the **Value** (you cannot see it again) → `AZURE_CLIENT_SECRET`.
6. **API permissions → Add a permission → Microsoft Graph → Application permissions → `ServiceMessage.Read.All` (Message Center) and `ServiceHealth.Read.All` (Service Health) → Add.**
7. **Grant admin consent** for the directory. Without this, the token request will succeed but Graph will return `403`. Service Health shows a "Microsoft Graph denied access" message naming `ServiceHealth.Read.All` when that permission or its consent is missing.

For production, create a second, single-tenant Entra app registration for interactive sign-in. Add the web redirect URI `${NEXTAUTH_URL}/api/auth/callback/azure-ad`, then set `AUTH_AZURE_AD_CLIENT_ID`, `AUTH_AZURE_AD_CLIENT_SECRET`, `AUTH_AZURE_AD_TENANT_ID`, `NEXTAUTH_URL`, and `NEXTAUTH_SECRET`. Do not reuse the app-only Graph secret.

Message Center contains tenant-specific administrator communications. When interactive sign-in is not configured there is no way for a caller to authenticate, so the routes are served openly. To restrict them, either configure the interactive Entra app registration above (anonymous callers are then redirected to sign in) or set `MESSAGE_CENTER_PUBLIC=false` to fail closed. Setting `MESSAGE_CENTER_PUBLIC=true` keeps the routes anonymous even after sign-in is configured.

You should now be able to start the app and load `/message-center` with live tenant messages.

### Azure Service Health (Azure Resource Manager)

`/azure-service-health` reads Azure Resource Health through the Azure Resource Manager REST API (`https://management.azure.com`) with an **app-only** token for `https://management.azure.com/.default`. It shows the Service Health events, tenant emerging issues, resource availability statuses, and impacted resources of one subscription at a time.

- **Authorization is Azure RBAC, not Graph.** Assign the Azure **Reader** role to the same app registration (or to the managed identity) on each subscription you want to show: **Subscription → Access control (IAM) → Add role assignment → Reader → select the service principal**. Role assignments can take a few minutes to apply. Without the role the page shows "Azure denied access to Service Health" or, when no subscription is readable, "No Azure subscriptions to show".
- **Credentials.** The shared `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, and `AZURE_CLIENT_SECRET` are reused. When deployed on Azure, prefer a managed identity: enable a system-assigned identity on the app (App Service is detected automatically) or set `AZURE_USE_MANAGED_IDENTITY=true` (plus `AZURE_MANAGED_IDENTITY_CLIENT_ID` for a user-assigned identity) and no secret is needed.
- **Subscription selection.** The page lists the subscriptions the identity can read, intersected with `AZURE_HEALTH_SUBSCRIPTION_IDS` when it is set. The viewer's choice is stored in an HttpOnly cookie, and a client-supplied subscription ID is never trusted: it must be a GUID, be on the allowlist, and appear in the subscription list returned by Azure, every time it is used. With a single readable subscription (or a configured default) nothing needs to be chosen.
- **Access gate.** Both Azure and Microsoft 365 Service Health use `SERVICE_HEALTH_PUBLIC` and the same sign-in rules as Message Center.
- **Not verified live in CI.** Unit tests cover token acquisition, subscription access, ARM normalization, and the ARM client with a mocked `fetch`; the Playwright spec asserts page and API invariants but cannot intercept the server-side ARM calls.

### Database (Prisma)

Pulse 360 uses Postgres via Prisma to **cache Microsoft Graph Message Center updates**. Microsoft's live Graph feed drops messages once they are archived or expired; the cache preserves them so they remain viewable in the UI with an **Archived** or **Expired** badge.

**Refresh:** GitHub Actions syncs every 15 minutes, Vercel Cron provides a daily backstop, and requests trigger a non-blocking stale-data safety refresh. Syncs upsert every row and reconcile missing rows as `archived` or `expired`; nothing is hard-deleted.

#### Neon quickstart (recommended — free tier, scales to zero)

1. Create a free project at [neon.tech](https://neon.tech).
2. Copy the **pooled** connection string (uses PgBouncer, works in serverless).
3. Add it to `.env.local`:

   ```bash
   echo 'DATABASE_URL="postgresql://user:pass@ep-xxxx-pooler.region.aws.neon.tech/neondb?sslmode=require"' >> .env.local
   ```

4. Generate the Prisma client and apply the schema:

   ```bash
   pnpm exec prisma generate
   pnpm exec prisma migrate deploy
   ```

5. In Vercel, add `DATABASE_URL` under the project's **Environment Variables**, using the same connection string. The `build` script already runs `prisma generate && prisma migrate deploy` so new migrations reach production automatically on each deploy.

#### Notes

- Prisma 7 requires `prisma.config.ts` at the repo root (already committed). The datasource URL is read from `DATABASE_URL` there — do **not** re-add `url` to `schema.prisma`.
- The generated client is **not** committed (`/src/generated/prisma` is in `.gitignore`); `pnpm build` and CI run `prisma generate`.
- Any Postgres-compatible provider works (Neon, Supabase, Azure Database for PostgreSQL, local Postgres in Docker). SQLite is not suitable for production serverless deployments because their filesystems are not durable application storage.
- Optional: `pnpm exec prisma studio` opens a GUI to browse the cached rows.

---

## Running the app

| Command               | What it does                                          |
| --------------------- | ----------------------------------------------------- |
| `pnpm dev`            | Start Next.js with Turbopack on port 3000             |
| `pnpm build`          | Generate Prisma, apply configured migrations, and build |
| `pnpm start`          | Serve the production build                            |
| `pnpm clean`          | Delete `.next/`                                       |
| `pnpm lint`           | ESLint over the whole repo                            |
| `pnpm lint:fix`       | ESLint with autofix                                   |
| `pnpm type-check`     | `tsc --noEmit` (no emit, types only)                  |
| `pnpm format`         | Prettier over the whole repo                          |
| `pnpm exec playwright test` | Run Playwright tests across Chromium, Firefox, WebKit |

---

## Routes reference

### Pages

| Path                             | Purpose                                                           |
| -------------------------------- | ----------------------------------------------------------------- |
| `/`                              | Redirects to `/home`                                              |
| `/home`                          | Landing dashboard                                                 |
| `/about`                         | About / contact                                                   |
| `/message-center`                | M365 Message Center list (search, filter, badges, impact pills)   |
| `/message/[id]`                  | Message detail                                                    |
| `/briefing`                      | Weekly Customer Briefing (`?week=YYYY-MM-DD&scope=both\|power-platform\|copilot-studio`) |
| `/guided-report`                 | Guided Report wizard (`?step=1\|2\|3&sources=a,b&from=YYYY-MM-DD&to=YYYY-MM-DD&product=X`) |
| `/service-health`                | M365 Service Health: service status, incidents and advisories     |
| `/service-health/[id]`           | Service health issue detail with Microsoft's update posts and post-incident review download |
| `/azure-service-health`         | Azure Service Health: events, emerging issues, resource availability, impacted resources |
| `/m365-updates`                  | Legacy path — redirects to `/release-plans/m365`                  |
| `/m365-update/[id]`              | AI at Work roadmap item detail                                    |
| `/azure-updates`                 | Legacy path — redirects to `/release-plans/azure`                 |
| `/azure-update/[id]`             | Azure update detail                                               |
| `/fabric-roadmap`                | Fabric + Power Platform roadmap (grouped, collapsible)            |
| `/fabric-roadmap/[id]`           | Roadmap item detail                                               |
| `/release-plans`                 | Hub page                                                          |
| `/release-plans/azure`           | Azure release planner                                             |
| `/release-plans/m365`            | AI at Work roadmap (incl. Dynamics 365 + Power Platform)          |
| `/release-plans/fabric`          | Fabric release planner                                            |
| `/release-plans/dynamics-power`  | Legacy path — redirects to the AI at Work roadmap, filtered to Dynamics 365 + Power Platform |
| `/release-plans/roadmap`         | Legacy path — same redirect as above                              |
| `/release-plan/[id]`             | Legacy path — redirects to `/release-plans/m365`                  |
| `/msrc`                          | MSRC CVE list with month picker                                   |
| `/security`                      | Security overview                                                 |
| `/product-news`                  | Aggregated product news hub                                       |
| `/product-news/all-things-azure` | All Things Azure                                                  |
| `/product-news/author`           | Microsoft news authors index                                      |
| `/product-news/azure-ai-foundry` | Azure AI Foundry blog                                             |
| `/product-news/azure-ai-ml`      | Azure AI / ML blog                                                |
| `/product-news/copilot`          | Copilot news                                                      |
| `/product-news/copilot-studio`   | Copilot Studio roadmap items (from the AI at Work roadmap)        |
| `/product-news/fabric-blog`      | Microsoft Fabric blog                                             |
| `/product-news/microsoft-news`   | Microsoft news                                                    |
| `/product-news/power-automate`   | Power Automate blog                                               |
| `/product-news/power-bi`         | Power BI blog                                                     |
| `/product-news/power-platform`   | Power Platform blog                                               |
| `/product-news/semantic-kernel`  | Semantic Kernel blog                                              |
| `/product-news/tech-community`   | Tech Community                                                    |
| `/product-news/vscode`           | VS Code blog                                                      |
| `/product-news/windows`          | Windows blog                                                      |
| `/powerplatd365`                 | Legacy path — redirects to `/release-plans`                       |
| `/powerplatd365/release-plans`   | Legacy path — redirects to the AI at Work roadmap, filtered to Dynamics 365 + Power Platform |
| `/ms-lifecycle`                  | Microsoft product lifecycle — end-of-support and retirement dates |
| `/copilot-agentic-platform`      | Interactive chart of the Microsoft Copilot and agentic platform   |

### API routes

All routes are under `/api/*`. The protected sync endpoint performs the only mutation.

| Route                                                                                                | Upstream / behavior                                                                                              |
| ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `/api/messages`                                                                                      | Authenticated Message Center list; returns `503` when configuration or upstream data is unavailable              |
| `/api/health`                                                                                        | Uncached application readiness and Message Center sync status                                                    |
| `/api/service-health/m365`                                                                           | Tenant-gated JSON snapshot of M365 Service Health (cached ~60 s); `502` when Graph denies access (`ServiceHealth.Read.All`), `429` when throttled |
| `/api/service-health/m365/incident-report?id=XX123456` | Tenant-gated relay of a Microsoft 365 post-incident review (Word or PDF). Validates the issue ID, sends the app token only to `graph.microsoft.com`, caps the size, rate limits, and forces a download with `nosniff` unless the payload is a real PDF |
| `/api/service-health/azure` | Tenant-gated JSON snapshot of Azure Service Health for one subscription (`?subscription=<guid>`, checked against the readable subscriptions; cached ~120 s) |
| `/api/service-health/azure/subscriptions` | Tenant-gated list of selectable Azure subscriptions and the current selection |
| `/api/service-health/azure/impacted-resources?subscription=<guid>&event=<id>` | Tenant-gated impacted resources for one Azure event |
| `POST /api/service-health/azure/selection` | Same-origin form post that validates a subscription and stores it in an HttpOnly cookie |
| `/api/cron/sync-messages`                                                                            | Bearer-protected Message Center synchronization                                                                  |
| `/api/briefing/digest?days=7&format=csv\|json\|md`                                                    | Message Center digest of Power Platform and Copilot Studio posts (`days` 1–90). Same access gate as `/api/messages`; CSV cells that start with `=`, `+`, `-`, or `@` are prefixed with `'` to block formula injection |
| `/api/cron/briefing-snapshot`                                                                        | Bearer-protected Monday job that upserts the week's briefing items per product into `BriefingSnapshot` (`?week=YYYY-MM-DD` Monday to re-run a week) |
| `/api/reports/export?format=pptx\|html\|csv\|md&sources=…&from=…&to=…&product=…`                    | Guided Report download built by the same server loaders as the wizard preview. Tenant sources are gated per source (a denied source is reported in the file, never loaded); validates every parameter (`400`), limits bursts (`429`), is `no-store`, and serves attachments with `nosniff` and a sandboxing CSP |
| `/api/ai/status`                                                                                     | `{ enabled, provider }` for optional AI Insights; never returns keys or endpoints                                |
| `/api/ai/summarize` (POST)                                                                           | Plain-language summaries for up to 10 items (`{ source, ids }`, or `{ source, items }` for Fabric and Product News). Gated per source; `503` when no provider is configured, `429` at the daily limit |
| `/api/ai/impact-digest?source=messagecenter\|releaseplans&limit=5`                                  | Top N most impactful changes in the last 7 days; same gating and errors as `/api/ai/summarize`                   |
| `/api/image-proxy?url=https://...`                                                                   | Allowlisted Microsoft image proxy; rejects redirects, non-images, SVG, and oversized responses                  |
| `/api/mslifecycle`                                                                                   | Cached Microsoft Lifecycle data with stale-data fallback                                                         |
| `/api/msrc?monthId=YYYY-Mmm`                                                                         | Proxies MSRC CVRF months list or a specific month; validates `monthId` strictly                                  |
| `/api/proxy-rss?url=https://...`                                                                     | Allowlisted RSS proxy (microsoft.com hosts only); rejects non-https, unknown hosts, and follows manual redirects |
| `/api/azure-ai-foundry-news`                                                                         | DevBlogs RSS for Azure AI Foundry                                                                                |
| `/api/azure-ai-ml-news`                                                                              | DevBlogs / AI feed                                                                                               |
| `/api/copilot-news`                                                                                  | Copilot feed                                                                                                     |
| `/api/copilot-studio-news`                                                                           | Returns Copilot Studio items from the AI at Work roadmap (JSON; 502 when the roadmap is unavailable)                                                               |
| `/api/fabric-blog-news`                                                                              | Fabric blog RSS                                                                                                  |
| `/api/learn-blog-news`                                                                               | Learn blog RSS                                                                                                   |
| `/api/microsoft-news`                                                                                | Aggregated Microsoft news feed                                                                                   |
| `/api/microsoft-news-authors`                                                                        | Author index                                                                                                     |
| `/api/power-apps-news`, `/api/power-automate-news`, `/api/power-bi-news`, `/api/power-platform-news` | Per-product blog RSS                                                                                             |
| `/api/semantic-kernel-news`                                                                          | Semantic Kernel feed                                                                                             |
| `/api/tech-community-news`                                                                           | Tech Community feed                                                                                              |
| `/api/auth/[...nextauth]`                                                                            | NextAuth Microsoft Entra ID sign-in routes                                                                       |

---

## Using the site

- **Global search.** Every list page has a search bar. Matching is case- and whitespace-insensitive against title, product name, and (where applicable) message ID.
- **Filters.** Product, Area, Date, and Major Changes filters live above each list. Message Center filters are reflected in the URL so filtered views can be bookmarked and shared.
- **Lifecycle export.** The Microsoft Lifecycle page exports the current filtered rows and visible columns as CSV.
- **Weekly briefing.** `/briefing` drafts a Power Platform / Copilot Studio email for a Monday week key (UTC). The briefing covers the seven days before that Monday (start inclusive, end exclusive), puts action-needed items first, and lets you edit the greeting, introduction, closing, and per-item summaries or drop items. **Copy for Outlook** writes rich HTML plus plain text with `ClipboardItem` (falling back to `execCommand('copy')`); Message Center HTML is sanitized before it enters the email. Past weeks load from the Monday snapshot when one exists. The Message Center page also has an **Export 7-day digest** button. Both require the same access as Message Center (sign-in or `MESSAGE_CENTER_PUBLIC`), and `BriefingSnapshot` needs `DATABASE_URL` and `pnpm prisma migrate deploy` (done by `pnpm build`).
- **Release plan section.** The briefing's "Coming soon" section reads through a small provider interface (`src/lib/briefing/release-plan.ts`). Release Planner (`releaseplans.microsoft.com`) was retired on November 15, 2026 (Message Center MC1461529) and redirects to the AI at Work roadmap, so the default provider (`release-plan.server.ts`) reads the roadmap through `getM365Updates`. When the roadmap returns nothing, the email says the source is unavailable instead of silently omitting the section.
- **Drill-through.** Every card is fully clickable. Detail pages preserve the product tab and impact context — see the [detail drill-through screenshot](#detail-drill-through).
- **MSRC month picker.** `/msrc` exposes a dropdown of every month MSRC has published a CVRF report for. Pick a month → the page re-fetches the per-month CVE bundle. Each CVE expands to show product, max severity, KB article links, downloads, weakness (CWE), and revision history.
- **Theme.** Use the toggle in the top-right to switch light / dark / system.
- **Keyboard nav.** Top-level nav, popovers, and cards are reachable by `Tab`. `Esc` closes popovers and modals.

---

## Testing

Playwright is configured for Chromium, Firefox, and WebKit. It starts a managed production server locally and a development server in CI.

```bash
pnpm exec playwright install      # one-time browser binaries
pnpm exec playwright test         # all browsers, all tests
pnpm exec playwright test --ui    # interactive mode
pnpm exec playwright show-report  # last HTML report
```

Specs live in `tests/`; the Playwright `webServer` configuration starts the app automatically unless `PLAYWRIGHT_BASE_URL` points to an existing server.

The Copilot and Agentic Platform data refresh has its own offline spec, which needs no browser or server, using a small synthetic fixture (success, structure change, implausible drop, untrusted links and icons):

```bash
pnpm exec playwright test tests/copilot-agentic-platform-refresh.spec.ts --project=chromium
```

The scheduled workflows are `update-lifecycle-data.yml` (lifecycle JSON, pushes to `main`) and `update-copilot-agentic-platform-data.yml` (platform chart data, opens a pull request); see [Refreshing the Copilot and Agentic Platform data](#refreshing-the-copilot-and-agentic-platform-data).

---

## Linting, formatting, and type checks

```bash
pnpm lint              # ESLint (flat config in eslint.config.mjs)
pnpm lint:fix          # ESLint with autofix
pnpm type-check        # tsc --noEmit
pnpm format            # Prettier write
```

The ESLint config covers TypeScript, React, Next.js, JSON, CSS, and Markdown files. A pre-commit hook is **not** wired up; add one (e.g. `husky` + `lint-staged`) if your workflow needs it.

---

## Regenerating screenshots

Documentation screenshots are captured from a running instance of this app, never hand-edited, and
stored once in `public/screenshots/` for both the README and the `/about` visual tour.

```bash
# Terminal 1 — serve a production build
pnpm build
pnpm start --hostname 127.0.0.1 --port 43128

# Terminal 2 — capture everything in dark and light mode
pnpm screenshots

# ...or refresh a single page
pnpm screenshots msrc ms-lifecycle
```

Point the script somewhere else with `SCREENSHOT_BASE_URL` (for example the deployed site). Each
target is captured at 1280×800 in both themes and written as `<target>-dark.png` /
`<target>-light.png`. Target names are listed in `scripts/capture-screenshots.mjs`.

`message-center` is marked optional because it needs Microsoft Graph credentials and a database; it
is skipped rather than replaced with an error page when those are missing. Run the capture from an
environment with tenant credentials to refresh it.

---

## Deployment

Pulse 360° runs on **Vercel** (production), on **Azure** through the Azure Developer CLI (`azd`), or anywhere that runs a **Docker** container. All options serve the same app; none changes the others.

| Option                                        | Best for                                     | Hosting                                                      | Database                                                  | Prerequisites                                                                              |
| --------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| [Vercel](#vercel-production)                  | The default hosted site                      | Vercel (serverless)                                          | Bring your own Postgres (for example Neon)                | Vercel account, optional Postgres                                                          |
| [Azure with `azd`](#azure-with-azd)           | A complete, repeatable Azure environment     | Azure Container Apps, Key Vault, managed identity            | Azure Database for PostgreSQL Flexible Server (included)  | Azure subscription, Azure CLI, `azd`, PowerShell 7 (`pwsh`)                                |
| [Docker](#docker)                             | Local runs, any container host, GHCR         | Anything that runs a container                               | Postgres in Compose, or your own                          | Docker with Compose v2                                                                     |
| [App Service package](#azure-app-service-package-deploy) | Existing single-app App Service deployment | Azure App Service B1 (zip of the standalone build)           | Not provisioned                                           | Azure CLI, Node.js 24, pnpm                                                                |

Whichever option you use, Message Center needs a database, Microsoft Graph credentials, and (recommended) sign-in. See [Configuration](#configuration).

### Vercel (production)

1. Import this GitHub repository into Vercel. Vercel detects the Next.js application and uses `pnpm build`.
2. Add environment variables in the Vercel project:
   - `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_CLIENT_SECRET` (or `AZURE_API_URL` pointing at your APIM endpoint in APIM mode)
   - `DATABASE_URL` — required for `/message-center` (see [Database (Prisma)](#database-prisma))
   - Interactive Entra and NextAuth variables listed above (recommended); otherwise Message Center remains unavailable unless explicitly made public
3. Deploy the project. The `build` script generates the Prisma client, applies configured migrations, and builds the app.

`next.config.js` produces `output: 'standalone'` everywhere except Vercel (the `VERCEL` variable is set there), so Docker and Azure builds are self-contained while Vercel keeps its own packaging.

### Azure with `azd`

`azure.yaml` and `infra/azd/` provision and deploy Pulse 360° with one command. They are separate from `infra/main.bicep`, which is the [App Service package deployment](#azure-app-service-package-deploy) below.

**What gets created** (resource group `rg-<environment>`):

- Azure Container Apps environment and app (external HTTPS ingress, 1–3 replicas, 0.5 vCPU / 1 GiB)
- Azure Container Registry (Basic); `azd` builds the image remotely, so local Docker is not required
- Azure Database for PostgreSQL Flexible Server (Burstable `Standard_B1ms`, version 17, 32 GiB) with an `AllowAzureServices` firewall rule
- Key Vault (RBAC) holding `database-url`, `postgres-admin-password`, `nextauth-secret`, `cron-secret`, and the Entra client secrets
- A user-assigned managed identity that pulls from the registry and reads Key Vault. The container app consumes secrets through Key Vault references, so no secret value appears in the template or the app configuration
- Log Analytics (container logs) and Application Insights. The connection string is exposed as `APPLICATIONINSIGHTS_CONNECTION_STRING`; the app does not ship a telemetry SDK, so Application Insights receives data only once one is added
- Startup and liveness probes on `/api/health`. Migrations run automatically at container start

**Prerequisites:** an Azure subscription where you can create resources and role assignments (Owner, or Contributor plus User Access Administrator); [Azure CLI](https://learn.microsoft.com/cli/azure/install-azure-cli), [`azd`](https://learn.microsoft.com/azure/developer/azure-developer-cli/install-azd), and [PowerShell 7](https://learn.microsoft.com/powershell/scripting/install/installing-powershell) (`pwsh`) for the post-provision hook. Creating the Entra app registrations needs an account that can create applications; granting admin consent needs a Global Administrator, Privileged Role Administrator, or Cloud Application Administrator.

```bash
az login
azd auth login
azd up          # prompts for environment name, subscription, and region
```

**Post-provision hook.** After provisioning, `scripts/create-entra-app.ps1` creates or reuses two single-tenant app registrations:

- **Pulse 360 - Graph reader** — app-only Microsoft Graph permissions, with admin consent attempted. Its client secret goes to Key Vault and into `AZURE_CLIENT_ID` / `AZURE_CLIENT_SECRET`.
- **Pulse 360 - Sign-in** — interactive sign-in for Message Center, with redirect URI `https://<app>/api/auth/callback/azure-ad`. It sets the `AUTH_AZURE_AD_*` variables.

Secrets are written to Key Vault only; they are never printed or stored in the `azd` environment. If the hook fails (for example, without Entra permissions), provisioning still succeeds; fix the cause and run `azd hooks run postprovision`. Pass `-SkipSignIn`, or set `SKIP_SIGNIN=true`, to skip the sign-in app; add `-RotateSecrets` to issue new secrets.

**Adding Graph permissions for later features.** Permissions are configuration. The defaults live in `scripts/graph-permissions.json` (currently `ServiceMessage.Read.All`). A feature that needs more adds the permission name to that file, or you can set it per environment, then re-run the hook:

```bash
azd env set GRAPH_APPLICATION_PERMISSIONS "ServiceHealth.Read.All"
azd hooks run postprovision
```

Names are resolved to app-role IDs against Microsoft Graph at run time. Consent is required again for newly added permissions.

**Message Center sync.** `MESSAGE_CENTER_PUBLIC` defaults to `false`, so tenant data requires sign-in. The 15-minute sync runs from GitHub Actions (`sync-message-center.yml`); set the repository secrets `SYNC_URL` to `https://<app>/api/cron/sync-messages` and `CRON_SECRET` to the Key Vault `cron-secret` value (`az keyvault secret show --vault-name <vault> --name cron-secret --query value -o tsv`). Vercel Cron does not apply here.

**Settings** (`azd env set NAME value`, then `azd provision`): `MESSAGE_CENTER_PUBLIC`, `POSTGRES_SKU_NAME`, `POSTGRES_SKU_TIER`, `MIN_REPLICAS`, `MAX_REPLICAS`. Redeploy code with `azd deploy`; remove everything with `azd down --purge`.

**Limits to know about.** PostgreSQL uses password authentication and a public endpoint restricted to Azure services; use virtual-network integration if your policy requires private access. Message Center data is a tenant resource, so keep sign-in enabled.

### Docker

The root `Dockerfile` builds a multi-stage production image (Node 24, standalone Next.js output, non-root user, `HEALTHCHECK` on `/api/health`). The entrypoint applies Prisma migrations when `DATABASE_URL` is set (`RUN_MIGRATIONS=false` disables it), then starts the server.

**Local run with Postgres** (loopback only, port 3000):

```bash
docker compose up --build
curl http://localhost:3000/api/health
```

Put optional settings (Graph credentials, sign-in, `CRON_SECRET`) in a `.env` file next to `docker-compose.yml`; see `.env.example`. Compose variables `PULSE360_PORT` and `POSTGRES_PASSWORD` change the published port and local database password. Remove the data volume with `docker compose down -v`.

**Single container:**

```bash
docker build -t pulse360 .
docker run --rm -p 3000:3000 -e DATABASE_URL="postgresql://user:pass@host:5432/db?sslmode=require" pulse360
```

Terminate HTTPS at a reverse proxy or your platform's ingress, and set `NEXTAUTH_URL` to the public HTTPS origin.

**Publishing to GHCR.** `.github/workflows/docker-publish.yml` is manual or tag-triggered only; it does not run on pushes or pull requests. It builds the Bicep templates and the image, smoke-tests `/api/health`, and pushes to `ghcr.io/<owner>/<repo>` when a `v*` tag is pushed or when you run it manually with **publish** enabled.

### Self-host without a container

```bash
pnpm install --frozen-lockfile
pnpm build
node .next/standalone/server.js   # standalone output; copy public/ and .next/static alongside it
```

Put it behind a reverse proxy (Caddy / nginx / CloudFront) with HTTPS terminated upstream. Set `NODE_ENV=production`.

### Azure App Service (package deploy)

`infra/main.bicep` provisions a dedicated Linux B1 plan and Node.js 24 web app, with no database or identities.
The plan is billable. Always pass the intended subscription explicitly:

```bash
az deployment sub what-if --subscription <subscription-id> --location centralus --template-file infra/main.bicep
az deployment sub create --subscription <subscription-id> --location centralus --name pulse360 --template-file infra/main.bicep
```

Build on Linux with Node.js 24 and the pinned pnpm version. Do not copy
Windows-native dependencies to the Linux host:

```bash
pnpm install --frozen-lockfile
pnpm build
mkdir -p .next/standalone/public .next/standalone/.next/static
cp -a public/. .next/standalone/public/
cp -a .next/static/. .next/standalone/.next/static/
(cd .next/standalone && tar -czf ../../application.tar.gz .)
python3 -m zipfile -c pulse360.zip application.tar.gz
az account set --subscription <subscription-id>
az webapp deploy --subscription <subscription-id> --resource-group rg-pulse360 --name <app-name-output> --type zip --src-path pulse360.zip
az webapp restart --subscription <subscription-id> --resource-group rg-pulse360 --name <app-name-output>
```

The tar archive preserves both pnpm and Turbopack dependency symlinks throughout
the application, including `.next/node_modules`. The template extracts it into
the container's local `/tmp/pulse360` directory before starting the standalone
server with `node server.js`, enforces HTTPS,
disables basic publishing authentication, and uses `/api/health` for health checks.
Deploy using an Azure CLI identity authorized for the destination subscription.
The `az account set` command changes the CLI default subscription; it also avoids
cross-tenant publishing-token selection problems in the deployment command.
Restart after publishing so the server extracts and loads the updated archive.
Copy asset directory contents as shown above, not the directories themselves:
an existing standalone asset directory would otherwise contain `public/public`
or `.next/static/static`, breaking image URLs. After deploying, check the
rendered dashboard images as well as application health:

```bash
PLAYWRIGHT_BASE_URL=https://<app-hostname> pnpm exec playwright test tests/public-assets.spec.ts tests/health.spec.ts --project=chromium
```

No credentials, database, APIM endpoint, or application registration is copied
from another tenant. `MESSAGE_CENTER_PUBLIC=false` keeps Message Center blocked.
Before enabling it, configure a destination-tenant database, a Graph application
with administrator-consented `ServiceMessage.Read.All`, and a separate interactive
Entra sign-in application. Set `NEXTAUTH_URL` and its matching redirect URI to the
new HTTPS origin. Apply migrations against the destination database and arrange
the `/api/cron/sync-messages` schedule; Vercel cron configuration does not schedule
jobs on App Service.

**Notes:**

- The site never persists Graph tokens — each request acquires a fresh access token via the client credentials flow.
- `next.config.js` whitelists images from `devblogs.microsoft.com` and `winblogs.thesourcemediaassets.com`. Add hosts here if you embed images from new sources.

---

## Security notes

- **Secrets stay server-side.** All Graph credentials are read in `src/lib/api.server.ts` (marked `server-only`) and never bundled into client code.
- **`.env*` is gitignored** by a broad rule that catches typos like `..env`. Always use a placeholder template (never real values) and never commit secrets. If you suspect a secret was committed, rotate the Entra client secret immediately.
- **RSS proxy is allowlisted.** `/api/proxy-rss` only fetches HTTPS URLs whose hostname is in a fixed `*.microsoft.com` set. Redirects are read manually (`redirect: 'manual'`) to prevent the proxy from being used to reach arbitrary hosts.
- **MSRC input is validated.** `/api/msrc?monthId=...` rejects anything not matching `^\d{4}-[A-Za-z]{3}$` before forwarding to MSRC, preventing path injection.
- **HTML from feeds is sanitized** with `sanitize-html` before rendering to mitigate stored XSS from upstream feeds.
- **AI output is untrusted.** Optional AI Insights never sends keys to the browser, caps and fences feed text in prompts, rejects non-Azure OpenAI hosts (SSRF and key exfiltration), refuses provider redirects, and renders model output as plain text with server-built links only.
- **Remote SVG is blocked.** The Next.js image loader and `/api/image-proxy` reject remote SVG content; local reviewed icons remain available.
- **Dependency provenance is enforced.** CI rejects internal package-feed URLs and weak SHA-1 lockfile integrity metadata.

If you find a security issue, please email the maintainer (see [Contact](#contact)) rather than opening a public issue.

---

## Troubleshooting

**Message Center is unavailable in local development.**
Set the Graph, Postgres, and authentication variables in `.env.local`, then restart. RSS-driven pages and `/api/health` remain available without Graph credentials.

**`/message-center` is empty in production.**
The Graph token request failed silently. Check the Vercel logs. Common causes:

- `AZURE_CLIENT_SECRET` expired — generate a new one in Entra and update the env var.
- Admin consent for `ServiceMessage.Read.All` was never granted.
- Admin consent for `ServiceHealth.Read.All` was never granted (Service Health shows "Microsoft Graph denied access to Service Health").
- Wrong tenant ID.

**Azure Service Health says access is denied or shows no subscriptions.**
The app identity needs the Azure **Reader** role on the subscription (Azure RBAC, separate from Graph permissions), and role assignments can take a few minutes. If `AZURE_HEALTH_SUBSCRIPTION_IDS` is set, it must list the subscription too.

**A post-incident review link downloads nothing or returns 502.**
The link needs `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, and `AZURE_CLIENT_SECRET` (the review is always fetched directly from `graph.microsoft.com`, even behind API Management) and the `ServiceHealth.Read.All` permission.

**MSRC page shows "Failed to fetch CVEs for month".**
The MSRC API occasionally rate-limits or 502s. Refresh; the route surfaces the upstream status.

**Product News page is empty or unavailable.**
The upstream RSS feed may be temporarily down. Retry from the page, or inspect the route status directly (for example, `curl -i http://localhost:3000/api/fabric-blog-news`).

**Hydration mismatch warnings.**
The `<html>` element is rendered with `className="dark"` server-side but the theme provider may switch it client-side. `suppressHydrationWarning` is set on both `<html>` and `<body>` in `src/app/layout.tsx`; if you see new warnings, check that any new client component reading `theme` is wrapped in a `useEffect` mount guard.

**Prisma "Cannot find module '../generated/prisma'".**
Run `pnpm exec prisma generate`. The generated client is gitignored.

**Playwright fails with "browserType.launch: Executable doesn't exist".**
Run `pnpm exec playwright install` once to download browser binaries.

---

## Contributing

Issues and PRs welcome. Before opening a PR:

1. Run `pnpm lint && pnpm type-check`.
2. If you add or change a route, update **Routes reference** above.
3. If you add a new upstream host (RSS or image), add it to the allowlist in `/api/proxy-rss` _and_ `next.config.js` `images.remotePatterns` as appropriate.
4. Keep components server-rendered by default; only opt into `'use client'` when you need state, effects, or browser APIs.
5. Do not commit real env values, generated Prisma clients, `.next/`, or `playwright-report/` — they're already gitignored.

---

## License

MIT — see [LICENSE](LICENSE).

---

## Contact

- **Author:** Russ Rimmerman
- **Role:** Microsoft Cloud Solution Architect
- **Email:** russ.rimmerman@microsoft.com
- **LinkedIn:** <https://www.linkedin.com/in/russrimm>
- **GitHub:** <https://github.com/russrimm>
- **Live site:** <https://www.mspulse360.app>
