// @vitest-environment jsdom
// Agent 360 in the Ops edition, which has no Emberpath, HiveMem or HiveSkills pages: the tabs that
// read those products render with their records present, and link nowhere outside the edition.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { click, mount, settle, stubBrowser, type Mounted } from '../magnus/test-dom';
import { AgentPage, AgentSourcesContext, type AgentTab } from './page';
import { AGENT, sources } from './test-fixtures';

vi.mock('@edition/routes', () => import('../../editions/ops/routes'));
// The worst case: sources that answer for products the edition has no pages for.
vi.mock('../../lib/runtime', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/runtime')>()),
  productInstalled: () => true,
}));

let view: Mounted | undefined;
beforeEach(() => {
  stubBrowser();
  history.replaceState(null, '', '/agents/node-1~lead');
});
afterEach(async () => {
  await view?.unmount();
  view = undefined;
  history.replaceState(null, '', '/');
});

async function open(tab: AgentTab) {
  view = await mount(
    <AgentSourcesContext.Provider value={sources()}>
      <AgentPage agent={AGENT} />
    </AgentSourcesContext.Provider>,
  );
  await settle();
  if (tab !== 'overview') {
    await click([...document.querySelectorAll('[role="tab"]')].find((item) => item.textContent?.toLowerCase().startsWith(tab)));
    await settle();
  }
  await settle();
  return document.querySelector('[role="tabpanel"]')!;
}
const hrefs = (root: ParentNode) => [...root.querySelectorAll('a')].map((link) => link.getAttribute('href'));

describe('Agent 360 in the Ops edition', () => {
  it('lists memories without a link to the Memories page', async () => {
    const panel = await open('memories');
    expect(panel.textContent).toContain('Remembered fact m1');
    expect(panel.textContent).not.toContain('Open in Memories');
    expect(hrefs(panel)).toEqual([]);
  });

  it('lists traces with the start time as plain text', async () => {
    const panel = await open('traffic');
    expect(panel.textContent).toContain('POST /v1/chat/completions');
    expect(hrefs(panel)).toEqual([]);
  });

  it('lists deployment targets without a link to HiveSkills', async () => {
    const panel = await open('skills');
    expect(panel.textContent).toContain('target-a');
    expect(panel.textContent).not.toContain('Open HiveSkills');
  });

  it('still links to the products it has', async () => {
    expect(hrefs(await open('overview'))).toEqual(expect.arrayContaining(['/fleet/nodes/node-1', '/fleet/ardent/profiles/node-1~lead']));
    await view?.unmount();
    expect(hrefs(await open('cases'))).toContain('/security-fusion/cases/case-1');
  });
});
