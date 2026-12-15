// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { button, click, mount, settle, stubApi, stubBrowser, type Mounted } from '../../../test-dom';
import { QUICK_COMMANDS, QuickCommandBar } from './quick-commands';

let view: Mounted | undefined;
beforeEach(() => stubBrowser());
afterEach(async () => {
  await view?.unmount();
  view = undefined;
  vi.unstubAllGlobals();
});

// Magnus services/control-api/src/security/command-completion-registry.ts, and the one relative
// spelling its reviewed-quick-commands.ts accepts. Anything else answers 409 and runs nothing.
it('offers only the commands Magnus reviews, with the exact arguments and timeouts it matches', () => {
  expect(QUICK_COMMANDS.map(({ command, args, timeoutSeconds }) => ({ command, args, timeoutSeconds }))).toEqual([
    { command: '/usr/bin/uptime', args: [], timeoutSeconds: 60 },
    { command: 'systemctl', args: ['status', 'magnus-agent', '--no-pager'], timeoutSeconds: 15 },
  ]);
});

it('says why the checks are off on a host that is not online', async () => {
  const api = stubApi(() => undefined);
  vi.stubGlobal('fetch', api.request);
  view = await mount(<QuickCommandBar nodeId="node-1" nodeStatus="OFFLINE" />);
  await settle();
  expect(button('Uptime and load', view.container)?.disabled).toBe(true);
  expect(view.container.textContent).toContain('This host is offline.');
  await click(button('Uptime and load', view.container));
  expect(api.mutations()).toEqual([]);
});
