import { describe, expect, it } from 'vitest';
import { issueRequest } from './keys';

describe('the Issue key link', () => {
  it('suggests a name a key may have, and nothing else', () => {
    expect(issueRequest(null)).toBeNull();
    expect(issueRequest(' ardent-scout ')).toBe('ardent-scout');
    expect(issueRequest('ardent-node-1.lead')).toBe('ardent-node-1.lead');
    // Opened, but without a name that could carry markup or a credential-like value.
    expect(issueRequest('<script>')).toBe('');
    expect(issueRequest('x'.repeat(65))).toBe('');
    expect(issueRequest('')).toBe('');
  });
});

it('round trips the client inference policy without enabling external processing implicitly', async () => {
  const { clientKeySchema } = await import('../../contracts/emberpath-model-admin.generated');
  expect(clientKeySchema.parse({ name: 'fixture' }).metadata.allowShadowDecision).toBeUndefined();
  const metadata = { restrictedInference: true, allowedModels: ['sample'], allowedProviders: ['local'], allowShadowDecision: false };
  expect(clientKeySchema.parse({ name: 'fixture', metadata }).metadata).toEqual(metadata);
  expect(clientKeySchema.safeParse({ name:'fixture', metadata: { allowShadowDecision:'yes' } }).success).toBe(false);
});

it('keeps server-managed attribution out of editable fields and holds legacy edits', async () => {
  const { metadataEditor } = await import('./keys');
  const { clientKeyUpdateSchema } = await import('../../contracts/emberpath-model-admin.generated');
  const metadataJson = JSON.stringify({ actorId: 'owner', consumer: 'service', future: { private: true },
    allowedModels: [], allowedProviders: [], restrictedInference: true, tracePrivacy: 'metadata-only' });
  expect(metadataEditor({metadataJson}).blocked).toBe(true);
  expect(metadataEditor({metadataJson:'broken'}).blocked).toBe(true);
  const revision = 'a'.repeat(64);
  const view = metadataEditor({metadataJson, metadataRevision:revision});
  expect(view.blocked).toBe(false);
  expect(view.managed).toEqual(['actorId','consumer','future']);
  expect(clientKeyUpdateSchema.parse({metadata: JSON.parse(view.text),ifMetadataRevision:revision})).toEqual({
    metadata:{ allowedModels:[],allowedProviders:[],restrictedInference:true,tracePrivacy:'metadata-only' },ifMetadataRevision:revision
  });
  expect(clientKeyUpdateSchema.safeParse({metadata: {actorId:'other'}}).success).toBe(false);
});
