// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { magnus } from '../../../api/client';
import { click, mount, stubBrowser, type, type Mounted } from '../../../test-dom';
import { RegisterNodeDrawer } from './node-actions';
import { hiveNodeEndpoint } from './registration';

let view: Mounted;
afterEach(async () => { await view?.unmount(); vi.restoreAllMocks(); });
async function openDrawer() {
  stubBrowser();
  const post = vi.spyOn(magnus, 'post').mockResolvedValue({});
  view = await mount(<RegisterNodeDrawer open onClose={() => {}} onRegistered={() => {}} />);
  await type(document.querySelector('input[placeholder="web-server-01"]'), 'fixture');
  return post;
}

it.each(['http://agent.example.com', 'https://a:b@agent.example.com', 'https://agent.example.com/a',
  'https://agent.example.com?auth=test', 'https://agent.example.com#other', 'https://agent.example.com:4100',
  'https://agent.example.com:65536', 'https://agent.example.com:0', 'https://127.1', 'https://bad..example.com'])(
  'refuses non-origin or private callback %s', value => expect(hiveNodeEndpoint(value)).toBeNull());

it.each([['', 443], [':8443', 8443]] as const)('registers the exact Hive HTTPS port %s', async (suffix, port) => {
  const post = await openDrawer();
  const submit = document.querySelector<HTMLButtonElement>('button[type=submit]')!;
  expect(submit.disabled).toBe(true);
  await type(document.querySelector('input[placeholder="https://agent.example.com"]'), 'https://agent.example.com' + suffix);
  await click(submit);
  expect(post).toHaveBeenCalledWith('/nodes/register', expect.anything(), expect.objectContaining({
    body: expect.objectContaining({ hostname: 'agent.example.com', ipAddress: 'agent.example.com', port }),
  }));
});

it('keeps an independent port separate from the selected Hive origin and never guesses an empty port', async () => {
  const post = await openDrawer();
  await type(document.querySelector('input[placeholder="https://agent.example.com"]'), 'https://agent.example.com:8443');
  const select = document.querySelector('select')!;
  await act(async () => { select.value = 'independent'; select.dispatchEvent(new Event('change', { bubbles: true })); });
  await type(document.querySelector('input[placeholder="node-1.example.com"]'), 'node.example.com');
  const input = document.querySelector<HTMLInputElement>('input[type=number]')!;
  expect(input.value).toBe('4100');
  await type(input, '');
  const submit = document.querySelector<HTMLButtonElement>('button[type=submit]')!;
  expect(submit.disabled).toBe(true);
  await type(input, '4100');
  await click(submit);
  expect(post).toHaveBeenCalledWith('/nodes/register', expect.anything(), expect.objectContaining({
    body: expect.objectContaining({ hostname: 'node.example.com', port: 4100 }),
  }));
});
