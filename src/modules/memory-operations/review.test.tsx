// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { MemoryProfile } from '@contracts/hivemem.generated';
import { MemoryReview } from './review';
import { button, click, mount, settle, stubBrowser, type, type Mounted } from '../magnus/test-dom';
import { memoryRequest } from '@lib/memory-api';

vi.mock('@lib/memory-api', () => ({ memoryRequest: vi.fn() }));
const send = vi.mocked(memoryRequest);
const profile: MemoryProfile = { agent_id: 'owner', display_name: 'Operator', role: 'admin',
  scopes: ['inference:compare', 'inference:media', 'memories:review'], workspace_ids: null };
const record = {
  id: 'record', agent_id: 'owner', content: 'Fixture memory', type: 'semantic', scope: 'private', source: 'user_feedback',
  confidence: 0.5, importance: 0, tags: [], metadata: {}, sensitivity: 'internal', retention_class: 'standard',
  redaction_policy: 'none', workspace_id: 'demo', session_id: null, created_at: '2026-01-01', updated_at: '2026-01-01',
  expires_at: null, valid_from: null, valid_to: null, observed_at: null, relationships: [], confidence_provenance: [],
  supersedes: null, superseded_by: null, superseded_at: null, corroborated_by: [], endorsements: 0,
  endorsed_by: [], opposed_by: [], deleted_at: null, effective_confidence: null, sanitization_warnings: null,
};
const review = { memory_id: 'record', workspace_id: 'demo', review_id: 'a'.repeat(64), evidence_sha256: '1'.repeat(64),
  suggestions: ['Check observation date'], status: 'pending', created_at: '2026-01-01' };
const reference = { reference_id: '13bd4e8b-6c2b-46f3-a38f-58be42b588fd', workspace_id: 'demo', media_type: 'image/png',
  status: 'recorded', metadata: {} };
let page: Mounted;
beforeEach(() => {
  stubBrowser();
  send.mockReset().mockImplementation(async (path, method, body) => {
    if (path === '/capabilities') return { critic: 'review-v1', provider_comparison: 'emberpath-v1', multimodal: 'inference-v1' };
    if (path === '/capabilities/operations') return { operations: [{ id: 'media', state: 'partial', routes: [], effect: 'Saved descriptions' }, { id: 'http-backup', state: 'unavailable', routes: [], effect: 'Use host backup' }] };
    if (path === '/reasoning/providers') return { providers: ['alpha', 'beta'], media_provider: 'vision', max_output_tokens: 128 };
    if (path === '/reasoning/providers/compare') return { results: [{ provider: 'alpha', status: 'ok', text: 'Example answer', usage: null },
      { provider: 'beta', status: 'failed' }] };
    if (path === '/memories/record') return record;
    if (path === '/memories/critic/review') return body && 'decision' in body ? { ...review, status: 'approved' } : review;
    if (path === '/memories/multimodal') return reference;
    if (path === '/memories/multimodal/infer' || (path.endsWith(reference.reference_id) && !method)) return { ...reference, provider: 'vision', text: 'A test card', usage: null,
      source_sha256: 'a'.repeat(64), created_at: '2026-01-01' };
    if (method === 'DELETE' && path.endsWith(reference.reference_id)) return null;
    throw Error('Unexpected memory request');
  });
});
afterEach(async () => { await page?.unmount(); });

it('requires explicit inference grants even for admins and shows unavailable operations', async () => {
  page = await mount(<MemoryReview profile={{ ...profile, scopes: ['*'] }} workspace="demo" />);
  expect(button('Compare responses')).toBeUndefined();
  expect(button('Describe image')).toBeUndefined();
  expect(send).not.toHaveBeenCalledWith('/reasoning/providers');
  expect(page.container.textContent).toContain('Use host backup');
});

it('ties approval to the server review and clears it when another record is selected', async () => {
  page = await mount(<MemoryReview profile={profile} workspace="demo" />);
  await type(page.container.querySelector('input'), 'record');
  await click(button('Inspect memory'));
  await click(button('Request suggestions'));
  expect(page.container.textContent).toContain('Check observation date');
  await click(button('Approve suggestions'));
  expect(send).toHaveBeenLastCalledWith('/memories/critic/review', 'POST', { review_id: review.review_id, decision: 'approve' });
  expect(page.container.textContent).toContain('Review approved');
  await type(page.container.querySelector('input'), 'next');
  expect(page.container.textContent).not.toContain('Check observation date');
});

it('reconfirms consent after prompt changes, exposes partial failures and sends only typed text', async () => {
  page = await mount(<MemoryReview profile={profile} workspace="demo" />);
  const choices = page.container.querySelectorAll('input[type=checkbox]');
  await click(choices[0]); await click(choices[1]); await click(choices[2]);
  await type(page.container.querySelector('textarea'), 'A question');
  expect(button('Compare responses')?.disabled).toBe(true);
  await click(choices[2]); await click(button('Compare responses'));
  expect(send).toHaveBeenLastCalledWith('/reasoning/providers/compare', 'POST',
    { providers: ['alpha', 'beta'], prompt: 'A question', consent: true });
  expect(page.container.textContent).toContain('Example answer');
  expect(page.container.textContent).toContain('Provider unavailable');
  expect(button('Compare responses')?.disabled).toBe(true);
});

it('rejects oversized files locally, requires consent, and removes the derived description only on confirmation', async () => {
  page = await mount(<MemoryReview profile={profile} workspace="demo" />);
  const input = page.container.querySelector('input[type=file]')!;
  async function select(size: number) {
    Object.defineProperty(input, 'files', { configurable: true, value: [new File([new Uint8Array(size)], 'example.png', { type: 'image/png' })] });
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
  }
  await select(524289);
  expect(page.container.textContent).toContain('Choose a nonempty PNG');
  await select(3);
  expect(button('Describe image')?.disabled).toBe(true);
  await click(page.container.querySelectorAll('input[type=checkbox]')[3]);
  await click(button('Describe image')); await settle(25);
  expect(send).toHaveBeenCalledWith('/memories/multimodal/infer', 'POST',
    { reference_id: reference.reference_id, data_base64: 'AAAA', consent: true });
  expect(page.container.textContent).toContain('A test card');
  await click(button('Remove reference'));
  expect(send.mock.calls.some(call => call[1] === 'DELETE')).toBe(false);
  await click(button('Confirm removal'));
  expect(send).toHaveBeenLastCalledWith('/memories/multimodal/' + reference.reference_id, 'DELETE');
  expect(page.container.textContent).not.toContain('A test card');
});

it('opens an owned description without provider access and closes it without a write', async () => {
  page = await mount(<MemoryReview profile={{ ...profile, role: 'agent', scopes: ['memories:read'] }} workspace="demo" />);
  const field = page.container.querySelectorAll('input');
  await type(field[field.length - 1], reference.reference_id);
  await click(button('Open saved description'));
  expect(send).toHaveBeenLastCalledWith('/memories/multimodal/' + reference.reference_id);
  expect(page.container.textContent).toContain('A test card');
  expect(button('Remove reference')).toBeUndefined();
  expect(button('Describe image')).toBeUndefined();
  await click(button('Close reference'));
  expect(page.container.textContent).not.toContain('A test card');
  expect(send.mock.calls.some(([, method]) => method)).toBe(false);
  expect(send).not.toHaveBeenCalledWith('/reasoning/providers');
});

it('refuses malformed IDs and never displays or deletes a mismatched saved description', async () => {
  page = await mount(<MemoryReview profile={profile} workspace="another" />);
  const input = page.container.querySelector('input[type=file]')!.closest('section')!.querySelector('input')!;
  await type(input, '../other');
  expect(button('Open saved description')?.disabled).toBe(true);
  await type(input, reference.reference_id);
  await click(button('Open saved description'));
  expect(page.container.textContent).not.toContain('A test card');
  expect(button('Remove reference')).toBeUndefined();
  expect(page.container.querySelector('[role=alert]')).toBeTruthy();
});

it('recovers a lost inference response using the original reference without resubmitting an image', async () => {
  page = await mount(<MemoryReview profile={profile} workspace="demo" />);
  const input = page.container.querySelector('input[type=file]')!;
  Object.defineProperty(input, 'files', { value: [new File(['abc'], 'example.png', { type: 'image/png' })] });
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
  await click(page.container.querySelectorAll('input[type=checkbox]')[3]);
  send.mockResolvedValueOnce(reference).mockRejectedValueOnce(Error('Interrupted'));
  await click(button('Describe image')); await settle(25);
  expect(page.container.textContent).toContain(reference.reference_id);
  expect(button('Describe image')?.disabled).toBe(true);
  await click(button('Open saved description'));
  expect(page.container.textContent).toContain('A test card');
  expect(send.mock.calls.filter(([, method]) => method === 'POST')).toHaveLength(2);
  await click(button('Remove reference')); await click(button('Confirm removal'));
  expect(send).toHaveBeenLastCalledWith('/memories/multimodal/' + reference.reference_id, 'DELETE');
});
