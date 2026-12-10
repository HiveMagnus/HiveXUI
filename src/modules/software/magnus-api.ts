// The Installed software page's two reads of Magnus. Only an edition with Magnus imports this file
// (src/editions).
import { nodeListResponseSchema, systemInstallationResponseSchema, type SystemInstallation as MagnusInstallation } from '@contracts/magnus/browser';
import { magnus } from '../magnus/api/client';
import type { AgentNode } from './compare';

/** The fleet is read in pages of 100; more than this many pages is not a fleet this page summarises. */
const MAX_NODE_PAGES = 20;

export const readMagnusInstallation = async (signal?: AbortSignal): Promise<MagnusInstallation> =>
  (await magnus.get('/system/installation', systemInstallationResponseSchema, { signal })).data;

export async function readAgentNodes(signal?: AbortSignal): Promise<AgentNode[]> {
  const nodes: AgentNode[] = [];
  for (let page = 1; page <= MAX_NODE_PAGES; page++) {
    const answer = await magnus.get('/nodes', nodeListResponseSchema, { query: { page, pageSize: 100 }, signal });
    for (const node of answer.data) nodes.push({ name: node.name, version: node.agent?.version ?? null });
    if (!answer.meta.hasMore) break;
  }
  return nodes;
}
