/**
 * Headline and counts for an Azure Service Health snapshot. "Healthy" is only
 * claimed when every section loaded and nothing is active or unhealthy, so a
 * failed section can never read as good news.
 */
import type { HealthHeadline } from './query';
import type { AzureHealthSnapshot } from './azure-types';

export interface AzureHealthSummary {
  activeEventCount: number;
  criticalEventCount: number;
  activeEmergingCount: number;
  unhealthyResourceCount: number;
  headline: HealthHeadline;
}

export function summarizeAzureHealth(snapshot: AzureHealthSnapshot): AzureHealthSummary {
  const activeEvents = snapshot.events.filter(event => event.isActive);
  const activeEmerging = snapshot.emerging.filter(event => event.isActive);
  const criticalEventCount = [...activeEvents, ...activeEmerging].filter(
    event => event.severity === 'critical'
  ).length;
  const unhealthyResourceCount =
    snapshot.availability.unavailable + snapshot.availability.degraded;

  const isFullyLoaded =
    snapshot.sections.events === 'ok' &&
    snapshot.sections.emerging === 'ok' &&
    snapshot.sections.resources === 'ok';

  let headline: HealthHeadline = 'unknown';
  if (criticalEventCount > 0 || snapshot.availability.unavailable > 0) {
    headline = 'impact';
  } else if (activeEvents.length > 0 || activeEmerging.length > 0 || unhealthyResourceCount > 0) {
    headline = 'advisories-only';
  } else if (isFullyLoaded) {
    headline = 'healthy';
  }

  return {
    activeEventCount: activeEvents.length,
    criticalEventCount,
    activeEmergingCount: activeEmerging.length,
    unhealthyResourceCount,
    headline,
  };
}
