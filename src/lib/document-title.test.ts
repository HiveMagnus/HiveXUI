import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.doUnmock('@edition/brand');
  vi.resetModules();
});

describe('the tab title', () => {
  it('keeps today\'s titles in the suite edition', async () => {
    const { documentTitle } = await import('./document-title');
    expect(documentTitle()).toBe('HiveXUI · Hive:Magnus');
    expect(documentTitle('IAM Users')).toBe('IAM Users · HiveXUI');
  });

  it.each([
    ['ops', 'Hive:Magnus Ops'],
    ['agents', 'Hive:Magnus Agents'],
  ])('carries the %s edition\'s name', async (edition, name) => {
    vi.resetModules();
    vi.doMock('@edition/brand', () => import(`../editions/${edition}/brand.ts`));
    const { documentTitle } = await import('./document-title');
    expect(documentTitle()).toBe(name);
    expect(documentTitle('Inbox')).toBe(`Inbox · ${name}`);
  });
});
