// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { node, nodeList } from '../../setup/test-fixtures';
import { mount, stubBrowser } from '../test-dom';
import { NodeSelector } from './node-selector';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../api/client', () => ({ magnus: { get } }));

it('includes later pages and keeps offline targets disabled', async () => {
  stubBrowser();
  const first = nodeList(...Array.from({ length: 100 }, (_, n) => node('first-' + n, 'ONLINE', null)));
  const last = nodeList(node('later', 'ONLINE', null), node('offline', 'OFFLINE', null));
  get.mockResolvedValueOnce({ ...first, meta: { ...first.meta, total: 102, hasMore: true } })
    .mockResolvedValueOnce({ ...last, meta: { ...last.meta, page: 2, total: 102 } });
  const mounted = await mount(<NodeSelector value="" onChange={vi.fn()} />);
  try {
    const options = mounted.container.querySelectorAll('option');
    expect(options).toHaveLength(103);
    expect(options[101]?.disabled).toBe(false);
    expect(options[102]?.disabled).toBe(true);
  } finally { await mounted.unmount(); }
});
