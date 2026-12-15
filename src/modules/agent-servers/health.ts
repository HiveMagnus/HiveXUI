import { useEffect, useState } from 'react';
import { registryAgentServerListSchema, registryInventorySchema, type RegistryAgentServerSummary } from '@contracts/hive-registry/inventory';
import { quietApiFetch } from '@lib/transport';

interface Inventory {
  ops: string | null;
  servers: Map<string, RegistryAgentServerSummary>;
}

const day = 24 * 60 * 60 * 1000;

export function syncHealth(server: RegistryAgentServerSummary | undefined, ops: string | null, now = Date.now()) {
  if (!server) return 'Unknown';
  if (!server.lastSeenAt || !server.release) return 'Never synced';
  if (now - Date.parse(server.lastSeenAt) > day) return 'Not seen recently';
  if (!ops) return 'Unknown';
  const version = server.release.version;
  if (version === ops) return 'Current';
  const stable = /^\d+\.\d+\.\d+$/;
  if (!stable.test(version) || !stable.test(ops)) return 'Unknown';
  const target = ops.split('.').map(Number);
  const delta = version.split('.').map((value, i) => Number(value) - target[i]!).find(n => n !== 0);
  return delta && delta < 0 ? 'Behind Ops' : 'Current';
}

export async function readServerHealth(signal: AbortSignal, request = quietApiFetch): Promise<Inventory> {
  async function get(resource: string) {
    const response = await request('/api/registry/v1/' + resource, { signal, headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error('Registry unavailable');
    return response.json() as Promise<unknown>;
  }
  const [list, inventory] = await Promise.all([
    get('agent-servers').then(data => registryAgentServerListSchema.parse(data)),
    get('inventory').then(data => registryInventorySchema.parse(data)).catch(() => null),
  ]);
  if (inventory?.tenant && list.tenant && inventory.tenant !== list.tenant) throw new Error('Registry tenant mismatch');
  const servers = new Map(list.agentServers.map(server => [server.id, server]));
  if (servers.size !== list.agentServers.length) throw new Error('Registry repeated an Agent server');
  return { servers, ops: inventory?.release?.version ?? null };
}

// Directory actions must remain usable even if Registry access is unavailable.
export function useServerHealth(enabled: boolean, revision: unknown) {
  const [inventory, setInventory] = useState<Inventory | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]);
    void readServerHealth(signal).catch(() => null).then(result => {
      if (!controller.signal.aborted) setInventory(result);
    });
    return () => controller.abort();
  }, [enabled, revision]);
  const read = (id: string) => {
    const server = inventory?.servers.get(id);
    return {
      missing: inventory !== null && !server,
      version: server?.release?.version ?? 'Unknown',
      lastSeen: server?.lastSeenAt ? new Date(server.lastSeenAt).toLocaleString() : server ? 'Never' : 'Unknown',
      state: syncHealth(server, inventory?.ops ?? null),
    };
  };
  // The Ops release, so a page can name the one an Agent server should install.
  return Object.assign(read, { release: inventory?.ops ?? null });
}
