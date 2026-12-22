import { afterEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ suite: true, installation: undefined as string | undefined, fetch: vi.fn() }));
vi.mock('./runtime', () => ({ browserIdentity: () => mocks.suite ? {} : undefined, enrollmentInstallationId: () => mocks.installation }));
vi.mock('./transport', () => ({ apiFetch: mocks.fetch, clearAccess: vi.fn() }));
const { adminApi, createEnrollmentApi } = await import('./api');
const result = { ok: true, actorId: 'fixture-agent', action: 'rotate', operationId: '11111111-1111-4111-8111-111111111111', identifiers: { routerClientKeyId: 'fixture-router' }, secrets: { routerApiKey: 'obviously-fake-key' }, steps: [{ service: 'emberpath', state: 'completed', status: 200, ok: true }], receiptExpiresAt: null, remediation: null };
afterEach(() => { mocks.fetch.mockReset(); mocks.suite = true; mocks.installation = undefined; });
it('sends suite enrollment to Oathweave and never submits browser-provided resource identifiers for lifecycle operations', async () => {
 mocks.fetch.mockResolvedValue(Response.json(result));
 const untrusted = { operationId: result.operationId, identifiers: { routerClientKeyId: 'untrusted-resource' }, label: 'Untrusted label' };
 await adminApi.rotateHiveActor('fixture-agent', untrusted);
 expect(mocks.fetch).toHaveBeenCalledWith('/api/iam/enrollments/fixture-agent/rotate', expect.objectContaining({ method: 'POST', body: JSON.stringify({ operationId: '11111111-1111-4111-8111-111111111111' }) }));
 mocks.fetch.mockResolvedValue(Response.json(result));
 await adminApi.resumeHiveActor('fixture-agent', '11111111-1111-4111-8111-111111111111');
 expect(mocks.fetch).toHaveBeenLastCalledWith('/api/iam/enrollments/fixture-agent/operations/11111111-1111-4111-8111-111111111111/resume', expect.objectContaining({ method: 'POST' }));
});
it('validates enrollment inventory and rejects malformed recovery receipts', async () => {
 mocks.fetch.mockResolvedValue(Response.json({ installationId: 'fixture-installation', data: [{ id: 'fixture-agent', kind: 'service-account', label: 'Fixture Actor', status: 'active', sources: [], identifiers: {}, capabilities: [], linkedResourceCount: 0, lastActivityAt: null, enrollmentStatus: 'partial', credentialExpiresAt: null, latestOperation: { id: '11111111-1111-4111-8111-111111111111', action: 'enroll', status: 'partial' } }] }));
 expect((await adminApi.hiveActors()).data[0]?.id).toBe('fixture-agent');
 expect(mocks.fetch).toHaveBeenCalledWith('/api/iam/enrollments', expect.anything());
 mocks.fetch.mockResolvedValue(Response.json({ ...result, secrets: { routerApiKey: 42 } }));
 await expect(adminApi.recoverHiveActorOperation('fixture-agent', '11111111-1111-4111-8111-111111111111')).rejects.toThrow();
});
it('never falls back to a product coordinator without Oathweave browser sign-in', async () => {
 mocks.suite = false;
 const actor = result.actorId;
 const operationId = result.operationId;
 for (const attempt of [
   () => adminApi.hiveActorInstallations(),
   () => adminApi.hiveActors(),
   () => adminApi.createHiveActor({ agentId: actor, displayName: 'Fixture', iamClientId: 'fixture', scopes: ['memories:read'] }),
   () => adminApi.rotateHiveActor(actor, { operationId }),
   () => adminApi.disableHiveActor(actor, { operationId }),
   () => adminApi.resumeHiveActor(actor, operationId),
   () => adminApi.recoverHiveActorOperation(actor, operationId),
   () => adminApi.recoverLegacyActorReceipt(actor),
   () => adminApi.acknowledgeHiveActorReceipt(actor, operationId),
 ]) await expect(attempt()).rejects.toThrow('Oathweave');
 expect(mocks.fetch).not.toHaveBeenCalled();
});

it('binds every mutation and recovery request to the explicitly selected installation namespace', async () => {
 mocks.installation = 'installation-two'; mocks.fetch.mockResolvedValue(Response.json(result));
 await adminApi.rotateHiveActor('fixture-agent', { operationId: '11111111-1111-4111-8111-111111111111' });
 expect(mocks.fetch).toHaveBeenCalledWith('/api/iam/enrollments/fixture-agent/rotate?installationId=installation-two', expect.anything());
 mocks.fetch.mockResolvedValue(Response.json({ ...result, secrets: {} }));
 await adminApi.recoverHiveActorOperation('fixture-agent', '11111111-1111-4111-8111-111111111111');
 expect(mocks.fetch).toHaveBeenLastCalledWith('/api/iam/enrollments/fixture-agent/operations/11111111-1111-4111-8111-111111111111?installationId=installation-two', expect.anything());
});

it('recovers and acknowledges retained and current receipts only in the selected installation', async () => {
 mocks.installation = 'installation-two';
 const receipt = { actorId: result.actorId, secrets: result.secrets, receiptExpiresAt: '2030-01-01T00:00:00Z' };
 mocks.fetch.mockResolvedValueOnce(Response.json(receipt));
 expect(await adminApi.recoverLegacyActorReceipt(result.actorId)).toEqual(receipt);
 const path = '/api/iam/enrollments/fixture-agent';
 expect(mocks.fetch).toHaveBeenLastCalledWith(path + '/receipt?installationId=installation-two', expect.objectContaining({ method: 'GET' }));
 mocks.fetch.mockResolvedValueOnce(Response.json({ ok: true }));
 await adminApi.acknowledgeHiveActorReceipt(result.actorId);
 expect(mocks.fetch).toHaveBeenLastCalledWith(path + '/receipt?installationId=installation-two', expect.objectContaining({ method: 'DELETE' }));
 mocks.fetch.mockResolvedValueOnce(Response.json({ ok: false }));
 await expect(adminApi.acknowledgeHiveActorReceipt(result.actorId, result.operationId)).rejects.toThrow();
 expect(mocks.fetch).toHaveBeenLastCalledWith(path + '/operations/' + result.operationId + '/receipt?installationId=installation-two', expect.objectContaining({ method: 'DELETE' }));
});

it('pins an open form across delayed confirmation and refuses inventory for another server', async () => {
  const alpha = createEnrollmentApi('alpha');
  mocks.installation = 'beta';
  mocks.fetch.mockResolvedValueOnce(Response.json({ installationId: 'beta', data: [] }));
  await expect(alpha.hiveActors()).rejects.toThrow('another installation');
  mocks.fetch.mockResolvedValueOnce(Response.json(result));
  await alpha.rotateHiveActor(result.actorId, { operationId: result.operationId });
  expect(mocks.fetch).toHaveBeenLastCalledWith('/api/iam/enrollments/fixture-agent/rotate?installationId=alpha',
    expect.objectContaining({ method: 'POST' }));
});
