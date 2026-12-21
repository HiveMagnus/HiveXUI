import { listAllNodes } from '../pages/fleet/nodes/nodes-api';
import { useMagnusResource } from '../api/use-resource';

/** A select of the fleet's nodes, for forms. Nodes that are not ONLINE can be seen, not chosen. */
export function NodeSelector({ value, onChange, label = 'Node', placeholder = 'Select a node…', disabled = false }: { value: string; onChange: (value: string, name: string) => void; label?: string; placeholder?: string; disabled?: boolean }) {
  const { data, loading, error } = useMagnusResource(listAllNodes);
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value, data?.nodes.find((node) => node.id === event.target.value)?.name ?? '')} disabled={disabled || loading}>
        <option value="">{loading ? 'Loading nodes…' : placeholder}</option>
        {(data?.nodes ?? []).map((node) => (
          <option key={node.id} value={node.id} disabled={node.status !== 'ONLINE'}>
            {node.name} — {node.hostname} ({node.status})
          </option>
        ))}
      </select>
      {error ? <span role="alert">Nodes could not be loaded.</span> : null}
      {data && data.nodes.length < data.total ? <span role="status">Showing {data.nodes.length} of {data.total} nodes.</span> : null}
    </label>
  );
}
