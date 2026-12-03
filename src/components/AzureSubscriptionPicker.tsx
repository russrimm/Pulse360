import type { AzureSubscription } from '@/lib/health/azure-types';

interface AzureSubscriptionPickerProps {
  subscriptions: AzureSubscription[];
  selectedId: string | null;
}

/** No-JavaScript form: posts the choice, which the server validates before it sets the cookie. */
export function AzureSubscriptionPicker({ subscriptions, selectedId }: AzureSubscriptionPickerProps) {
  return (
    <form
      method="post"
      action="/api/service-health/azure/selection"
      data-azure-subscription-picker
      className="flex flex-wrap items-end gap-3"
    >
      <div className="flex min-w-0 flex-col gap-1">
        <label htmlFor="azure-subscription" className="type-meta font-semibold text-ink-subtle">
          Subscription
        </label>
        <select
          id="azure-subscription"
          name="subscription"
          defaultValue={selectedId ?? ''}
          required
          className="type-body-sm min-h-9 w-full min-w-64 max-w-full rounded-lg border border-line bg-surface px-3 text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {selectedId ? null : (
            <option value="" disabled>
              Choose a subscription
            </option>
          )}
          {subscriptions.map(subscription => (
            <option key={subscription.id} value={subscription.id}>
              {subscription.displayName === subscription.id
                ? subscription.id
                : `${subscription.displayName} (${subscription.id})`}
            </option>
          ))}
        </select>
      </div>
      <button
        type="submit"
        className="type-body-sm inline-flex min-h-9 items-center rounded-lg border border-line-strong bg-surface px-4 font-medium text-ink hover:bg-surface-sunken focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        Show health
      </button>
    </form>
  );
}
