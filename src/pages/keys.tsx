import { useEffect, useRef, useState } from 'react';
import { clientKeyMetadataSchema } from '@contracts/emberpath-model-admin.generated';
import { adminApi } from '../lib/api';
import { useStore } from '../lib/store';
import { useToast } from '../components/toast';
import { can } from '../lib/permissions';
import type { AdminUser, ClientKey } from '../lib/types';
import { formatTime, relativeTime } from '../lib/format';
import {
  Badge,
  Button,
  ConfirmDialog,
  CopyField,
  Drawer,
  EmptyState,
  EnabledBadge,
  Field,
  IconButton,
  Panel,
  JsonBlock,
  TextArea,
  TextInput,
  Toggle,
  PageHeader,
  DataTable,
  sortBy,
  sortTime,
} from '../components/ui';
import { Icon } from '../components/icons';
import { describeApiError } from '@lib/api-error';

type KeyDrawerMode = 'create' | 'edit';

export function metadataEditor(key: Pick<ClientKey, 'metadataJson' | 'metadataRevision'>) {
  const text = key.metadataJson ?? '{}';
  try {
    const metadata = parseMetadataInput(text);
    const managed = Object.keys(metadata).filter(field => !Object.hasOwn(clientKeyMetadataSchema.shape, field));
    const editable = Object.fromEntries(Object.entries(metadata).filter(([field]) => !managed.includes(field)));
    return { text: JSON.stringify(editable, null, 2), managed, blocked: managed.length > 0 && !key.metadataRevision };
  } catch {
    return { text, managed: [], blocked: true };
  }
}

function parseMetadataInput(input: string): Record<string, unknown> {
  const normalized = input.trim();
  if (!normalized) return {};
  const parsed = JSON.parse(normalized) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Metadata must be a JSON object');
  }
  return parsed as Record<string, unknown>;
}

function metadataSummary(metadataJson?: string | null): string {
  if (!metadataJson) return '—';
  try {
    const parsed = JSON.parse(metadataJson) as Record<string, unknown>;
    const keys = Object.keys(parsed);
    if (keys.length === 0) return '{}';
    return `${keys.length} entries`;
  } catch {
    return 'invalid';
  }
}

/** The key name an Issue key link suggests, when it is one a key may have. */
export function issueRequest(value: string | null): string | null {
  if (value === null) return null;
  const name = value.trim();
  return /^[A-Za-z0-9][A-Za-z0-9 ._:-]{1,63}$/u.test(name) ? name : '';
}

export function KeysPage({ currentUser }: { currentUser: AdminUser | null }) {
  const { data, refresh } = useStore();
  const toast = useToast();
  const canWriteKeys = can(currentUser, 'router:keys:write');
  const [mode, setMode] = useState<KeyDrawerMode | null>(null);
  const [name, setName] = useState('');
  const [metadataText, setMetadataText] = useState('{}');
  const policy = (() => {
    try { return parseMetadataInput(metadataText); } catch { return null; }
  })();
  const updatePolicy = (change: Record<string, unknown>) => {
    if (!policy) { toast.error('Invalid metadata'); return; }
    setMetadataText(JSON.stringify({ ...policy, ...change }, null, 2));
  };
  const restricted = policy?.restrictedInference === true;
  const shadowBlocked = restricted || Array.isArray(policy?.allowedModels) || Array.isArray(policy?.allowedProviders) || policy?.tracePrivacy === 'metadata-only';
  const [enabled, setEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState<{ name: string; apiKey: string } | null>(null);
  const [target, setTarget] = useState<ClientKey | null>(null);
  const existing = target ? metadataEditor(target) : null;
  const [deleting, setDeleting] = useState(false);
  const usageGeneration = useRef(0);
  const [usage, setUsage] = useState<unknown>(null);
  const [usageError, setUsageError] = useState<string | null>(null);

  const openCreate = () => {
    setMode('create');
    setName('');
    setMetadataText('{}');
    setEnabled(true);
    setCreated(null);
    setTarget(null);
  };

  const openEdit = (key: ClientKey) => {
    setUsage(null); setUsageError(null);
    const generation = ++usageGeneration.current;
    void adminApi.clientKeyUsage(key.id).then((value) => { if (generation === usageGeneration.current) setUsage(value); }).catch((error: unknown) => { if (generation === usageGeneration.current) setUsageError(describeApiError(error, 'Usage unavailable')); });
    setMode('edit');
    setName(key.name);
    setMetadataText(metadataEditor(key).text);
    setEnabled(key.enabled);
    setCreated(null);
    setTarget(key);
  };

  // ?issue=<name> (Magnus New Agent and Set Emberpath key link here) opens the Issue key drawer with that name.
  useEffect(() => {
    const url = new URL(location.href);
    const requested = issueRequest(url.searchParams.get('issue'));
    if (url.searchParams.has('issue')) { url.searchParams.delete('issue'); history.replaceState(history.state, '', url); }
    if (requested === null || !canWriteKeys) return;
    openCreate();
    setName(requested);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const closeDrawer = () => {
    setMode(null);
    setName('');
    setMetadataText('{}');
    setEnabled(true);
    setCreated(null);
    setTarget(null);
  };

  async function save() {
    let metadata: Record<string, unknown>;
    try {
      metadata = parseMetadataInput(metadataText);
    } catch (error) {
      toast.error('Invalid metadata', describeApiError(error, 'Could not parse metadata JSON'));
      return;
    }

    if (existing?.blocked) {
      toast.error('Policy editing unavailable', 'Check the stored metadata and Emberpath version before saving.');
      return;
    }
    if (Object.keys(metadata).some(field => !Object.hasOwn(clientKeyMetadataSchema.shape, field))) {
      toast.error('Unsupported metadata field', 'Only editable policy fields can be submitted.');
      return;
    }
    const denyAll = [metadata.allowedModels, metadata.allowedProviders].every(list => Array.isArray(list) && list.length === 0);
    if (restricted && !denyAll && [metadata.allowedModels, metadata.allowedProviders].some(list => !Array.isArray(list) || !list.length)) {
      toast.error('Allowlist required', 'Set both allowedModels and allowedProviders in the metadata.');
      return;
    }
    if (shadowBlocked && metadata.allowShadowDecision === true) {
      toast.error('Conflicting access settings', 'Turn off external classification for restricted keys.');
      return;
    }
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      toast.error('Name required', 'Key name must be at least 2 characters');
      return;
    }

    setSaving(true);
    try {
      if (mode === 'edit' && target) {
        await adminApi.updateClientKey(target.id, { name: trimmedName, enabled, metadata,
          ...(target.metadataRevision ? { ifMetadataRevision: target.metadataRevision } : {}) });
        toast.success('API key updated', 'Changes were saved.');
        closeDrawer();
      } else {
        const result = await adminApi.createClientKey({ name: trimmedName, metadata });
        setCreated({ name: trimmedName, apiKey: result.data.apiKey });
        toast.success('API key created', 'Copy it now — it is shown only once.');
      }
      await refresh();
    } catch (caught) {
      const message = describeApiError(caught, 'Could not save key');
      toast.error('Save failed', message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleEnable(key: ClientKey, next: boolean) {
    setDeleting(true);
    try {
      await adminApi.updateClientKey(key.id, { enabled: next });
      toast.success('API key updated', `Key ${next ? 'enabled' : 'disabled'}`);
      await refresh();
    } catch (caught) {
      toast.error('Update failed', describeApiError(caught, 'Could not update key'));
    } finally {
      setDeleting(false);
    }
  }

  async function remove() {
    if (!target) return;
    setDeleting(true);
    try {
      await adminApi.deleteClientKey(target.id);
      toast.success('Key deleted', target.name);
      setTarget(null);
      await refresh();
    } catch (caught) {
      toast.error('Delete failed', describeApiError(caught, 'Could not delete key'));
    } finally {
      setDeleting(false);
    }
  }

  const isCreate = mode === 'create';
  const isDrawerOpen = mode !== null;
  const drawerTitle = isCreate ? 'Issue API Key' : 'Edit API Key';
  const createdKeyMessage = created ? `Key "${created.name}" was created and is valid once.` : '';

  return (
    <>
      <PageHeader
        title="API Keys"
        description="Keys your agents and apps use to send model requests through Emberpath."
        actions={<Button variant="primary" icon={<Icon.Plus className="btn-ico" />} disabled={!canWriteKeys} onClick={openCreate}>
          Issue Key
        </Button>}
      />

      <Panel title="Issued Keys" eyebrow={`${data.clientKeys.length} total`}>
        {data.clientKeys.length === 0 ? (
          <EmptyState icon={<Icon.Key width={34} height={34} />} message="No client keys issued yet." />
        ) : (
          <DataTable<ClientKey>
            label="Issued keys"
            rows={data.clientKeys}
            rowKey={(key) => key.id}
            columns={[
              { key: 'name', header: 'Name', className: 'cell-strong', cell: (key) => key.name, sort: sortBy((key) => key.name) },
              { key: 'prefix', header: 'Prefix', className: 'cell-mono', cell: (key) => `${key.keyPrefix}…`, sort: sortBy((key) => key.keyPrefix) },
              { key: 'metadata', header: 'Metadata', cell: (key) => metadataSummary(key.metadataJson) },
              { key: 'created', header: 'Created', className: 'cell-mono', cell: (key) => (key.createdAt ? formatTime(key.createdAt) : '—'), sort: sortBy((key) => sortTime(key.createdAt)) },
              { key: 'lastUsed', header: 'Last Used', className: 'cell-mono', cell: (key) => (key.lastUsedAt ? relativeTime(key.lastUsedAt) : 'never'), sort: sortBy((key) => sortTime(key.lastUsedAt)) },
              { key: 'status', header: 'Status', cell: (key) => <EnabledBadge enabled={key.enabled} /> },
              {
                key: 'actions',
                header: '',
                cell: (key) => (
                  <div className="cell-actions">
                    <IconButton label="Edit" variant="default" icon={<Icon.Edit />} disabled={!canWriteKeys} onClick={() => openEdit(key)} />
                    <Button size="sm" variant={key.enabled ? 'ghost' : 'primary'} disabled={!canWriteKeys} onClick={() => toggleEnable(key, !key.enabled)}>
                      {key.enabled ? 'Disable' : 'Enable'}
                    </Button>
                    <IconButton label="Delete" variant="danger" icon={<Icon.Trash />} disabled={!canWriteKeys} onClick={() => setTarget(key)} />
                  </div>
                ),
              },
            ]}
          />
        )}
      </Panel>

      <Drawer
        open={isDrawerOpen}
        onClose={closeDrawer}
        eyebrow={drawerTitle}
        title="API key details"
        footer={
          created && isCreate ? (
            <Button variant="primary" onClick={closeDrawer} icon={<Icon.Check className="btn-ico" />}>
              Done
            </Button>
          ) : (
            <>
              <Button variant="ghost" onClick={closeDrawer}>
                Cancel
              </Button>
              <Button variant="primary" onClick={save} loading={saving} disabled={!canWriteKeys || name.trim().length < 2} icon={<Icon.Key className="btn-ico" />}>
                {isCreate ? 'Generate key' : 'Save changes'}
              </Button>
            </>
          )
        }
      >
        {created && isCreate ? (
          <>
            <div className="success-banner">
              <Icon.Info />
              {createdKeyMessage}
            </div>
            <p>{'The key is shown once and will not be displayed again. Copy it now.'}</p>
            <Field label={`Key for "${created.name}"`}>
              <CopyField value={created.apiKey} label="Copy API key" />
            </Field>
          </>
        ) : (
          <>
            <p>{`When ${isCreate ? 'issuing' : 'editing'}, provide a JSON metadata object. This field is optional.`}</p>
            <Field label="Name" hint="Identify the consumer of this key">
              <TextInput
                value={name}
                onChange={setName}
                placeholder={isCreate ? 'my-api production' : 'existing key name'}
              />
            </Field>
            <Field label="Enabled">
              <Toggle checked={enabled} onChange={setEnabled} label="Enable this key immediately" />
            </Field>
            <Field label="Inference permissions" hint="Restricted requests allow text and local functions. List the provider IDs or slugs in allowedProviders and the resolved models in allowedModels below.">
              <Toggle label="Restrict inference" checked={restricted} disabled={!policy}
                onChange={value => updatePolicy(value ? { restrictedInference: true, allowShadowDecision: false,
                  allowedModels: policy?.allowedModels ?? [], allowedProviders: policy?.allowedProviders ?? [] } : { restrictedInference: false })} />
            </Field>
            <Field label="External classification" hint={shadowBlocked ? 'Key restrictions prevent external classification.' : 'Allows eligible text and tool definitions to be sent to TypeSafe or OpenRouter when shadow classification is configured, even for local models.'}>
              <Toggle label="Allow Jev shadow classification" checked={policy?.allowShadowDecision === true}
                disabled={!policy || (shadowBlocked && policy.allowShadowDecision !== true)}
                onChange={value => updatePolicy({ allowShadowDecision: value })} />
            </Field>
            <div className="inline-actions">
              <Button onClick={() => updatePolicy({ tracePrivacy: 'metadata-only', allowShadowDecision: false })}>Use metadata-only traces</Button>
            </div>
        {usageError && <p role="alert">{usageError}</p>}
        {usage !== null && <Panel title="Usage and budgets" eyebrow="Null cost means price or usage is unknown"><JsonBlock value={usage} /></Panel>}
        {existing?.blocked && <p role="alert">This key needs valid metadata and an Emberpath version that preserves managed fields before its policy can be edited.</p>}
        {!!existing?.managed.length && <p>Emberpath retains these read-only fields on the server — {existing.managed.join(', ')}.</p>}
        {restricted && Array.isArray(policy?.allowedModels) && policy.allowedModels.length === 0 &&
          <p role="status">An empty allowlist blocks inference and model discovery.</p>}
        <Field label="Metadata" hint='Optional JSON object e.g. {"owner":"my-api","environment":"prod"}'>
              <TextArea value={metadataText} onChange={setMetadataText} rows={7} placeholder="{}" />
            </Field>
            <Badge tone={isCreate ? 'info' : 'neutral'}>{created ? createdKeyMessage : ''}</Badge>
          </>
        )}
      </Drawer>

      <ConfirmDialog
        open={Boolean(target) && isDrawerOpen === false}
        title={target ? `Delete key "${target?.name ?? ''}"?` : 'Delete key'}
        confirmLabel="Delete"
        message={`"${target?.name ?? ''}" will be removed permanently.`}
        onConfirm={remove}
        onCancel={() => setTarget(null)}
        loading={deleting}
      />
    </>
  );
}
