import { expect, it } from 'vitest';
import { registryAgentServerSummarySchema } from '@contracts/hive-registry/inventory';
import { syncHealth } from './health';

const when = '2026-12-10T10:00:00Z';
const server = registryAgentServerSummarySchema.parse({
  id: 'agents-one', kind: 'agents', status: 'active', origin: null, lastSeenAt: when, joinedAt: when, updatedAt: when,
  phase: 'complete', revision: 2, linkProtocol: 1, products: [], release: { version: '4.0.9', manifestDigest: 'a'.repeat(64) },
});
it('distinguishes missing, unsynced, stale and current server inventory', () => {
  const now = Date.parse(when);
  expect(syncHealth(undefined, '4.0.9', now)).toBe('Unknown');
  expect(syncHealth({ ...server, lastSeenAt: null }, '4.0.9', now)).toBe('Never synced');
  expect(syncHealth(server, '4.0.9', now + 86400001)).toBe('Not seen recently');
  expect(syncHealth(server, '4.0.9', now)).toBe('Current');
  expect(syncHealth(server, '4.0.10', now)).toBe('Behind Ops');
  expect(syncHealth(server, null, now)).toBe('Unknown');
});
