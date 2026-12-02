import type { RoadmapMapping, RoadmapRecord, StatusId } from '@/lib/copilot-agentic-platform-types';

// Timing is a roadmap forecast, not an observed rollout/completion date.
export const roadmapStatus: Readonly<Record<string, StatusId>> = Object.freeze({
  Launched: 'ga',
  'Rolling out': 'rolling',
  'In development': 'development',
});

export const roadmap: {
  checked: string;
  source: string;
  records: Record<string, RoadmapRecord>;
  items: Record<string, RoadmapMapping>;
} = {
  checked: '2026-12-01',
  source: 'https://www.microsoft.com/releasecommunications/api/v2/m365/rss',
  records: {
    499153: {
      title: 'Enhanced personalization with memory in Copilot',
      status: 'Rolling out',
      ga: '2025-09',
      modified: '2026-09-09',
      clouds: 'Worldwide, GCC, GCC High, DoD',
      platforms: 'Android, Desktop, iOS, Linux, Mac, Teams and Surface Devices, Web',
    },
    503955: {
      title: 'Updates to Memory and Personalization in Microsoft 365 Copilot',
      status: 'Rolling out',
      preview: '2025-11',
      ga: '2025-12',
      modified: '2026-09-01',
      clouds: 'Worldwide',
      platforms: 'Android, Desktop, iOS, Mac, Web',
    },
    551195: {
      title: 'Enhanced M365 Copilot Memory - personalized with work data',
      status: 'In development',
      ga: '2026-11',
      modified: '2026-06-22',
      clouds: 'Worldwide',
      platforms: 'Android, Desktop, iOS, Mac, Web',
    },
    569612: {
      title: 'Retention for Copilot Memory',
      status: 'Launched',
      ga: '2026-09',
      modified: '2026-11-03',
      clouds: 'Worldwide',
      platforms: 'Web',
    },
    579889: {
      title: 'Copilot Workspaces updates',
      status: 'In development',
      preview: '2026-11',
      ga: '2026-12',
      modified: '2026-11-19',
      clouds: 'Worldwide',
      platforms: 'Desktop, Mobile, Web',
    },
    580869: {
      title: 'Copilot Workspaces - Updated workspace memory',
      status: 'In development',
      preview: '2026-11',
      ga: '2026-12',
      modified: '2026-11-17',
      clouds: 'Worldwide',
      platforms: 'Desktop, Web',
    },
    487836: {
      title: 'Employee Self-Service Agent in M365 Copilot',
      status: 'Launched',
      preview: '2025-08',
      ga: '2025-11',
      modified: '2026-09-01',
      clouds: 'Worldwide',
      platforms: 'Android, Desktop, iOS, Mobile, Web',
    },
    565216: {
      title: 'Intelligent call delegation',
      status: 'Rolling out',
      ga: '2026-11',
      modified: '2026-11-17',
      clouds: 'Worldwide',
      platforms: 'Android, Desktop, iOS, Mac',
    },
    571884: {
      title: 'Legal plugins in Copilot',
      status: 'Rolling out',
      preview: '2026-04',
      ga: '2026-10',
      modified: '2026-10-20',
      clouds: 'Worldwide',
      platforms: 'Desktop',
    },
    576851: {
      title: 'Use Copilot Cowork to orchestrate insights and actions for service representatives',
      status: 'Launched',
      preview: '2026-05',
      ga: '2026-06',
      modified: '2026-10-16',
      clouds: 'Worldwide',
      platforms: 'Web',
    },
    571678: {
      title: 'Service tools, skills and plugins for Cowork, Code and Scout',
      status: 'In development',
      ga: '2026-09',
      modified: '2026-09-30',
      clouds: 'Worldwide',
      platforms: 'Web',
    },
    573373: {
      title: 'Sales tools, skills and plugin in Copilot Cowork',
      status: 'Launched',
      ga: '2026-09',
      modified: '2026-09-30',
      clouds: 'Worldwide',
      platforms: 'Web',
    },
    576838: {
      title: 'Use Copilot Cowork across Dynamics 365 ERP',
      status: 'Launched',
      preview: '2026-06',
      ga: '2026-06',
      modified: '2026-10-16',
      clouds: 'Worldwide',
      platforms: 'Web',
    },
    567315: {
      title: 'Planner capabilities in Microsoft Cowork',
      status: 'Rolling out',
      preview: '2026-10',
      ga: '2026-11',
      modified: '2026-11-03',
      clouds: 'Worldwide',
      platforms: 'Desktop, Teams and Surface Devices, Web',
    },
    552589: {
      title: 'Customize M365 Copilot for your organization with Copilot Tuning',
      status: 'In development',
      preview: '2026-02',
      ga: '2026-06',
      modified: '2026-01-30',
      clouds: 'Worldwide',
      platforms: 'Desktop, Web',
    },
    576272: {
      title: 'Computer Use for web browsing on Microsoft Copilot Harness',
      status: 'In development',
      preview: '2026-11',
      ga: '2027-01',
      modified: '2026-10-28',
      clouds: 'Worldwide',
      platforms: 'Web',
    },
    562221: {
      title: 'Use MCP-compliant tools in agent workflows',
      status: 'Launched',
      preview: '2026-05',
      ga: '2026-06',
      modified: '2026-11-05',
      clouds: 'Worldwide',
      platforms: 'Web',
    },
    562222: {
      title: 'Invoke agents as workflow steps with the agent node',
      status: 'Launched',
      preview: '2026-04',
      ga: '2026-09',
      modified: '2026-11-17',
      clouds: 'Worldwide',
      platforms: 'Web',
    },
    570870: {
      title: 'Work IQ: Microsoft IQ',
      status: 'In development',
      preview: '2026-11',
      ga: '2027-01',
      modified: '2026-10-13',
      clouds: 'Worldwide',
      platforms: 'Web',
    },
    570673: {
      title: 'Work IQ: Retrieve',
      status: 'In development',
      preview: '2026-10',
      ga: '2026-11',
      modified: '2026-10-13',
      clouds: 'Worldwide',
      platforms: 'Developer',
    },
    559020: {
      title: 'Work IQ APIs - Remote MCP Server Support',
      status: 'Launched',
      ga: '2026-06',
      modified: '2026-06-29',
      clouds: 'Worldwide',
      platforms: 'Developer',
    },
    558448: {
      title: 'Microsoft Agent 365: the control plane for agents',
      status: 'Launched',
      ga: '2026-05',
      modified: '2026-08-28',
      clouds: 'Worldwide',
      platforms: 'Web',
    },
    577548: {
      title: 'Agent 365 Business Analytics experience',
      status: 'In development',
      preview: '2026-11',
      ga: '2026-12',
      modified: '2026-11-17',
      clouds: 'Worldwide, GCC, GCC High, DoD',
      platforms: 'Web',
    },
  },
  items: {
    'p-copilot-memory-and-personalization': {
      records: ['499153', '503955', '551195'],
      statusRecord: '503955',
      note: 'Memory and personalization updates are rolling out. The separate work-data enhancement remains In development despite its November 2026 GA target; that target is not confirmation of launch.',
    },
    'p-copilot-memory-and-personalization-controls': {
      records: ['503955', '569612'],
      statusRecord: '503955',
      note: 'Personalization settings are rolling out. Separately, Purview retention and versioning for inactive Copilot memory items is marked Launched; active memory is still managed by the Copilot experience.',
    },
    'p-copilot-workspaces': {
      records: ['579889', '580869'],
      note: "Scope discrepancy: these records describe notebook-based Copilot Workspaces updates, not the Teams/Autopilot experience described in this catalog. Both updates remain In development. Their dates do not verify the catalog's whole-product Rolling out label.",
    },
    'p-employee-self-service': {
      records: ['487836'],
      statusRecord: '487836',
      note: 'The roadmap marks the Employee Self-Service Agent Launched. This does not establish a separate release date for every newer declarative template or connected system.',
    },
    'p-intelligent-call-delegation': {
      records: ['565216'],
      statusRecord: '565216',
      note: 'The roadmap now marks Intelligent call delegation Rolling out, rather than only Frontier access. No dated Preview milestone is supplied.',
    },
    'p-finance-and-legal-plugins-and-skills': {
      records: ['571884'],
      note: 'The combined catalog label does not mean every plugin has completed rollout: this record covers Legal in Word and Cowork only, and is still Rolling out. It supplies no release date for Finance.',
    },
    'p-dynamics-365-customer-service-plugin-for-copilot-cowork': {
      records: ['576851', '571678'],
      statusRecord: '576851',
      note: 'The initial Customer Service plugin in Cowork is Launched. The expanded Service package across Cowork, Code and Scout is separately In development; the roadmap explicitly tracks availability by experience.',
    },
    'p-dynamics-365-sales-plugin-for-copilot-cowork': {
      records: ['573373'],
      statusRecord: '573373',
      note: 'This timing covers the updated Sales plugin in Cowork, not every Sales agent or later account-planning capability.',
    },
    'p-dynamics-365-erp-apps-plugin-for-copilot-cowork': {
      records: ['576838'],
      note: 'The structured roadmap status is Launched, but its description still includes selected-preview scope and limited action coverage. Confirm the supported scenario before assuming all transactional workflows are generally available.',
    },
    'p-microsoft-copilot-cowork': {
      records: ['567315'],
      note: 'This is the Planner integration within Cowork, not the release date or lifecycle of Cowork itself. The integration is still Rolling out.',
    },
    'p-planner-agent': {
      records: ['567315'],
      note: "This record covers Planner capabilities inside Cowork, not the standalone Planner Agent. Its rollout must not be used as the agent's release date.",
    },
    'p-microsoft-copilot-tuning-and-frontier-tuning': {
      records: ['552589'],
      note: "This record covers Copilot Tuning templates, not all Frontier Tuning. It remains In development despite a June 2026 GA target; the catalog's Preview label is not being promoted to GA.",
    },
    'p-microsoft-copilot-harness': {
      records: ['576272'],
      note: 'This roadmap timing is specifically for browser computer use on the Microsoft Copilot harness, not the harness as a whole. A November Preview target alone does not confirm rollout.',
    },
    'p-computer-use': {
      records: ['576272'],
      note: 'This record is limited to web browsing on the Microsoft Copilot harness. It must not be applied to all Copilot Studio computer-use capabilities.',
    },
    'p-agent-flows-and-workflows': {
      records: ['562221', '562222'],
      note: 'These launched milestones cover MCP tools and the agent node in workflows, not the original launch of every agent flow or workflow capability.',
    },
    'p-microsoft-iq': {
      records: ['570870'],
      statusRecord: '570870',
      note: 'The matching Microsoft IQ record is In development, with Preview listed for November 2026 and GA for January 2027. Neither date proves a completed rollout.',
    },
    'p-microsoft-work-iq-api': {
      records: ['559020', '570673'],
      note: 'API capabilities have different lifecycles: remote MCP server support is Launched, while Retrieve is still In development despite its November 2026 target. These are not a single GA date for the API suite.',
    },
    'p-work-iq': {
      records: ['570673'],
      note: 'This record covers the Retrieve capability, not all Work IQ. It remains In development despite its November 2026 GA target.',
    },
    'p-microsoft-agent-365': {
      records: ['558448'],
      statusRecord: '558448',
      note: 'This launched milestone covers the Agent 365 control plane, not every later analytics or registry capability.',
    },
    'p-agent-365-business-analytics': {
      records: ['577548'],
      note: 'The roadmap still marks this experience In development with GA targeted for December 2026. The existing Frontier label describes early access, not completed GA rollout.',
    },
  },
};

export function roadmapUrl(id: string): string {
  if (!/^\d+$/.test(id)) throw new Error('Invalid roadmap ID');
  return `https://www.microsoft.com/microsoft-365/roadmap?id=${id}`;
}

export function formatRoadmapMonth(month: string): string {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw new Error('Roadmap timing must use YYYY-MM precision');
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${month}-01T00:00:00Z`));
}
