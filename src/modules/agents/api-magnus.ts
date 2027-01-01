// Agent 360's reads from Magnus: who the agent is, its node and profile, and what the profile
// reports through Magnus. Only an edition with Magnus imports this file (src/editions).
import { agentIdentityResponseSchema, hermesInstallationsResponseSchema, hermesProfilesResponseSchema, nodeDetailResponseSchema } from '@contracts/magnus/browser';
import { profileInventory } from '@lib/hermes-skills';
import { magnus, segment } from '../magnus/api/client';
import { readInstallation, readResource } from '../magnus/pages/agents/ardent/api';
import { executionTaskListSchema, skillsSchema } from '../magnus/pages/agents/ardent/schemas';
import type { ConsoleRole } from '../magnus/routes';
import { sessionStore } from '../magnus/session-store';
import type { AgentSources, HermesProfile } from './api';

async function role(): Promise<ConsoleRole | null> {
  await sessionStore.load();
  const state = sessionStore.get();
  return state.status === 'ready' ? state.session.role : null;
}

async function hermesProfile(nodeId: string, profile: string, signal: AbortSignal): Promise<HermesProfile | null> {
  const [installations, profiles] = await Promise.all([
    magnus.get('/orchestra/installations', hermesInstallationsResponseSchema, { signal }),
    magnus.get('/orchestra/profiles', hermesProfilesResponseSchema, { signal }),
  ]);
  for (const installation of installations.data) {
    if (installation.nodeId !== nodeId || installation.status === 'not_installed') continue;
    const found = profiles.data.find((entry) => entry.name === profile && entry.installationId === installation.id);
    if (found) return { ...found, inventory: profileInventory(installation, found) };
  }
  return null;
}

export const magnusSources = {
  role,
  identity: (agentRef, signal) => magnus.get(`/agents/${segment(agentRef)}/identity`, agentIdentityResponseSchema, { signal }).then((answer) => answer.data),
  node: (nodeId, signal) => magnus.get(`/nodes/${segment(nodeId)}`, nodeDetailResponseSchema, { signal }).then((answer) => answer.data),
  ardentProfile: (nodeId, profile, signal) =>
    readInstallation(nodeId, signal).then((installation) => installation.profiles.find((entry) => entry.id === profile || entry.name === profile) ?? null),
  hermesProfile,
  executions: (nodeId, profile, signal) => readResource(nodeId, profile, 'tasks', executionTaskListSchema, signal).then((answer) => answer.tasks),
  profileSkills: (nodeId, profile, signal) => readResource(nodeId, profile, 'skills', skillsSchema, signal).then((answer) => answer.skills),
} satisfies Pick<AgentSources, 'role' | 'identity' | 'node' | 'ardentProfile' | 'hermesProfile' | 'executions' | 'profileSkills'>;
