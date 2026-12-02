import type {
  EnrichmentItem,
  ReleaseReview,
  ReleaseVerdict,
  StatusId,
} from '@/lib/copilot-agentic-platform-types';

// Review decisions, not keyword-derived lifecycle classifications.
export const previewChecked = '2026-12-02';

const doc = (
  path: string,
  modified: string,
  verdict: ReleaseVerdict,
  scope: string,
  status?: StatusId
): ReleaseReview => ({
  title: 'Official feature documentation',
  url: `https://learn.microsoft.com/en-us/${path}`,
  modified,
  checked: previewChecked,
  verdict,
  scope,
  ...(status ? { status } : {}),
});
const studio = 'microsoft-copilot-studio/';
const dynamics = 'dynamics365/';
const foundry = 'azure/foundry/';

export const previewReviews: Record<string, ReleaseReview> = {
  'p-microsoft-copilot-in-viva-insights': doc(
    'viva/insights/advanced/analyst/copilot-query',
    '2026-08-18',
    'unresolved',
    'The current query-authoring article documents access and supported query types, but does not state Preview or a GA milestone. The related Copilot Dashboard launch is not this query-authoring feature.'
  ),
  'p-recall': doc(
    'windows/client-management/manage-recall',
    '2025-12-10',
    'verified',
    'The managed-device Recall feature is explicitly named Recall (preview). This does not label Windows or all Copilot+ PC features Preview.',
    'preview'
  ),
  'p-project-manager-agent': doc(
    'planner/turn-off-planner-agent',
    '2026-08-18',
    'unresolved',
    'The linked article now covers Planner Agent and Planner Agent chat, not a separately identified Project Manager agent lifecycle. A renamed or related feature is not enough to confirm the old catalog label.'
  ),
  'p-agent-store-in-microsoft-copilot': doc(
    'copilot/manage/copilot-agent-store',
    '2026-12-01',
    'unresolved',
    'The current article describes the Plugins page, formerly Agent Store. It does not establish an exact GA milestone for every store capability. A launched agent-submission enhancement is not whole-store lifecycle evidence.'
  ),
  'p-salesforce-in-copilot': doc(
    'microsoft-365/copilot/connectors/salesforce-admin-published-federated-connector',
    '2026-11-20',
    'verified',
    'The Salesforce federated connector (Copilotforce) is explicitly in public preview and uses the Salesforce beta MCP server.',
    'preview'
  ),
  'p-other-dynamics-365-sales-agents': doc(
    `${dynamics}sales/ai-agent-overview`,
    '2026-11-20',
    'mixed',
    'This groups Sales Qualification, Opportunity, Research, and other capabilities. Research has a preview-specific FAQ; the umbrella does not have one verified lifecycle. Do not extend that subfeature label to every Sales agent.'
  ),
  'p-case-management-agent': doc(
    `${dynamics}customer-service/administer/case-management-global-settings`,
    '2026-11-27',
    'unresolved',
    'Current configuration guidance has no whole-agent preview declaration or explicit GA milestone. Launched email-classification enhancements do not by themselves establish all case creation, resolution, and closure operations as GA.'
  ),
  'p-customer-intent-agent': doc(
    `${dynamics}contact-center/administer/overview-customer-intent-agent`,
    '2026-11-30',
    'unresolved',
    'The current overview describes assisted and self-service scenarios without a lifecycle declaration. Roadmap 577819 launches next-best actions only; it is not evidence that every Customer Intent Agent scenario is GA.'
  ),
  'p-customer-knowledge-management-agent': doc(
    `${dynamics}customer-service/administer/set-up-customer-knowledge-management-agent`,
    '2026-11-27',
    'unresolved',
    'The current setup article distinguishes the current and classic experiences, but supplies no explicit whole-feature Preview or GA statement. Removing a preview heading alone is not launch evidence.'
  ),
  'p-scheduling-operations-agent': doc(
    `${dynamics}field-service/soa-overview`,
    '2026-09-18',
    'verified',
    'Scheduling Operations Agent is explicitly a preview feature. Roadmap 577807 and 576884 remain In development with March 2027 GA targets; a target is not a launch.',
    'preview'
  ),
  'p-field-service-capabilities-in-service-agent': doc(
    `${dynamics}field-service/service-agent-overview`,
    '2026-11-23',
    'verified',
    'Field Service capabilities in Service Agent are explicitly preview. This is not a lifecycle claim for every Customer Service capability in the shared Service Agent.',
    'preview'
  ),
  'p-account-reconciliation-agent': doc(
    `${dynamics}finance/general-ledger/acct-rec-agent`,
    '2026-11-19',
    'verified',
    'The Account Reconciliation Agent article explicitly identifies production-ready preview. Production-ready preview is not GA.',
    'preview'
  ),
  'p-expense-agent-time-and-expense-agent': doc(
    `${dynamics}project-operations/expense/expense-agent-overview`,
    '2026-09-18',
    'mixed',
    'Expense Agent is explicitly production-ready preview. The combined catalog entry also includes Time and Expense Agent approvals; the Expense Agent article alone cannot verify the combined lifecycle.'
  ),
  'p-procurement-agent-supplier-communications': doc(
    `${dynamics}supply-chain/procurement/procurement-agent-supplier-com-overview`,
    '2026-09-01',
    'verified',
    'Supplier communications is explicitly production-ready preview. This is limited to this Procurement Agent capability, not all procurement features.',
    'preview'
  ),
  'p-payables-agent': {
    ...doc(
      `previous-versions/${dynamics}release-plan/2025wave2/smb/dynamics365-business-central/use-payables-agent-more-countries-regions`,
      '2026-08-27',
      'verified',
      'The release documentation explicitly says Payables Agent has become generally available and is no longer in preview. January 9, 2026 is the listed country expansion, not an invented original GA date. This archived release history is corroborated by the current Business Central Payables Agent overview; later invoice capabilities keep their own scope.',
      'ga'
    ),
    title: 'Payables Agent GA and country expansion',
  },
  'p-customer-insights-journeys-agents-and-copilot': doc(
    `${dynamics}customer-insights/journeys/copilot-overview`,
    '2026-10-13',
    'mixed',
    'This umbrella combines journey creation, query assist, email generation, and conversational journeys. The overview supplies no single lifecycle for that combination; Preview for one agent must not label all Copilot capabilities.'
  ),
  'p-microsoft-copilot-tuning-and-frontier-tuning': doc(
    'copilot/manage/copilot-tuning-overview',
    '2026-11-19',
    'mixed',
    'Copilot Tuning is explicitly early access preview. The combined Frontier Tuning name is broader. Roadmap 552589 covers templates only and remains In development despite its June 2026 GA forecast.'
  ),
  'p-microsoft-copilot-harness': {
    verdict: 'verified',
    status: 'ga',
    checked: previewChecked,
    published: '2026-08-03',
    modified: '2026-11-03',
    title: 'Microsoft Copilot harness: general availability for production use',
    url: 'https://techcommunity.microsoft.com/blog/copilot-studio-blog/more-powerful-agents-and-workflows-for-autonomous-business-processes-introducing/4542969',
    scope:
      "The August 3, 2026 production GA announcement supersedes the June production-ready preview. It used the former GitHub Copilot harness name. Microsoft's October 28 rename announcement confirms this is the Microsoft Copilot harness, with no change to existing agents' capabilities or billing. Natural-language authoring, memory, migration, and browser computer use retain their own preview or planned scope; none makes the whole harness Preview.",
    also: [
      {
        title: 'October 28, 2026: harness rename',
        url: 'https://www.microsoft.com/en-us/copilot/blog/copilot-studio/the-github-copilot-harness-in-copilot-studio-is-now-the-microsoft-copilot-harness/',
      },
      {
        title: 'Current harness overview and feature comparison',
        url: 'https://learn.microsoft.com/en-us/microsoft-copilot-studio/agents-experience/overview',
      },
    ],
  },
  'p-customer-conversation-harness': doc(
    `${studio}whats-new#october-2026`,
    '2026-11-12',
    'verified',
    'The October release notes explicitly introduce the Customer Conversation harness in preview. Roadmap 575277 is a narrower Contact Center Admin Center creation capability and is still In development; its November forecast does not confirm whole-harness GA.',
    'preview'
  ),
  'p-autonomous-agents-and-agent-accounts': doc(
    `${studio}whats-new#october-2026`,
    '2026-11-12',
    'verified',
    'October release notes explicitly mark both Microsoft Copilot harness agent accounts and autonomous event triggers Preview. This does not relabel autonomous agents on the standard harness.',
    'preview'
  ),
  'p-copilot-studio-mcp-server-for-vs-code-github-copilot-cli': doc(
    `${studio}agents-experience/copilot-studio-mcp`,
    '2026-11-12',
    'unresolved',
    'The current Microsoft-published MCP server article and October release entry document availability without a Preview declaration or an explicit GA milestone. This server is not the separate preview MCP publication channel or a tool added to an agent.'
  ),
  'p-custom-engine-agents-for-microsoft-365': {
    ...doc(
      'microsoft-365/copilot/extensibility/whats-new-history#july-2025',
      '2026-11-16',
      'verified',
      'The July 2025 release history explicitly announces custom engine agents GA. The earlier February app-channel preview and later file-upload enhancements are separate milestones.',
      'ga'
    ),
    published: '2025-07',
    title: 'Custom engine agents generally available',
  },
  'p-api-plugins-and-mcp-actions-for-declarative-agents': doc(
    'plugins/overview-plugins',
    '2026-11-16',
    'unresolved',
    'The current article documents API plugins and MCP actions but does not declare their combined lifecycle. Work IQ Dev Tools GA is tooling evidence, not proof every action transport or manifest capability is GA.'
  ),
  'p-copilot-projects': doc(
    'training/modules/github-copilot-across-environments/5-1-github-copilot-app',
    '2026-06-17',
    'unresolved',
    'The mapped Learn unit is app-wide training, not a Projects release announcement. The app GA announcement does not verify Projects; the Projects documentation must be matched separately.'
  ),
  'p-third-party-coding-agents-on-github-agent-hq': doc(
    'visualstudio/ide/copilot-specialized-agents?view=visualstudio',
    '2026-11-16',
    'unresolved',
    'The mapped article describes Visual Studio agents, not the GitHub.com Agent HQ feature in the catalog. This platform mismatch cannot verify the Preview label.'
  ),
  'p-github-copilot-modernization': doc(
    'azure/developer/github-copilot-app-modernization/overview',
    '2026-11-20',
    'unresolved',
    "The overview documents modernization scenarios without a whole-product lifecycle statement. Availability of one language or migration workflow must not establish the entire modernization suite's status."
  ),
  'p-github-advanced-security-with-copilot-autofix-and-secret-scanning': {
    verdict: 'verified',
    status: 'ga',
    checked: previewChecked,
    published: '2024-08-14',
    modified: '2024-08-14',
    title: 'Copilot Autofix for CodeQL alerts generally available on GitHub.com',
    url: 'https://blog.github.com/changelog/2024-08-14-copilot-autofix-for-codeql-code-scanning-alerts-is-now-generally-available/',
    scope:
      "GitHub.com Copilot Autofix is GA for GitHub Advanced Security customers. The mapped Learn article's public preview is specifically Azure DevOps (Azure Repos), a different platform. Agentic autofix and other later enhancements need separate evidence.",
  },
  'p-microsoft-work-iq-api': doc(
    'microsoft-365/copilot/extensibility/work-iq/api-overview',
    '2026-11-18',
    'mixed',
    'Work IQ API is a suite: roadmap 559020 remote MCP and 559021 unified REST endpoint are Launched; 570673 Retrieve and 559018 Researcher access remain In development. No single Preview or GA label verifies every endpoint.'
  ),
  'p-fabric-iq-ontology': doc(
    'fabric/iq/ontology/overview',
    '2026-10-16',
    'verified',
    'The ontology item itself is explicitly Preview; this does not mark the entire Fabric platform Preview.',
    'preview'
  ),
  'p-foundry-agent-service-memory': doc(
    `${foundry}agents/concepts/what-is-memory`,
    '2026-11-30',
    'verified',
    'Both Foundry Agent Service memory and the Memory Store API are explicitly preview. They are distinct from memory on Copilot Studio harnesses.',
    'preview'
  ),
  'p-foundry-tool-catalog-and-toolboxes': {
    verdict: 'verified',
    status: 'ga',
    checked: previewChecked,
    published: '2026-06',
    modified: '2026-06-30',
    title: 'Toolboxes in Microsoft Foundry generally available (Azure Updates 563481)',
    url: 'https://azure.microsoft.com/en-us/updates?id=563481',
    scope:
      'Azure Updates 563481 explicitly marks Toolboxes Launched with June 2026 GA timing. The current Toolbox overview separately marks Skills Preview; that enhancement must not make all toolboxes Preview. The later September product roundup corroborates GA, not a second launch.',
    also: [
      {
        title: 'Toolbox overview: Skills preview',
        url: 'https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/toolbox-overview',
      },
    ],
  },
  'p-agent-grid': doc(
    'azure/agent-grid/overview',
    '2026-11-18',
    'verified',
    'Azure Agent Grid is explicitly limited preview for Azure Container Instances sandboxes and Azure Kubernetes Service; access is by request.',
    'preview'
  ),
  'p-agent-sandbox-extension-for-aks': doc(
    'azure/aks/agent-sandbox-cluster-extension',
    '2026-11-23',
    'verified',
    'The Agent Sandbox cluster extension itself is explicitly Preview. The optional Pod snapshot extension is a separate preview.',
    'preview'
  ),
  'p-microsoft-fabric-horizondb': doc(
    'fabric/database/horizondb/overview',
    '2026-11-20',
    'verified',
    'Fabric HorizonDB is explicitly in public preview, not a Preview label for all Fabric databases.',
    'preview'
  ),
  'p-fabric-data-engineering-data-engineering-agent': doc(
    'fabric/data-engineering/data-engineering-agent-overview',
    '2026-10-29',
    'verified',
    'The Data engineering agent (Project Osmos) is explicitly Preview, with separate preview terms and regional limits.',
    'preview'
  ),
  'p-fabric-real-time-intelligence-operations-agents': doc(
    'fabric/real-time-intelligence/operations-agent',
    '2026-10-23',
    'unresolved',
    'Current operations-agent setup guidance does not state Preview or an explicit GA milestone. The absence of a preview heading is not sufficient to promote this capability.'
  ),
  'p-azure-container-apps-dynamic-sessions-and-sandboxes': doc(
    'azure/container-apps/sandboxes-overview',
    '2026-11-10',
    'mixed',
    'The catalog combines dynamic sessions and persistent sandboxes. The linked sandbox overview recommends sandboxes for some scenarios but does not verify a single lifecycle for both offerings.'
  ),
  'p-azure-cosmos-db': {
    verdict: 'verified',
    status: 'ga',
    checked: previewChecked,
    published: '2017-05-10',
    modified: '2017-05-10',
    title: 'Azure Cosmos DB general availability',
    url: 'https://azure.microsoft.com/en-us/blog/azure-cosmos-db-microsofts-globally-distributed-multi-model-database-service/',
    scope:
      'The Azure Cosmos DB service is GA, explicitly announced May 10, 2017. This does not establish GA for every later vector, AI, or Agent Kit enhancement.',
  },
  'p-windows-agentic-features': doc(
    'windows/ai/mcp/overview',
    '2026-06-04',
    'unresolved',
    'The catalog is broader than the linked Windows MCP overview. The source does not establish a single lifecycle for all Windows agentic features; verify each Windows build and capability.'
  ),
  'p-mcp-server-governance': doc(
    'microsoft-agent-365/tooling-servers-overview',
    '2026-11-19',
    'mixed',
    'Agent 365 governance and individual MCP servers have different scope. The article explicitly marks Calendar, Mail, SharePoint, OneDrive, Teams, and other managed servers Preview; that is not proof every governance control is Preview.'
  ),
  'p-power-platform-inventory': {
    verdict: 'verified',
    status: 'ga',
    checked: previewChecked,
    published: '2026-03-19',
    modified: '2026-03-19',
    title: 'Power Platform inventory generally available',
    url: 'https://www.microsoft.com/en-us/power-platform/blog/power-apps/whats-new-in-power-platform-march-2026-feature-update/',
    scope:
      'The March product update explicitly announces inventory GA. The current inventory documentation separately marks Power Pages inventory and the Power Platform CLI query interface Preview; those scopes do not reverse core inventory GA.',
    also: [
      {
        title: 'Current inventory scope and preview interfaces',
        url: 'https://learn.microsoft.com/en-us/power-platform/admin/power-platform-inventory',
      },
    ],
  },
  'p-power-platform-security-overview': doc(
    'power-platform/admin/security/security-overview',
    '2026-08-14',
    'mixed',
    'Security score is explicitly Preview. The article covers a broader security administration area, so that score does not establish a Preview lifecycle for every security control.'
  ),
  'p-data-security-investigations': {
    verdict: 'verified',
    status: 'ga',
    checked: previewChecked,
    published: '2026-01-27',
    modified: '2026-01-27',
    title: 'Microsoft Purview Data Security Investigations GA confirmation',
    url: 'https://techcommunity.microsoft.com/event/microsoft-security-events/ask-microsoft-anything-purview-data-security-investigations-part-2/4485393',
    scope:
      "The product team's January 27 event announcement explicitly states Data Security Investigations is now GA. This is a dated GA confirmation, not a claimed original launch day. DSPM integrations and later examinations have their own milestones.",
  },
  'p-data-security-posture-management-dspm': {
    verdict: 'verified',
    status: 'ga',
    checked: previewChecked,
    published: '2026-05-21',
    modified: '2026-05-21',
    title: 'New Microsoft Purview DSPM experience generally available',
    url: 'https://www.microsoft.com/en-us/security/blog/2026/05/21/whats-new-in-microsoft-security-may-2026/',
    scope:
      'The May 21, 2026 product announcement confirms the new DSPM experience GA. Roadmap 532728 is Launched for Worldwide (Standard Multi-Tenant), with May 2026 GA timing. The similar-title roadmap 561036 applies to GCC, GCC High, and DoD and remains In development with a January 2027 target. These cloud-specific records are not contradictory. Partner-source setup and later enhancements retain their own lifecycle.',
  },
  'p-insider-risk-management-for-ai-and-agents': doc(
    'purview/insider-risk-management-monitoring-agents',
    '2026-08-04',
    'verified',
    "The catalog's agent-monitoring capability is the explicitly Preview Risky Agents policy, not all Insider Risk Management.",
    'preview'
  ),
  'p-security-copilot-agents-in-purview': doc(
    'purview/copilot-in-purview-agents-overview',
    '2026-03-23',
    'mixed',
    'This combines triage and posture agents. The overview labels posture agents Preview, while roadmap 542790 now marks the DSPM posture agent Launched. That newer exact record supersedes the older preview for that agent only; the other agents require independent lifecycle review.'
  ),
  'p-microsoft-purview-protection-policies-for-fabric': doc(
    'fabric/governance/protection-policies-overview',
    '2026-11-24',
    'unresolved',
    'Current protection-policy guidance does not state Preview or provide an explicit GA milestone. Sensitivity-label support alone does not establish the lifecycle of the separate policy capability.'
  ),
  'p-sentinel-for-agentic-security': doc(
    'azure/sentinel/sentinel-overview',
    '2026-07-20',
    'mixed',
    'The linked overview covers the established Sentinel service; individual MCP, data lake, graph, and agentic capabilities have separate lifecycles. The MCP-server preview cannot label the whole service or every agentic integration Preview.'
  ),
  'p-global-secure-access-for-ai': doc(
    'entra/global-secure-access/how-to-ai-prompt-injection-protection',
    '2026-09-01',
    'unresolved',
    'The linked prompt-injection protection guidance is narrower than all Global Secure Access for AI and supplies no explicit whole-entry lifecycle. Verify protection mode, traffic scope, and licensing separately.'
  ),
  'p-intune-controls-for-local-ai-agents': doc(
    'intune/device-security/security-baselines/ref-openclaw-settings',
    '2026-07-01',
    'unresolved',
    'A settings reference for the OpenClaw local-agent baseline is not a launch record for every Intune local-agent control. No explicit lifecycle for the entire catalog grouping was established.'
  ),
  'p-azure-policy-built-in-definitions-for-foundry': doc(
    'azure/ai-services/policy-reference',
    '2026-11-24',
    'mixed',
    'The definition catalog contains individually versioned preview and non-preview policies. Egress-policy definitions marked Preview do not establish that all built-in Foundry policies are Preview.'
  ),
  'p-confidential-computing-for-ai': doc(
    'azure/confidential-computing/confidential-ai',
    '2026-10-28',
    'mixed',
    'The Confidential AI overview calls specific confidential GPU virtual machines limited preview. The umbrella includes other hardware and partner solutions; one VM family must not determine all Confidential AI lifecycle labels.'
  ),
  'p-foundry-guardrails-and-controls': doc(
    `${foundry}guardrails/guardrails-overview`,
    '2026-11-30',
    'mixed',
    'Agent content-safety guardrails are Preview. Network egress controls for hosted agents are GA except Transform rules, which remain Preview. Prompt agents with a harness are separately Preview. These scopes do not share one lifecycle.'
  ),
  'p-azure-ai-content-safety': doc(
    'azure/ai-services/content-safety/overview',
    '2026-11-30',
    'mixed',
    "The retirement notice explicitly lists Analyze Multimodal, custom categories (rapid), and other public-preview capabilities retiring April 30, 2027. Groundedness detection is separately labeled Preview in the feature table, but is not in that retirement list; the page's old caveat incorrectly included it."
  ),
  'p-microsoft-copilot-code': doc(
    'copilot/code/overview',
    '2026-11-17',
    'mixed',
    'The article explicitly identifies Copilot Code as a Frontier preview. The catalog already uses Frontier. The phrase live preview in the summary describes rendered output, not a separate release status.'
  ),
  'p-workforce-insights-agent': doc(
    'copilot/manage/overview-wfi-agent',
    '2026-11-18',
    'unresolved',
    'Preview changes describes reviewing proposed configuration changes, not release maturity. This is a Frontier agent, but this wording does not independently confirm its lifecycle.'
  ),
  'p-sales-development-agent': doc(
    `${dynamics}sales/sales-dev-agent/sales-development-agent-overview`,
    '2026-11-13',
    'mixed',
    "The source explicitly identifies a preview available through the Microsoft 365 Frontier program. The catalog's Frontier label and the documentation title's Preview describe the same early-access scope, not conflicting GA evidence."
  ),
  'p-runtime-protection-for-local-ai-agents': doc(
    'defender-endpoint/ai-agent-runtime-protection-overview',
    '2026-11-20',
    'verified',
    "The Microsoft Defender for Endpoint article explicitly names AI Agent Runtime Protection Preview, including documented audit/block-mode caveats. This feature-specific evidence supersedes the catalog's GA badge; it does not label Defender for Endpoint itself Preview.",
    'preview'
  ),
};

export const featureRoadmapLinks: Record<string, string[]> = {
  'p-microsoft-copilot-harness': ['576272'],
  'p-customer-conversation-harness': ['575277'],
  'p-scheduling-operations-agent': ['577807', '576884'],
  'p-customer-intent-agent': ['577819'],
  'p-case-management-agent': ['576775'],
  'p-microsoft-copilot-tuning-and-frontier-tuning': ['552589'],
  'p-microsoft-work-iq-api': ['559020', '559021', '570673', '559018'],
  'p-data-security-posture-management-dspm': ['532728', '561036'],
  'p-security-copilot-agents-in-purview': ['542790'],
};
for (const [product, ids] of Object.entries(featureRoadmapLinks)) {
  previewReviews[product].also = [
    ...(previewReviews[product].also || []),
    ...ids.map(id => ({
      title: `Official roadmap ${id} (feature-specific scope)`,
      url: `https://www.microsoft.com/microsoft-365/roadmap?id=${id}`,
    })),
  ];
}

export const enrichmentCorrections: Record<string, Partial<EnrichmentItem>> = {
  'p-microsoft-copilot-harness': {
    summary:
      'A generally available authoring and runtime environment for reasoning-heavy, multistep agents. Makers configure instructions, knowledge, tools, skills, a model, and connected agents on one Build tab. Natural-language agent authoring remains a preview capability.',
    highlights: [
      'Creates, edits, and reasons over Word, Excel, PowerPoint, and PDF files natively.',
      'Supports skills and per-user memory (preview), and runs each task in a secure sandbox.',
      'Agents and workflows on this harness consume Copilot Credits through usage-based billing.',
    ],
    note: 'The harness reached general availability on August 3, 2026 under its former GitHub Copilot harness name. Natural-language authoring, memory, and upgrades from the standard harness remain feature-specific previews. Browser computer use is separately tracked by Roadmap 576272 as In development.',
    alm: 'Supported; evolving. Solutions / Application Lifecycle Management ("ALM") support is listed as supported in the current harness comparison. The preview upgrade operation is a separate capability, not a Preview label for ALM or the harness.',
  },
  'p-azure-ai-content-safety': {
    note: 'Analyze Multimodal, custom categories (rapid), and other listed public-preview capabilities retire April 30, 2027. Groundedness detection is separately labeled Preview; it is not included in that retirement list.',
  },
  'p-foundry-tool-catalog-and-toolboxes': {
    note: 'Toolboxes are generally available (Azure Updates 563481, June 2026). Skills within Toolbox remain Preview; availability of one enhancement does not change the whole toolbox lifecycle.',
  },
  'p-power-platform-inventory': {
    note: 'Core inventory is generally available. Power Pages inventory and the Power Platform CLI query interface retain feature-specific Preview designations in the current documentation.',
  },
};
