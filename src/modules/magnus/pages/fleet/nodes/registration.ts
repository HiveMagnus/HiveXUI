export type NodeEndpoint = { hostname: string; port: number };

/** Hive uses the approved server origin, never a path, token or internal listener.
 * Keep the literal host so URL normalization cannot reinterpret a numeric label. */
export function hiveNodeEndpoint(raw: string): NodeEndpoint | null {
  const match = /^https:\/\/([a-z0-9.-]+)(?::([1-9]\d{0,4}))?\/?$/i.exec(raw.trim());
  if (!match?.[1]) return null;
  const hostname = match[1].toLowerCase();
  const port = Number(match[2] ?? 443);
  if (hostname.length > 253 || port > 65535 || port === 4100) return null;
  const labels = hostname.split('.');
  if (labels.some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
      /^(?:\d+|0x[0-9a-f]*)$/.test(labels.at(-1)!)) return null;
  return { hostname, port };
}

export function independentNodeEndpoint(raw: string, value: string): NodeEndpoint | null {
  const hostname = raw.trim();
  if (!hostname || !/^[1-9]\d{0,4}$/.test(value) || Number(value) > 65535) return null;
  return { hostname, port: Number(value) };
}
