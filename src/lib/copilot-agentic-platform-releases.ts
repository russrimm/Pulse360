import {
  enrichmentCorrections,
  previewReviews,
} from '@/lib/copilot-agentic-platform-preview-audit';
import type {
  EnrichmentItem,
  RawCatalog,
  ReleaseReview,
  ReleaseSourceLink,
} from '@/lib/copilot-agentic-platform-types';

export const releasesChecked = '2026-12-02';

export const releaseSources: Record<string, ReleaseSourceLink> = {
  github: {
    title: 'GitHub Changelog',
    url: 'https://blog.github.com/changelog/',
    scope: 'GitHub-wide announcements; match the app, CLI, IDE, or feature explicitly.',
  },
  m365: {
    title: 'Microsoft 365 Copilot release notes',
    url: 'https://learn.microsoft.com/en-us/microsoft-365/copilot/release-notes',
    scope:
      'Released features by platform, with gradual tenant deployment; not every catalog label has an exact match.',
  },
  studio: {
    title: "What's new in Copilot Studio",
    url: 'https://learn.microsoft.com/en-us/microsoft-copilot-studio/whats-new',
    scope:
      'Monthly feature releases. Harness-specific previews do not change the status of the whole product.',
  },
  foundry: {
    title: "What's new in Microsoft Foundry",
    url: 'https://learn.microsoft.com/en-us/azure/foundry/whats-new-foundry',
    scope:
      'Documentation and product updates; the retrieved page highlights August 2026, not an exhaustive current launch ledger.',
  },
  fabric: {
    title: "What's new in Microsoft Fabric",
    url: 'https://learn.microsoft.com/en-us/fabric/fundamentals/whats-new',
    scope:
      'Feature-level preview and GA updates. A preview enhancement does not make the entire Fabric product a preview.',
  },
  power: {
    title: 'Power Platform and Dynamics 365 released versions',
    url: 'https://learn.microsoft.com/en-us/power-platform/released-versions/',
    scope:
      'Release-note directory, not lifecycle proof for every business agent or governance capability.',
  },
  apps: {
    title: 'Power Apps released versions',
    url: 'https://learn.microsoft.com/en-us/power-platform/released-versions/powerapps',
    scope:
      'Version availability varies by region and component; preview-region builds are not whole-product preview status.',
  },
  automate: {
    title: 'Power Automate released versions',
    url: 'https://learn.microsoft.com/en-us/power-platform/released-versions/power-automate',
    scope:
      'Retrieved history ends in August 2025; useful as an official release-note link, not current lifecycle confirmation.',
  },
  security: {
    title: "What's new in Microsoft Security Copilot",
    url: 'https://learn.microsoft.com/en-us/copilot/security/whats-new-copilot-security',
    scope:
      'Retrieved page ends in April 2026. Individual agents have separate preview and GA milestones.',
  },
  sre: {
    title: "What's new in Azure SRE Agent in the GA release",
    url: 'https://techcommunity.microsoft.com/blog/appsonazureblog/whats-new-in-azure-sre-agent-in-the-ga-release/4500779',
    scope: 'March 10, 2026 GA release highlights, not a continuously updated changelog.',
  },
};

// Exact family IDs only: a nearby product name is not evidence of coverage.
export const familyReleaseSources: Record<string, string[]> = {
  'f-github-copilot': ['github'],
  'f-microsoft-copilot-app-and-core-experiences': ['m365'],
  'f-copilot-in-the-microsoft-365-apps': ['m365'],
  'f-microsoft-prebuilt-agents': ['m365'],
  'f-extend-microsoft-365-copilot': ['m365'],
  'f-microsoft-copilot-studio': ['studio'],
  'f-power-platform-and-copilot-studio-governance': ['studio', 'power'],
  'f-power-platform-and-copilot-studio-data-controls': ['studio', 'power'],
  'f-microsoft-foundry': ['foundry'],
  'f-microsoft-fabric': ['fabric'],
  'f-microsoft-fabric-and-onelake-governance': ['fabric'],
  'f-dynamics-365-and-business-agents': ['power'],
  'f-power-platform': ['power'],
};

export const productReleaseSources: Record<string, string[]> = {
  'p-azure-sre-agent': ['sre'],
  'p-power-apps': ['apps'],
  'p-power-automate': ['automate'],
  'p-microsoft-security-copilot-and-its-agents': ['security'],
};

const appGA =
  'https://blog.github.com/changelog/2026-06-17-github-copilot-app-generally-available/';
const studioNotes = releaseSources.studio.url;

const priorReleaseReviews: Record<string, Omit<ReleaseReview, 'checked'>> = {
  'p-azure-sre-agent': {
    verdict: 'verified',
    status: 'ga',
    published: '2026-03-10',
    title: 'Announcing general availability for the Azure SRE Agent',
    url: 'https://techcommunity.microsoft.com/blog/appsonazureblog/announcing-general-availability-for-the-azure-sre-agent/4500682',
    scope:
      'The Azure SRE Agent service, not just an integration. The announcement was updated April 10, 2026. Azure Updates record 558321 independently reports Launched with a March 2026 GA month; newer integration previews do not reverse service GA.',
  },
  'p-github-copilot-app-desktop': {
    verdict: 'verified',
    status: 'ga',
    published: '2026-06-17',
    title: 'GitHub Copilot app generally available',
    url: appGA,
    scope:
      'The desktop app on macOS, Windows, and Linux. Preview features below retain their own lifecycle; they do not make the whole app a preview.',
    changes: [
      {
        published: '2026-11-18',
        title: 'Eight more connectors (public preview)',
        url: 'https://blog.github.com/changelog/2026-11-18-connect-supabase-box-calendly-and-more-to-copilot/',
        summary:
          'Box, Buildkite, Calendly, ClickUp, Mixpanel, Supabase, Webflow, and Wix join the connector catalog. Business and Enterprise access requires admin preview policy and applicable allowlist approval.',
      },
      {
        published: '2026-11-18',
        title: 'Team plugin defaults (GA)',
        url: 'https://blog.github.com/changelog/2026-11-18-customize-github-copilot-for-your-team/',
        summary:
          'Business and Enterprise teams can share default plugins with direct members in the app, VS Code, and CLI. Enterprise and organization policies still take precedence.',
      },
      {
        published: '2026-11-17',
        title: 'Copilot app: Microsoft Ignite releases',
        url: 'https://blog.github.com/changelog/2026-11-17-github-copilot-app-microsoft-ignite-releases/',
        summary:
          'Azure DevOps repositories and browser use are public previews. GitHub Enterprise Server support is GA in app 1.2.0 and later (first announced November 13). Cloud sessions are unavailable for Azure DevOps and GitHub Enterprise Server repositories.',
      },
    ],
  },
  'p-github-copilot-cli': {
    verdict: 'verified',
    status: 'ga',
    published: '2026-02-25',
    title: 'GitHub Copilot CLI is now generally available',
    url: 'https://blog.github.com/changelog/2026-02-25-github-copilot-cli-is-now-generally-available/',
    scope:
      'The terminal-native Copilot CLI, not an IDE extension or the desktop app. Admin policy is required for Business and Enterprise. Later browser-use and Entra sign-in previews are separate features.',
  },
  'p-computer-use': {
    verdict: 'verified',
    status: 'ga',
    published: '2026-05',
    title: 'Copilot Studio: May 2026 computer use GA',
    url: `${studioNotes}#may-2026`,
    scope:
      'Computer use for agents and agent flows on the standard harness. Standalone tools and computer use on the Microsoft Copilot harness have separate preview or roadmap timing.',
  },
  'p-customer-conversation-harness': {
    verdict: 'verified',
    status: 'preview',
    published: '2026-10',
    title: 'Copilot Studio: October 2026 Customer Conversation harness preview',
    url: `${studioNotes}#october-2026`,
    scope:
      'The Customer Conversation harness. Live contact-center connection has separate portal prerequisites.',
  },
  'p-autonomous-agents-and-agent-accounts': {
    verdict: 'verified',
    status: 'preview',
    published: '2026-10',
    title: 'Copilot Studio: October 2026 agent accounts and triggers',
    url: `${studioNotes}#october-2026`,
    scope:
      'Agent accounts and autonomous event triggers on the Microsoft Copilot harness are both listed as preview. This is not a claim about every autonomous agent on other harnesses.',
  },
  'p-mcp-connectors-and-plugins-in-github-copilot': {
    verdict: 'mixed',
    published: '2026-11-18',
    title: 'Connectors preview and team plugin defaults GA',
    url: 'https://blog.github.com/changelog/2026-11-18-connect-supabase-box-calendly-and-more-to-copilot/',
    scope:
      'This combined catalog label has no single verified lifecycle. Connectors are public preview; team plugin defaults are GA in the separate November 18 announcement. The existing Available label is retained, not certified as GA.',
  },
  'p-microsoft-security-copilot-and-its-agents': {
    verdict: 'mixed',
    published: '2026-04',
    title: 'Security Copilot: agent-specific release notes',
    url: `${releaseSources.security.url}#april-2026`,
    scope:
      'The combined label includes agents with separate release states: the retrieved release notes list Security Analyst Agent in public preview. The catalog GA label must not be read as GA for every agent; current whole-entry lifecycle remains unverified.',
  },
};

export const releaseReviews: Record<string, ReleaseReview> = {
  ...Object.fromEntries(
    Object.entries(priorReleaseReviews).map(([id, review]) => [
      id,
      // A newer inventory date must not reverify inherited decisions.
      { checked: '2026-12-02', ...review },
    ])
  ),
  ...previewReviews,
};

const officialHosts = new Set([
  'learn.microsoft.com',
  'docs.github.com',
  'blog.github.com',
  'github.blog',
  'techcommunity.microsoft.com',
  'www.microsoft.com',
  'azure.microsoft.com',
]);

export function safeReleaseUrl(value: string | undefined | null): boolean {
  if (!value) return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      officialHosts.has(url.hostname) &&
      !url.username &&
      !url.password &&
      !url.port
    );
  } catch {
    return false;
  }
}

export function sourcesForProduct(productId: string, familyId: string): ReleaseSourceLink[] {
  return [
    ...new Set([
      ...(productReleaseSources[productId] || []),
      ...(familyReleaseSources[familyId] || []),
    ]),
  ].map(id => releaseSources[id]);
}

/** Returns a copy of the catalog with verified or demoted lifecycle statuses applied. */
export function applyReleaseReviews(catalog: RawCatalog): RawCatalog {
  return {
    ...catalog,
    layers: catalog.layers.map(layer => ({
      ...layer,
      families: layer.families.map(family => ({
        ...family,
        products: family.products.map(product => {
          const review = releaseReviews[product.id];
          if (review?.verdict === 'verified' && review.status)
            return { ...product, status: review.status };
          if (review && product.status === 'preview')
            return { ...product, status: 'nostatus' as const };
          return product;
        }),
      })),
    })),
  };
}

/** Returns a copy of the enrichment items with the reviewed corrections merged in. */
export function applyEnrichmentCorrections(
  items: Record<string, EnrichmentItem>
): Record<string, EnrichmentItem> {
  const merged = { ...items };
  for (const [id, correction] of Object.entries(enrichmentCorrections)) {
    if (!merged[id]) throw new Error(`Unknown enrichment correction: ${id}`);
    merged[id] = { ...merged[id], ...correction };
  }
  return merged;
}

export function formatReleaseDate(value: string): string {
  if (!/^\d{4}-\d{2}(?:-\d{2})?$/.test(value)) {
    throw new Error(`Invalid release date: ${value}`);
  }
  const day = value.length === 10;
  const date = new Date(`${value}${day ? '' : '-01'}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, value.length) !== value) {
    throw new Error(`Invalid release date: ${value}`);
  }
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'long',
    ...(day ? { day: 'numeric' } : {}),
    timeZone: 'UTC',
  }).format(date);
}
