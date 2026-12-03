/**
 * Azure-specific health shapes. Azure Resource Health events and emerging
 * issues normalize into the provider-neutral `HealthEvent` from `types.ts`;
 * this file only holds what has no Microsoft 365 equivalent (resource
 * availability, impacted resources, and the subscription scope).
 *
 * Everything is JSON-serializable because snapshots are cached in Postgres.
 */
import type { HealthEvent, HealthSectionState, HealthService } from './types';

export type AvailabilityState = 'available' | 'unavailable' | 'degraded' | 'unknown';

export interface AzureSubscription {
  /** Lowercase GUID. */
  id: string;
  displayName: string;
  state: string;
}

export interface AzureResourceStatus {
  /** ARM resource ID, without the availabilityStatuses suffix. */
  resourceId: string;
  name: string;
  /** For example "Microsoft.Compute/virtualMachines". */
  type: string;
  resourceGroup: string;
  location: string;
  state: AvailabilityState;
  stateLabel: string;
  title: string;
  /** Plain text. Never render as HTML. */
  summary: string;
  reasonType: string;
  occurredAt: string;
  resolutionEta: string;
  /** Tracking ID of the Service Health event behind this status, when there is one. */
  eventId: string;
}

export interface AzureAvailabilitySummary {
  total: number;
  available: number;
  unavailable: number;
  degraded: number;
  unknown: number;
}

export interface AzureBanner {
  title: string;
  /** Plain text. */
  message: string;
  lastModifiedAt: string;
}

export interface AzureImpactedResource {
  id: string;
  name: string;
  type: string;
  resourceGroup: string;
  region: string;
  status: string;
  maintenanceStartAt: string;
  maintenanceEndAt: string;
}

export interface AzureHealthSnapshot {
  provider: 'azure';
  fetchedAt: string;
  windowDays: number;
  subscription: AzureSubscription;
  /** Services named by active events; Azure has no per-tenant service roll-up. */
  services: HealthService[];
  /** Subscription Service Health events (incidents, maintenance, advisories). */
  events: HealthEvent[];
  /** Tenant-level emerging issues Microsoft is still scoping. */
  emerging: HealthEvent[];
  banners: AzureBanner[];
  /** Resources that are not Available, worst first, capped. */
  resources: AzureResourceStatus[];
  availability: AzureAvailabilitySummary;
  /** True when more non-available resources exist than `resources` lists. */
  isResourceListTruncated: boolean;
  sections: {
    events: HealthSectionState;
    emerging: HealthSectionState;
    resources: HealthSectionState;
  };
  warnings: string[];
}
