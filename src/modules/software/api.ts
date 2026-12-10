// The page's read of the Hive Registry. Its two reads of Magnus are in ./magnus-api. Each fails on
// its own, so one product being down or older costs only its own panel.
import { registryInventorySchema, type RegistryInventory } from '@contracts/hive-registry/inventory';
import { failureMeta, HiveApiError, readApiFailure } from '../../lib/api-error';
import { apiFetch } from '../../lib/transport';

export const INVENTORY_PATH = '/api/registry/v1/inventory';

export async function readInventory(signal?: AbortSignal, request: typeof apiFetch = apiFetch): Promise<RegistryInventory> {
  const response = await request(INVENTORY_PATH, { headers: { Accept: 'application/json' }, ...(signal ? { signal } : {}) });
  if (!response.ok) {
    const failure = await readApiFailure(response, {
      trustMessage: false,
      fallback: response.status === 404
        ? 'This Hive Registry does not serve the installed software inventory yet. Upgrade the installation to a release that does.'
        : response.status === 403
          ? 'Your Oathweave role does not include the Hive Registry inventory.'
          : 'The Hive Registry inventory could not be read',
    });
    throw new HiveApiError(failure.status, failure.message, { ...failureMeta(failure), code: failure.code });
  }
  const parsed = registryInventorySchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new HiveApiError(502, 'The Hive Registry sent an inventory this UI cannot read');
  return parsed.data;
}
