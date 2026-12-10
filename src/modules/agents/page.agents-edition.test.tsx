// @vitest-environment jsdom
// Agent 360 in the Agents edition, which has no Magnus, Studio or Cindertrace pages: every tab
// renders with a record of each kind present, and what would link to those products is plain text.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { click, mount, settle, stubBrowser, type Mounted } from '../magnus/test-dom';
import { AgentPage, AgentSourcesContext, type AgentTab } from './page';
import { AGENT, sources } from './test-fixtures';

vi.mock('@edition/routes', () => import('../../editions/agents/routes'));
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
    <AgentSourcesContext.Provider value={sources({ executions: async () => [] })}>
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

describe('Agent 360 in the Agents edition', () => {
  it('shows the node and the profile without links to Magnus', async () => {
    const panel = await open('overview');
    expect(panel.textContent).toContain('Node One');
    expect(panel.textContent).toContain('Running');
    expect(panel.textContent).not.toContain('Open node');
    expect(panel.textContent).not.toContain('Open profile');
    expect(hrefs(panel)).toEqual([]);
  });

  it('names projects and cases as plain text', async () => {
    const projects = await open('projects');
    expect(projects.textContent).toContain('Sunken Archive');
    expect(hrefs(projects)).toEqual([]);
    await view?.unmount();
    const cases = await open('cases');
    expect(cases.textContent).toContain('Repeated sign-in failures');
    expect(hrefs(cases)).toEqual([]);
  });

  it('renders executions without a link to the Magnus tasks page', async () => {
    const panel = await open('executions');
    expect(panel.textContent).toContain('Executions');
    expect(panel.textContent).not.toContain('Open tasks');
  });

  it('still links to the products it has', async () => {
    expect(hrefs(await open('memories'))).toContain('/?page=memories&agent=ardent-lead');
    await view?.unmount();
    expect(hrefs(await open('traffic'))).toContain('/?page=traces&trace=tr_1');
    await view?.unmount();
    expect(hrefs(await open('skills'))).toContain('/?page=skills');
  });
});
