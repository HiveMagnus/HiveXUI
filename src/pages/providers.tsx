import { useEffect, useState } from 'react';
import { adminApi, ApiError } from '../lib/api';
import { useStore } from '../lib/store';
import { useToast } from '../components/toast';
import { can } from '../lib/permissions';
import type { AdminUser, CodexOAuthCheck, CodexOAuthStart, CodexOAuthStatus, Provider } from '../lib/types';
import { AUTH_MODES, PROVIDER_KIND_LABEL, PROVIDER_KINDS } from '../lib/constants';
import { relativeTime } from '../lib/format';
import { safeExternalUrl } from '../lib/external-url';
import { emptyForm, formFromProvider, hasStoredSecret, patchNewProvider, providerCredentialProblem, providerFormForWrite, providerSaveRefusal, type ProviderForm } from './provider-form';
import { providerRedactedValue } from '@contracts/emberpath-model-admin.generated';
import {
  Badge,
  Button,
  ConfirmDialog,
  CopyField,
  Drawer,
  EmptyState,
  EnabledBadge,
  Field,
  HealthBadge,
  IconButton,
  Panel,
  Select,
  TextArea,
  TextInput,
  Toggle,
  buttonClass,
  PageHeader,
  DataTable,
  sortBy,
  sortTime,
} from '../components/ui';
import { Icon } from '../components/icons';
import { describeApiError } from '@lib/api-error';

export function ProvidersPage({ currentUser }: { currentUser: AdminUser | null }) {
  const { data, refresh } = useStore();
  const toast = useToast();
  const canWriteProviders = can(currentUser, 'router:providers:write');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Provider | null>(null);
  const [form, setForm] = useState<ProviderForm>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Provider | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [codexOpen, setCodexOpen] = useState(false);
  const [codexBusy, setCodexBusy] = useState(false);
  const [codexStatus, setCodexStatus] = useState<CodexOAuthStatus | null>(null);
  const [codexFlow, setCodexFlow] = useState<CodexOAuthStart | null>(null);
  // The page address comes from Emberpath: only an http(s) one becomes a link.
  const codexVerificationUrl = safeExternalUrl(codexFlow?.verificationUrl);
  const [codexCheck, setCodexCheck] = useState<CodexOAuthCheck | null>(null);
  const [discovering, setDiscovering] = useState(false);
  const [discovery, setDiscovery] = useState<{ ok: boolean; text: string } | null>(null);

  const [advanced, setAdvanced] = useState(false);
  // What someone set by hand on a new provider, which the form then leaves alone.
  const [touched, setTouched] = useState<ReadonlySet<keyof ProviderForm>>(new Set());
  const patch = (changes: Partial<ProviderForm>) => {
    if (editing) return setForm((current) => ({ ...current, ...changes }));
    const next = new Set([...touched, ...(Object.keys(changes) as (keyof ProviderForm)[])]);
    setTouched(next);
    setForm((current) => patchNewProvider(current, changes, next));
  };
  // Stored credentials stay with the server they were entered for; see provider-form.ts.
  const credentialProblem = drawerOpen ? providerCredentialProblem(editing, form) : null;
  const hiddenHeaders = editing?.redactedDefaultHeaders ?? [];
  const hiddenHeaderProblem = (credentialProblem?.headers.length ?? 0) > 0;

  function openCreate() {
    setEditing(null);
    setDiscovery(null);
    setTouched(new Set());
    setAdvanced(false);
    setForm({ ...emptyForm(), authMode: 'NONE' });
    setDrawerOpen(true);
  }

  function openEdit(provider: Provider) {
    setDiscovery(null);
    try {
      const next = formFromProvider(provider);
      setEditing(provider);
      setAdvanced(false);
      setForm(next);
      setDrawerOpen(true);
    } catch (error) {
      toast.error('Provider could not be edited', describeApiError(error, 'Invalid provider model data'));
    }
  }

  /**
   * Discovery writes: Emberpath reconciles the provider's live model list into its rows (operator
   * overrides stay). The drawer then shows the provider's models as stored, keeping other edits.
   */
  async function discoverModels() {
    if (!editing) return;
    setDiscovering(true);
    setDiscovery(null);
    try {
      const { data: result } = await adminApi.discoverProviderModels(editing.id);
      if (result.provider) patch({ models: formFromProvider(result.provider).models });
      const parts = [`${result.created.length} new`, `${result.updated.length} updated`, `${result.unchanged.length} unchanged`];
      if (result.stale.length) parts.push(`${result.stale.length} no longer listed (${result.stale.slice(0, 5).join(', ')}${result.stale.length > 5 ? ', …' : ''})`);
      setDiscovery({ ok: true, text: `Found ${result.discovered.length} ${result.discovered.length === 1 ? 'model' : 'models'}: ${parts.join(', ')}.` });
      await refresh();
    } catch (caught) {
      setDiscovery({ ok: false, text: describeApiError(caught, 'Model discovery failed') });
    } finally {
      setDiscovering(false);
    }
  }

  async function handleSave() {
    if (credentialProblem) {
      toast.error('Save failed', credentialProblem.message);
      return;
    }
    setSaving(true);
    try {
      const body = providerFormForWrite(form);
      if (editing) {
        await adminApi.updateProvider(editing.id, body);
        toast.success('Provider updated', form.name);
      } else {
        await adminApi.createProvider(body);
        toast.success('Provider added', 'Open it and choose Discover models to load its model list.');
      }
      setDrawerOpen(false);
      await refresh();
    } catch (caught) {
      // A value the form refuses may sit in the advanced settings: show them.
      if (!(caught instanceof ApiError)) setAdvanced(true);
      const message =
        caught instanceof ApiError ? providerSaveRefusal(caught.code) ?? caught.message : describeApiError(caught, 'Could not save provider');
      toast.error('Save failed', message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminApi.deleteProvider(deleteTarget.id);
      toast.success('Provider removed', deleteTarget.name);
      setDeleteTarget(null);
      await refresh();
    } catch (caught) {
      toast.error('Delete failed', describeApiError(caught, 'Could not delete provider'));
    } finally {
      setDeleting(false);
    }
  }

  async function loadCodexStatus() {
    setCodexBusy(true);
    try {
      const status = await adminApi.codexOAuthStatus();
      setCodexStatus(status.data);
    } catch (caught) {
      toast.error('Codex status failed', describeApiError(caught, 'Could not load Codex authorization status'));
    } finally {
      setCodexBusy(false);
    }
  }

  function applyCodexCheck(check: CodexOAuthCheck) {
    setCodexCheck(check);
    if (check.status === 'authorized') {
      setCodexFlow(null);
      setCodexStatus({
        authorized: true,
        provider: check.provider ?? null,
        accountIdMasked: check.accountIdMasked ?? null,
        planType: check.planType ?? null,
        lastRefreshAt: check.lastRefreshAt ?? null,
        refreshTokenQuarantined: false,
      });
    }
  }

  async function startCodexAuthorization() {
    setCodexBusy(true);
    setCodexCheck(null);
    try {
      const started = await adminApi.startCodexOAuth();
      setCodexFlow(started.data);
      setCodexCheck({ status: 'pending' });
      toast.info('Codex authorization started', 'Open the authorization link and enter the displayed code.');
    } catch (caught) {
      toast.error('Codex authorization failed', describeApiError(caught, 'Could not start Codex OAuth'));
    } finally {
      setCodexBusy(false);
    }
  }

  async function checkCodexAuthorization(manual = true) {
    if (!codexFlow) return;
    if (manual) setCodexBusy(true);
    try {
      const checked = await adminApi.checkCodexOAuth(codexFlow.loginId);
      applyCodexCheck(checked.data);
      if (checked.data.status === 'authorized') {
        toast.success('Codex authorized', 'OpenAI Codex is now registered as a provider.');
        await refresh();
      } else if (manual && checked.data.status === 'pending') {
        toast.info('Still waiting', 'Complete the device authorization in the OpenAI window.');
      }
    } catch (caught) {
      toast.error('Codex check failed', describeApiError(caught, 'Could not check Codex authorization'));
    } finally {
      if (manual) setCodexBusy(false);
    }
  }

  useEffect(() => {
    if (!codexOpen) return;
    void loadCodexStatus();
  }, [codexOpen]);

  useEffect(() => {
    if (!codexOpen || !codexFlow || codexCheck?.status === 'authorized') {
      return;
    }

    const timer = window.setInterval(() => {
      void adminApi.checkCodexOAuth(codexFlow.loginId).then(async (checked) => {
        applyCodexCheck(checked.data);
        if (checked.data.status === 'authorized') {
          toast.success('Codex authorized', 'OpenAI Codex is now registered as a provider.');
          await refresh();
        }
      }).catch(() => {
        // Keep the modal usable; the manual Check authorization button will show the full error.
      });
    }, Math.max(3, codexFlow.intervalSeconds) * 1000);

    return () => window.clearInterval(timer);
  }, [codexOpen, codexFlow?.loginId, codexFlow?.intervalSeconds, codexCheck?.status, refresh, toast]);

  return (
    <>
      <PageHeader
        title="Providers"
        description="The model services Emberpath can send requests to, and whether each one is answering."
        actions={<div className="inline-actions">
          <Button variant="ghost" icon={<Icon.Key className="btn-ico" />} onClick={() => setCodexOpen(true)}>
            Authorize Codex
          </Button>
        <Button variant="primary" icon={<Icon.Plus className="btn-ico" />} disabled={!canWriteProviders} onClick={openCreate}>
            Add provider
          </Button>
        </div>}
      />

      <Panel title="Registered Providers" eyebrow={`${data.providers.length} total`}>
        {data.providers.length === 0 ? (
          <EmptyState icon={<Icon.Server width={34} height={34} />} message="No providers yet. Add the model service your agents should use." />
        ) : (
          <DataTable<Provider>
            label="Registered providers"
            rows={data.providers}
            rowKey={(provider) => provider.id}
            onRowClick={openEdit}
            rowLabel={(provider) => `Edit ${provider.name}`}
            columns={[
              {
                key: 'name',
                header: 'Name',
                cell: (provider) => (
                  <>
                    <span className="cell-strong">{provider.name}</span>
                    <div className="cell-mono">{provider.slug}</div>
                  </>
                ),
                sort: sortBy((provider) => provider.name),
              },
              { key: 'kind', header: 'Kind', cell: (provider) => <Badge tone="info">{provider.kind}</Badge>, sort: sortBy((provider) => provider.kind) },
              { key: 'baseUrl', header: 'Base URL', className: 'cell-mono', cell: (provider) => provider.baseUrl, sort: sortBy((provider) => provider.baseUrl) },
              { key: 'priority', header: 'Priority', className: 'cell-mono', cell: (provider) => provider.priority, sort: sortBy((provider) => provider.priority) },
              { key: 'health', header: 'Health', cell: (provider) => <HealthBadge status={provider.lastHealthStatus} /> },
              { key: 'status', header: 'Status', cell: (provider) => <EnabledBadge enabled={provider.enabled} /> },
              { key: 'checked', header: 'Checked', className: 'cell-mono', cell: (provider) => (provider.lastHealthAt ? relativeTime(provider.lastHealthAt) : '—'), sort: sortBy((provider) => sortTime(provider.lastHealthAt)) },
              {
                key: 'actions',
                header: '',
                cell: (provider) => (
                  <div className="cell-actions" onClick={(e) => e.stopPropagation()}>
                    <IconButton label="Edit" icon={<Icon.Edit />} onClick={() => openEdit(provider)} />
                    <IconButton label="Delete" variant="danger" icon={<Icon.Trash />} disabled={!canWriteProviders} onClick={() => setDeleteTarget(provider)} />
                  </div>
                ),
              },
            ]}
          />
        )}
      </Panel>

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        eyebrow={editing ? 'Edit provider' : 'New provider'}
        title={editing ? editing.name : 'Add a provider'}
        footer={
          <>
            {editing ? (
              <span className="spacer">
                <HealthBadge status={editing.lastHealthStatus} />
              </span>
            ) : null}
            <Button variant="ghost" onClick={() => setDrawerOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleSave} loading={saving} disabled={!canWriteProviders} icon={<Icon.Check className="btn-ico" />}>
              {editing ? 'Save changes' : 'Add provider'}
            </Button>
          </>
        }
      >
        <div className="field-grid">
          <Field label="Name">
            <TextInput value={form.name} onChange={(v) => patch({ name: v })} placeholder="OpenAI Primary" />
          </Field>
          <Field label="Kind">
            <Select value={form.kind} onChange={(v) => patch({ kind: v })} options={PROVIDER_KINDS.map((k) => ({ value: k, label: PROVIDER_KIND_LABEL[k] }))} />
          </Field>
        </div>
        <Field label="Base URL" hint="The address of the provider's API, usually ending in /v1">
          <TextInput value={form.baseUrl} onChange={(v) => patch({ baseUrl: v })} placeholder="https://models.example.com/v1" />
        </Field>

        {credentialProblem ? (
          <p role="status" className="warning-banner">
            <Icon.Alert />
            {credentialProblem.message}
          </p>
        ) : null}

        <Field
          label="API key"
          hint={
            credentialProblem?.secret
              ? 'Needed again: the base URL points to a different server'
              : editing
                ? hasStoredSecret(editing)
                  ? 'Leave blank to keep the current key'
                  : 'No key is stored'
                : 'Stored encrypted. Leave blank if the server needs no key'
          }
        >
          <TextInput
            type="password"
            value={form.authSecret}
            onChange={(v) => patch({ authSecret: v })}
            placeholder={editing && editing.authSecretMasked ? editing.authSecretMasked : 'sk-...'}
            aria-invalid={credentialProblem?.secret ? true : undefined}
          />
        </Field>

        <details className="provider-advanced" open={advanced || hiddenHeaderProblem} onToggle={(event) => setAdvanced(event.currentTarget.open)}>
          <summary>Advanced settings</summary>
          <p className="text-sm text-text-muted">The defaults work for most providers.</p>
          <div className="field-grid">
            <Field label="Slug" hint={editing ? 'Unique identifier' : 'Unique identifier. Follows the name until you change it'}>
              <TextInput value={form.slug} onChange={(v) => patch({ slug: v })} placeholder="openai-primary" />
            </Field>
            <Field label="Auth Mode" hint="How the key is sent">
              <Select value={form.authMode} onChange={(v) => patch({ authMode: v })} options={AUTH_MODES.map((m) => ({ value: m, label: m }))} />
            </Field>
            <Field label="Auth Header">
              <TextInput value={form.authHeaderName} onChange={(v) => patch({ authHeaderName: v })} />
            </Field>
            <Field label="Timeout (ms)">
              <TextInput value={form.timeoutMs} onChange={(v) => patch({ timeoutMs: v })} inputMode="numeric" />
            </Field>
            <Field label="Max Retries">
              <TextInput value={form.maxRetries} onChange={(v) => patch({ maxRetries: v })} inputMode="numeric" />
            </Field>
            <Field label="Concurrency">
              <TextInput value={form.concurrency} onChange={(v) => patch({ concurrency: v })} inputMode="numeric" />
            </Field>
            <Field label="Priority" hint="Lower wins">
              <TextInput value={form.priority} onChange={(v) => patch({ priority: v })} inputMode="numeric" />
            </Field>
            <Field label="Weight">
              <TextInput value={form.weight} onChange={(v) => patch({ weight: v })} inputMode="numeric" />
            </Field>
            <Field label="Failover Group" hint="Optional">
              <TextInput value={form.failoverGroup} onChange={(v) => patch({ failoverGroup: v })} placeholder="frontier" />
            </Field>
          </div>
          <Field
            label="Default Headers (JSON object)"
            {...(hiddenHeaders.length > 0
              ? { hint: `Emberpath does not show stored values that may be credentials. Leave ${providerRedactedValue} in place to keep a stored value, or type a new one.` }
              : {})}
          >
            <TextArea
              value={form.defaultHeaders}
              onChange={(v) => patch({ defaultHeaders: v })}
              spellCheck={false}
              aria-invalid={credentialProblem && credentialProblem.headers.length > 0 ? true : undefined}
            />
          </Field>
          <Field label="Capabilities (JSON object)">
            <TextArea value={form.capabilities} onChange={(v) => patch({ capabilities: v })} spellCheck={false} />
          </Field>
          <Field label="Models (JSON array)" hint='e.g. [{"model":"gpt-4o","enabled":true}]. After saving, Discover models can fill this in.'>
            <TextArea value={form.models} onChange={(v) => patch({ models: v })} spellCheck={false} />
          </Field>
        </details>
        {editing ? (
          <div className="grid gap-2">
            <div className="inline-actions">
              <Button size="sm" onClick={() => void discoverModels()} loading={discovering} disabled={!canWriteProviders} icon={<Icon.Refresh className="btn-ico" />}>
                Discover models
              </Button>
              <span className="text-xs text-text-muted">Asks the provider for its live model list and saves it to Emberpath now. Models you changed by hand keep your values.</span>
            </div>
            {discovery ? <p role={discovery.ok ? 'status' : 'alert'} className={discovery.ok ? 'm-0 text-sm' : 'm-0 text-sm text-danger'}>{discovery.text}</p> : null}
          </div>
        ) : null}

        <div className="inline-actions">
          <Toggle checked={form.enabled} onChange={(v) => patch({ enabled: v })} label="Enabled" />
        </div>

        {editing && editing.lastHealthError ? (
          <div className="error-banner">
            <Icon.Alert />
            {editing.lastHealthError}
          </div>
        ) : null}
      </Drawer>

      {codexOpen ? (
        <div className="modal-center" onClick={() => setCodexOpen(false)}>
          <section className="codex-oauth-modal" role="dialog" aria-modal="true" aria-labelledby="codex-oauth-title" onClick={(e) => e.stopPropagation()}>
            <div className="codex-oauth-head">
              <div>
                <p className="panel-eyebrow">Subscription-backed provider</p>
                <h3 id="codex-oauth-title">Authorize OpenAI Codex</h3>
              </div>
              <IconButton label="Close" icon={<Icon.Close />} onClick={() => setCodexOpen(false)} />
            </div>

            <p className="codex-oauth-copy">
              Connect Codex through OpenAI OAuth so Emberpath can route eligible requests through the ChatGPT/Codex subscription path without storing an API key.
            </p>

            <div className="codex-oauth-status">
              <div>
                <span className="panel-eyebrow">Current authorization</span>
                <div className="inline-actions">
                  <Badge tone={codexStatus?.authorized ? 'success' : codexStatus?.refreshTokenQuarantined ? 'danger' : 'warning'} dot>
                    {codexStatus?.authorized ? 'authorized' : codexStatus?.refreshTokenQuarantined ? 'reauthorize' : 'not authorized'}
                  </Badge>
                  {codexStatus?.provider ? <Badge tone="info">{codexStatus.provider.slug}</Badge> : null}
                  {codexStatus?.planType ? <Badge tone="neutral">{codexStatus.planType}</Badge> : null}
                </div>
              </div>
              <Button variant="ghost" size="sm" loading={codexBusy && !codexFlow} onClick={() => void loadCodexStatus()}>
                Refresh status
              </Button>
            </div>

            {codexStatus?.accountIdMasked ? (
              <div className="kv-list">
                <div className="kv-row">
                  <span>Account</span>
                  <span className="cell-mono">{codexStatus.accountIdMasked}</span>
                </div>
                <div className="kv-row">
                  <span>Last refresh</span>
                  <span className="cell-mono">{codexStatus.lastRefreshAt ? relativeTime(codexStatus.lastRefreshAt) : 'never'}</span>
                </div>
              </div>
            ) : null}

            {codexFlow ? (
              <div className="codex-device-card">
                <div className="codex-device-top">
                  <div>
                    <span className="panel-eyebrow">Device authorization</span>
                    <strong>Enter this code at OpenAI</strong>
                  </div>
                  <Badge tone={codexCheck?.status === 'authorized' ? 'success' : codexCheck?.status === 'error' ? 'danger' : 'warning'}>
                    {codexCheck?.status ?? 'pending'}
                  </Badge>
                </div>
                <CopyField value={codexFlow.userCode} label="Copy Codex code" />
                {codexVerificationUrl ? (
                  <a className={buttonClass({ variant: 'primary' })} href={codexVerificationUrl} target="_blank" rel="noreferrer">
                    Open authorization link
                  </a>
                ) : (
                  <span className="text-sm text-warning">Emberpath gave no usable authorization page.</span>
                )}
                <span className="field-hint">Expires {relativeTime(codexFlow.expiresAt)}. This modal checks automatically every {codexFlow.intervalSeconds}s.</span>
                {codexCheck?.message ? <div className="error-banner"><Icon.Alert />{codexCheck.message}</div> : null}
              </div>
            ) : null}

            <div className="confirm-actions">
              <Button variant="ghost" onClick={() => setCodexOpen(false)}>
                Close
              </Button>
              {codexFlow ? (
                <Button variant="primary" onClick={() => void checkCodexAuthorization()} loading={codexBusy} disabled={!canWriteProviders} icon={<Icon.Refresh className="btn-ico" />}>
                  Check authorization
                </Button>
              ) : (
                <Button variant="primary" onClick={() => void startCodexAuthorization()} loading={codexBusy} disabled={!canWriteProviders} icon={<Icon.Key className="btn-ico" />}>
                  Start device authorization
                </Button>
              )}
            </div>
          </section>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete provider?"
        message={`This permanently removes "${deleteTarget?.name ?? ''}" and its model registry. Routing rules referencing it may stop resolving.`}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </>
  );
}
