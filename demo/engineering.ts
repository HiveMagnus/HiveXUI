import type { EngineeringResult } from '../contracts/hivemem.generated';

// Only the signed-in demo's read-only project and the isolated browser tests use these identifiers.
export function engineeringProject(now: number): EngineeringResult {
  const revision = 'acbf808cec7a'.padEnd(40, 'e');
  const until = now + 20 * 86400000;
  const source = {
    revision,
    digest: '2'.repeat(64),
    locator: 'encoding-policy',
    line: 17,
    kind: 'decision' as const,
  };
  return {
    workspace_id: 'ws-alpha',
    project: 'archive-codec',
    repository: '3'.repeat(64),
    revision,
    sequence: 12,
    classification: 'synthetic',
    permissions: ['read'],
    outcome: 'ok',
    omissions: [],
    expires: until,
    retention_days: 30,
    indexed_at: now,
    tasks: [
      {
        id: 'codec-tests',
        version: '4'.repeat(64),
        status: 'open',
        updated: now,
        expires: until,
        task: {
          objective: 'verify-archive-encoding',
          next: 'run-round-trip-tests',
          state: {
            head: revision,
            base: 'b'.repeat(40),
            branch: 'c'.repeat(64),
            dirty: 'd'.repeat(64),
            tree: 'e'.repeat(64),
            detached: false,
            changed: ['codec-test'],
          },
          completed: ['inspect-export-format'],
          proof: 'a'.repeat(64),
          attempted: [],
          failed: [],
          open: [],
          unverified: ['round-trip'],
          blockers: [],
          approvals: [],
        },
      },
    ],
    lessons: [
      {
        id: 'archive-order',
        status: 'approved',
        version: '5'.repeat(64),
        updated: now,
        expires: until,
        lesson: {
          kind: 'convention',
          symptom: 'inconsistent-order',
          cause: 'unstable-keys',
          fix: 'preserve-insertion-order',
          environment: 'archive-export',
          counterexample: 'invalid-encoding',
          applies: source.digest,
          source: { ...source, kind: 'correction' },
        },
      },
    ],
    facts: [
      {
        id: 'policy',
        relation: 'decides',
        subject: 'archive-entry',
        value: 'stable-keys',
        reason: 'wire-compatibility',
        source,
      },
      {
        id: 'codec',
        relation: 'implements',
        subject: 'archive-encoder',
        value: 'encode',
        source: { ...source, kind: 'symbol', locator: 'codec', line: 8, digest: '1'.repeat(64) },
      },
    ],
  };
}
