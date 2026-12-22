import {createEmberpathApi} from './emberpath-api';
import { memoryDashboardApi } from './memory-dashboard-api';
import { readConsoleIncidents } from './console-incidents';
import { apiFetch, clearAccess, endChatSession } from './transport';
import { failureMeta, HiveApiError, readApiFailure, readJsonAnswer, type HiveApiErrorOptions } from './api-error';
import {createIamApi} from './iam-api';
import { browserIdentity, enrollmentInstallationId, localSignIn } from './runtime';
import { cindertraceLocalAuth } from './cindertrace-local-auth';
import { announceSignOut } from './session-events';
import { readConsoleHealth } from './suite-health';
import {
  BrowserOkResponseSchema, BrowserResourceUserResponseSchema, EnrollmentInstallationsSchema,
  EnrollmentInventorySchema, EnrollmentLifecycleRequestSchema, EnrollmentRequestSchema,
  EnrollmentResultSchema, LegacyEnrollmentReceiptSchema, type EnrollmentLifecycleRequest, type EnrollmentRequest,
} from '@contracts/oathweave-browser.generated';
import type { HiveStatus, HiveIncident } from './types';
import type {
  JsonRequestBody,
} from '@contracts/ui-api.generated.js';

/** A failed request to Emberpath, Oathweave or the native console API that pages tell apart by status. */
export class ApiError extends HiveApiError {
  override name = 'ApiError';
  constructor(message: string, status: number, options: HiveApiErrorOptions = {}) {
    super(status, message, options);
  }
}

interface RequestOptions<TBody extends JsonRequestBody = JsonRequestBody> {
  method?: string;
  body?: TBody;
  headers?: Record<string, string> | undefined;
}

async function request<T, TBody extends JsonRequestBody = JsonRequestBody>(
  path: string,
  options: RequestOptions<TBody> = {},
): Promise<T> {
  const body = options.body !== undefined ? JSON.stringify(options.body) : null;
  const response = await apiFetch(path, {
    method: options.method ?? 'GET',
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(options.headers ?? {}),
    },
    credentials: 'include',
    ...(body ? { body } : {}),
  });

  if (!response.ok) {
    const failure = await readApiFailure(response, { fallback: (status) => `Request failed with status ${status}` });
    // A bare code ({error:"CODE"}) was shown as the message before, so it still is.
    throw new ApiError(failure.remoteMessage ?? failure.code ?? failure.message, response.status, { ...failureMeta(failure), code: failure.code });
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await readJsonAnswer(response, 'The product', (options.method ?? 'GET') !== 'GET')) as T;
}

export { SecondFactorRequired } from './second-factor';

/** No Oathweave browser sign-in and no Cindertrace local sign-in: HiveXUI has nothing to sign in with. */
function signInUnavailable(): Promise<never> {
  return Promise.reject(new Error('Oathweave browser sign-in is not configured for this console'));
}

// Enrollment, including recovery of old receipts, belongs to Oathweave.
// Bind every action, including delayed confirmations, to the installation that opened the form.
export function createEnrollmentApi(boundId?: string) {
  function enrollmentRequest(suffix = '', options?: RequestOptions): Promise<unknown> {
    if (!browserIdentity()) return signInUnavailable();
    const installation = boundId ?? enrollmentInstallationId();
    const query = installation && suffix !== '/installations' ? '?installationId=' + encodeURIComponent(installation) : '';
    return request('/api/iam/enrollments' + suffix + query, options);
  }
  return {
    hiveActorInstallations() {
      return enrollmentRequest('/installations').then(value => EnrollmentInstallationsSchema.parse(value));
    },
    hiveActors() {
      return enrollmentRequest().then(value => {
        const inventory = EnrollmentInventorySchema.parse(value);
        if (boundId && inventory.installationId !== boundId) throw Error('The enrollment inventory belongs to another installation.');
        return inventory;
      });
    },
    createHiveActor(body: EnrollmentRequest) {
      return enrollmentRequest('', { method: 'POST', body: EnrollmentRequestSchema.parse(body) }).then(value => EnrollmentResultSchema.parse(value));
    },
    disableHiveActor(id: string, { operationId }: EnrollmentLifecycleRequest) {
      return enrollmentRequest(`/${encodeURIComponent(id)}/disable`, { method: 'POST', body: EnrollmentLifecycleRequestSchema.parse({ operationId }) }).then(value => EnrollmentResultSchema.parse(value));
    },
    rotateHiveActor(id: string, { operationId }: EnrollmentLifecycleRequest) {
      return enrollmentRequest(`/${encodeURIComponent(id)}/rotate`, { method: 'POST', body: EnrollmentLifecycleRequestSchema.parse({ operationId }) }).then(value => EnrollmentResultSchema.parse(value));
    },
    resumeHiveActor(id: string, operationId: string) {
      return enrollmentRequest(`/${encodeURIComponent(id)}/operations/${encodeURIComponent(operationId)}/resume`, { method: 'POST' }).then(value => EnrollmentResultSchema.parse(value));
    },
    recoverHiveActorOperation(id: string, operationId: string) {
      return enrollmentRequest(`/${encodeURIComponent(id)}/operations/${encodeURIComponent(operationId)}`).then(value => EnrollmentResultSchema.parse(value));
    },
    recoverLegacyActorReceipt(id: string) {
      return enrollmentRequest(`/${encodeURIComponent(id)}/receipt`).then(value => LegacyEnrollmentReceiptSchema.parse(value));
    },
    acknowledgeHiveActorReceipt(id: string, operationId?: string) {
      const operation = operationId === undefined ? '' : '/operations/' + encodeURIComponent(operationId);
      return enrollmentRequest(`/${encodeURIComponent(id)}${operation}/receipt`, { method: 'DELETE' }).then(value => BrowserOkResponseSchema.parse(value));
    },
  };
}

export const adminApi = {
  // ---- auth ----
  /**
   * Sign-in goes to Oathweave's own browser API (the suite's sign-in page), or to Cindertrace's
   * local store in local mode. No product receives the password. `mfaCode` is Cindertrace's,
   * which takes the code with the password again.
   */
  login(username: string, password: string, mfaCode?: string) {
    if (localSignIn()) return cindertraceLocalAuth.login(username, password, mfaCode);
    const identity = browserIdentity();
    if (identity) return identity.login(username, password);
    return signInUnavailable();
  },
  /**
   * Resolves only once the identity service confirms the session is over. A sign-out that failed
   * or got no answer rejects: the person is still signed in, here and in every other tab.
   */
  async logout() {
    const identity = browserIdentity();
    if (localSignIn()) await cindertraceLocalAuth.logout();
    else if (identity) {
      // Before the identity sign-out, which forgets that a chat session exists.
      await endChatSession();
      await identity.logout();
    } else clearAccess();
    // The console's other tabs follow a sign-out that happened, never one that failed.
    announceSignOut();
    return { ok: true };
  },
  me() {
    if (localSignIn()) return cindertraceLocalAuth.me();
    const identity = browserIdentity();
    if (identity) return identity.me();
    return signInUnavailable();
  },

  resourceMe(product: 'emberpath' | 'oathweave') {
    return product === 'oathweave'
      ? request('/api/iam/auth/me').then(value=>BrowserResourceUserResponseSchema.parse(value))
      : createEmberpathApi(request).emberpathMe();
  },

  // ---- hive console ----
  hiveStatus() {
    return browserIdentity()
      ? readConsoleHealth()
      : request<HiveStatus>('/api/hive/status');
  },
  ...createEnrollmentApi(),
  hiveIncidents() {
    if (browserIdentity()) return readConsoleIncidents();
    return request<{ data: HiveIncident[] }>('/api/hive/incidents');
  },
  ...memoryDashboardApi,

  // ---- IAM operations ----
  ...createIamApi(apiFetch, (failure)=>new ApiError(failure.message,failure.status,{...failureMeta(failure),code:failure.code})),

  ...createEmberpathApi(request),


};
