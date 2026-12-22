import { useEffect, useRef, useState } from 'react';
import {
  AgentMemoryPageSchema, MemoryCapabilitiesSchema, MemoryComparisonRequestSchema, MemoryComparisonSchema,
  MemoryCriticRequestSchema, MemoryCriticReviewSchema, MemoryDetailSchema, MemoryMediaInferenceRequestSchema,
  MemoryMediaInferenceSchema, MemoryMediaReferenceRequestSchema, MemoryMediaReferenceSchema, MemoryOperationsSchema,
  MemoryOptionsSchema, MemoryProvidersSchema, MemoryRecordSchema,
  type MemoryCapabilities, type MemoryComparison, type MemoryCriticReview, type MemoryDetail, type MemoryMediaInference,
  type MemoryMediaReference, type MemoryOperations, type MemoryProfile, type MemoryProviders, type MemoryRecord,
} from '@contracts/hivemem.generated';
import { memoryRequest } from '@lib/memory-api';
import { memoryCan } from '@lib/memory-access';
import { describeApiError } from '@lib/api-error';
import { Button, Field, JsonBlock, Panel, Select, TextArea, TextInput, Toggle } from '@ui';

const segment = (value: string) => {
  if (!value || value === '.' || value === '..') throw Error('Select a record.');
  return encodeURIComponent(value);
};

type Run = (task: () => Promise<void>) => void;
type Props = { profile: MemoryProfile; workspace: string };
type Controls = Props & { run: Run; busy: boolean; capabilities: MemoryCapabilities };

function Review({ profile, workspace, busy, run, capabilities }: Controls) {
  const [id, setId] = useState('');
  const [agents, setAgents] = useState<{ value: string; label: string }[]>([]);
  const [agent, setAgent] = useState('');
  const [records, setRecords] = useState<MemoryRecord[]>([]);
  const [memory, setMemory] = useState<MemoryRecord>();
  const [detail, setDetail] = useState<MemoryDetail>();
  const [review, setReview] = useState<MemoryCriticReview>();
  const [offset, setOffset] = useState(0);
  const [total, setTotal] = useState(0);
  const canSuggest = capabilities.critic === 'review-v1' && memoryCan(profile, 'memories:write');
  function clear(value = '') {
    setId(value);
    setReview(undefined);
    setMemory(undefined);
    setDetail(undefined);
  }
  async function loadAgents() {
    const options = MemoryOptionsSchema.parse(await memoryRequest('/memory-options'));
    if (options.current_agent_id !== profile.agent_id) throw Error('Memory account changed. Reload this page.');
    setAgents(options.agents.map(item => ({ value: item.agent_id, label: item.display_name || item.agent_id })));
    setAgent(options.current_agent_id);
    setRecords([]);
    setTotal(0);
  }
  async function page(start: number) {
    const query = new URLSearchParams({ workspace_id: workspace, offset: String(start), limit: '10' });
    const result = AgentMemoryPageSchema.parse(await memoryRequest('/agents/' + segment(agent) + '/memories?' + query));
    if (result.agent_id !== agent || result.results.some(row => row.workspace_id !== workspace)) throw Error('Unexpected workspace or agent.');
    setRecords(result.results);
    setOffset(start);
    setTotal(result.total);
  }
  async function inspect(value: string) {
    clear(value);
    const record = MemoryRecordSchema.parse(await memoryRequest('/memories/' + segment(value)));
    if (record.workspace_id !== workspace || record.id !== value) throw Error('Choose a memory in this workspace.');
    setMemory(record);
  }
  async function evidence() {
    const result = MemoryDetailSchema.parse(await memoryRequest('/memories/' + segment(id) + '/detail'));
    if (result.memory.id !== id || result.memory.workspace_id !== workspace) throw Error('Unexpected evidence.');
    setDetail(result);
  }
  async function requestReview(decision?: 'approve' | 'reject') {
    const body = MemoryCriticRequestSchema.parse(decision ? { review_id: review?.review_id, decision } : { memory_id: id });
    const result = MemoryCriticReviewSchema.parse(await memoryRequest('/memories/critic/review', 'POST', body));
    if (result.memory_id !== id || result.workspace_id !== workspace ||
      (decision && (result.review_id !== review?.review_id || result.status !== (decision === 'approve' ? 'approved' : 'rejected'))))
      throw Error('Review could not be confirmed.');
    setReview(result);
  }
  return <Panel title="Review a memory">
    {memoryCan(profile, 'agents:read') && <div className="inline-actions">
      <Button disabled={busy} onClick={() => run(loadAgents)}>Find by agent</Button>
      {agents.length > 0 && <>
        <Field label="Memory owner"><Select disabled={busy} value={agent} options={agents}
          onChange={value => { setAgent(value); setRecords([]); setTotal(0); clear(); }} /></Field>
        <Button disabled={busy || !agent} onClick={() => run(() => page(0))}>List memories</Button>
      </>}
    </div>}
    {records.map(row => <button type="button" className="stack-item stack-item--button" key={row.id} disabled={busy}
      onClick={() => run(() => inspect(row.id))}>{row.content.slice(0, 120)}</button>)}
    {total > 10 && <div className="inline-actions">
      <Button disabled={busy || !offset} onClick={() => run(() => page(offset - 10))}>Previous</Button>
      <Button disabled={busy || offset + 10 >= total} onClick={() => run(() => page(offset + 10))}>Next</Button>
    </div>}
    <Field label="Memory ID"><TextInput disabled={busy} value={id} onChange={clear} /></Field>
    <Button disabled={busy || !id.trim()} onClick={() => run(() => inspect(id.trim()))}>Inspect memory</Button>
    {memory && <>
      <p>{memory.content}</p>
      <div className="inline-actions">
        {memoryCan(profile, 'queue:read') && <Button disabled={busy} onClick={() => run(evidence)}>Show evidence and jobs</Button>}
        {canSuggest && <Button disabled={busy} onClick={() => run(() => requestReview())}>Request suggestions</Button>}
      </div>
    </>}
    {detail && <JsonBlock value={detail} />}
    {review && <>
      <p role="status">Review {review.status} · Evidence {review.evidence_sha256.slice(0, 12)}</p>
      {review.suggestions.length ? <ul>{review.suggestions.map(item => <li key={item}>{item}</li>)}</ul> : <p>No changes suggested.</p>}
      <p>Recording a decision leaves the original memory unchanged.</p>
      {review.status === 'pending' && profile.scopes.includes('memories:review') &&
        <div className="inline-actions">
          <Button disabled={busy} onClick={() => run(() => requestReview('approve'))}>Approve suggestions</Button>
          <Button disabled={busy} onClick={() => run(() => requestReview('reject'))}>Reject suggestions</Button>
        </div>}
    </>}
  </Panel>;
}

type ProviderControls = Controls & { catalog: MemoryProviders };
function Compare({ catalog, busy, run }: ProviderControls) {
  const [selected, setSelected] = useState<string[]>([]);
  const [prompt, setPrompt] = useState('');
  const [consent, setConsent] = useState(false);
  const [comparison, setComparison] = useState<MemoryComparison>();
  function reset() { setConsent(false); setComparison(undefined); }
  async function compare() {
    const body = MemoryComparisonRequestSchema.parse({ providers: selected, prompt, consent });
    reset();
    const result = MemoryComparisonSchema.parse(await memoryRequest('/reasoning/providers/compare', 'POST', body));
    if (result.results.length !== selected.length || result.results.some((row, i) => row.provider !== selected[i]))
      throw Error('Could not confirm the selected providers.');
    setComparison(result);
  }
  return <Panel title="Compare providers">
    <p>Select two to four providers. They share a limit of {catalog.max_output_tokens} output tokens.</p>
    {catalog.providers.map(name => <Toggle key={name} checked={selected.includes(name)} label={name}
      disabled={busy || (!selected.includes(name) && selected.length >= 4)}
      onChange={enabled => { reset(); setSelected(enabled ? [...selected, name] : selected.filter(id => id !== name)); }} />)}
    <Field label="Comparison prompt"><TextArea disabled={busy} rows={4} maxLength={4096} value={prompt}
      onChange={value => { reset(); setPrompt(value); }} /></Field>
    <Toggle label="Send this prompt to the selected providers through Emberpath" disabled={busy} checked={consent} onChange={setConsent} />
    <Button disabled={busy || !consent || !prompt.trim() || selected.length < 2} onClick={() => run(compare)}>Compare responses</Button>
    {comparison?.results.map(row => <div className="stack-item" key={row.provider}>
      <strong>{row.provider}</strong>
      {row.status === 'failed' ? <p>Provider unavailable</p> : <><p>{row.text}</p>{row.usage && <small>{row.usage.total_tokens} tokens</small>}</>}
    </div>)}
  </Panel>;
}

const encode = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
  reader.onerror = () => reject(Error('Unable to read the image.'));
  reader.readAsDataURL(file);
});

function Media({ workspace, profile, provider, busy, run }: Controls & { provider: string | undefined }) {
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const [file, setFile] = useState<File>();
  const [consent, setConsent] = useState(false);
  const [lookup, setLookup] = useState('');
  const [reference, setReference] = useState<Pick<MemoryMediaReference, 'reference_id' | 'media_type' | 'workspace_id'>>();
  const [description, setDescription] = useState<MemoryMediaInference>();
  const [removing, setRemoving] = useState(false);
  const [generation, setGeneration] = useState(0);
  const valid = file && file.size > 0 && file.size <= 512 * 1024 && ['image/png', 'image/jpeg'].includes(file.type);
  const requestedId = MemoryMediaInferenceSchema.shape.reference_id.safeParse(lookup.trim());
  async function reopen() {
    const id = reference?.reference_id ?? requestedId.data;
    if (!id) return;
    const saved = MemoryMediaInferenceSchema.parse(await memoryRequest('/memories/multimodal/' + segment(id)));
    if (saved.reference_id !== id || saved.workspace_id !== workspace || (reference && reference.media_type !== saved.media_type))
      throw Error('Could not confirm the saved image description.');
    if (!active.current) return;
    setReference(saved); setDescription(saved); setConsent(false); setRemoving(false);
  }
  async function describe() {
    if (!provider || !consent || !valid) return;
    setConsent(false);
    const data = await encode(file);
    if (!active.current) return;
    const ref = reference ?? MemoryMediaReferenceSchema.parse(await memoryRequest('/memories/multimodal', 'POST',
      MemoryMediaReferenceRequestSchema.parse({ workspace_id: workspace, media_type: file.type })));
    if (ref.workspace_id !== workspace || ref.media_type !== file.type) throw Error('Could not confirm the image reference.');
    if (!active.current) return;
    setReference(ref);
    const response = MemoryMediaInferenceSchema.parse(await memoryRequest('/memories/multimodal/infer', 'POST',
      MemoryMediaInferenceRequestSchema.parse({ reference_id: ref.reference_id, data_base64: data, consent: true })));
    if (response.reference_id !== ref.reference_id || response.workspace_id !== workspace || response.provider !== provider || response.media_type !== ref.media_type)
      throw Error('Could not confirm the image description.');
    setDescription(response);
  }
  function clear() {
    setDescription(undefined); setReference(undefined); setRemoving(false); setFile(undefined); setConsent(false);
    setLookup(''); setGeneration(value => value + 1);
  }
  async function remove() {
    if (!reference) return;
    const response = await memoryRequest('/memories/multimodal/' + segment(reference.reference_id), 'DELETE');
    if (response !== null) throw Error('Removal unconfirmed.');
    clear();
  }
  return <Panel title="Image descriptions">
    {!reference && !file && <Field label="Saved image reference">
      <TextInput disabled={busy} value={lookup} onChange={setLookup} />
    </Field>}
    {!description && (!file || reference) && <Button disabled={busy || (!reference && !requestedId.success)}
      onClick={() => run(reopen)}>Open saved description</Button>}
    {provider && !description && !lookup && <>
      <Field label="PNG or JPEG up to 512 KiB"><input key={generation} type="file" accept="image/png,image/jpeg"
        disabled={busy || !!reference} onChange={e => { setConsent(false); setFile(e.target.files?.[0]); }} /></Field>
      {file && !valid && <p role="alert">Choose a nonempty PNG or JPEG up to 512 KiB.</p>}
      <Toggle label={'Send this image to ' + provider + ' through Emberpath and save the description'}
        disabled={busy || !valid} checked={consent} onChange={setConsent} />
      <Button disabled={busy || !valid || !consent} onClick={() => run(describe)}>Describe image</Button>
    </>}
    {reference && <>
      <p>Reference <code>{reference.reference_id}</code></p>
      {description && <><p>{description.text}</p><small>{description.provider} · {description.created_at}</small></>}
      {!removing && <Button disabled={busy} onClick={clear}>Close reference</Button>}
      {memoryCan(profile, 'memories:write') && <>
        {removing && <p>This will delete the reference and its saved description.</p>}
        <Button disabled={busy} variant="danger" onClick={() => removing ? run(remove) : setRemoving(true)}>
          {removing ? 'Confirm removal' : 'Remove reference'}</Button>
        {removing && <Button disabled={busy} onClick={() => setRemoving(false)}>Cancel</Button>}
      </>}
    </>}
  </Panel>;
}

export function MemoryReview({ profile, workspace }: Props) {
  const [capabilities, setCapabilities] = useState<MemoryCapabilities>();
  const [operations, setOperations] = useState<MemoryOperations>();
  const [catalog, setCatalog] = useState<MemoryProviders>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const canWrite = memoryCan(profile, 'memories:write');
  const canCompare = canWrite && profile.scopes.includes('inference:compare');
  const canDescribe = canWrite && profile.scopes.includes('inference:media');
  useEffect(() => {
    let active = true;
    async function load() {
      const caps = MemoryCapabilitiesSchema.parse(await memoryRequest('/capabilities'));
      if (!active) return;
      setCapabilities(caps);
      const limits = MemoryOperationsSchema.parse(await memoryRequest('/capabilities/operations'));
      if (!active) return;
      setOperations(limits);
      if ((canCompare && caps.provider_comparison === 'emberpath-v1') || (canDescribe && caps.multimodal === 'inference-v1')) {
        const providers = MemoryProvidersSchema.parse(await memoryRequest('/reasoning/providers'));
        if (active) setCatalog(providers);
      }
    }
    void load().catch(reason => { if (active) setError(describeApiError(reason, 'Could not load memory capabilities.')); });
    return () => { active = false; };
  }, [canCompare, canDescribe]);
  const run: Run = async task => {
    if (lock.current) return;
    lock.current = true;
    setError('');
    setBusy(true);
    try { await task(); }
    catch (reason) { setError(describeApiError(reason, 'Request could not be confirmed. Refresh before retrying.')); }
    finally { lock.current = false; setBusy(false); }
  };
  const controls = { profile, workspace, run, busy, capabilities: capabilities ?? {} };
  return <>
    {error && <p role="alert">{error}</p>}
    {capabilities && <Review {...controls} />}
    {canCompare && capabilities?.provider_comparison === 'emberpath-v1' && catalog && catalog.providers.length >= 2 &&
      <Compare {...controls} catalog={catalog} />}
    {memoryCan(profile, 'memories:read') && operations?.operations.some(item => item.id === 'media' && item.state !== 'unavailable') &&
      <Media {...controls} provider={canDescribe && capabilities?.multimodal === 'inference-v1' ? catalog?.media_provider ?? undefined : undefined} />}
    {operations && <Panel title="Operation availability">
      {operations.operations.map(item => <details key={item.id}>
        <summary>{item.id} · {item.state}</summary><p>{item.effect}</p>
      </details>)}
    </Panel>}
  </>;
}
