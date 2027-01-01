import { describe, expect, it } from 'vitest';
import { profileInventory, skillSummary } from './hermes-skills';

const primary = { installationId: 'host', name: 'default', isDefault: true };
const named = { ...primary, name: 'research', isDefault: false };
const base = { slug: 'index', category: null, source: 'builtin', enabled: true };
const secondary = { slug: 'summary', enabled: false };
const installation = {
  id: 'host',
  rawStatus: {
    skills: [base],
    profiles: [null, { name: 'other', metadata: { skills: [base] } }, { name: named.name, metadata: { skills: [secondary] } }],
  },
};

describe('Hermes skill inventory', () => {
  it('separates the current report for each profile and accepts rows without a source', () => {
    expect(profileInventory(installation, primary)?.skills).toEqual([base]);
    expect(profileInventory(installation, named)?.skills).toEqual([secondary]);
    expect(skillSummary(profileInventory(installation, named))).toBe('0 enabled / 1 total');
    expect(profileInventory(installation, { ...named, installationId: 'different' })).toBeNull();
  });

  it('never borrows primary or stale data for a missing report', () => {
    const stale = { ...named, metadata: { skills: [secondary] } };
    expect(profileInventory({ id: 'host', rawStatus: { skills: [base] } }, stale)).toBeNull();
    expect(profileInventory(installation, { ...named, name: 'unknown' })).toBeNull();
    expect(skillSummary(null)).toBe('Not reported');
    expect(skillSummary(profileInventory({ id: 'host', rawStatus: { skills: [] } }))).toBe('0 enabled / 0 total');
  });

  it('does not coerce malformed states or claim complete coverage', () => {
    const inventory = profileInventory({ id: 'host', rawStatus: { skills: [base, 'junk', { slug: 'broken', enabled: 'false' }] } });
    expect(inventory).toEqual({ skills: [base], skipped: 2 });
    expect(skillSummary(inventory)).toBe('1 enabled / 1 readable');
  });
});
