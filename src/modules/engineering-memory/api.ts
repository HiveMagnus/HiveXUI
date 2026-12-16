import {
  EngineeringProjectsSchema,
  EngineeringReadSchema,
  EngineeringResultSchema,
  EngineeringWriteSchema,
  type EngineeringProjects,
  type EngineeringResult,
  type EngineeringWrite,
} from '@contracts/hivemem.generated';
import { HiveContractError } from '@lib/api-error';
import { memoryRequest } from '@lib/memory-api';

export type Project = EngineeringProjects['projects'][number];
export type Lesson = EngineeringResult['lessons'][number];
export type Task = EngineeringResult['tasks'][number];
export type Fact = EngineeringResult['facts'][number];
type Review = Extract<EngineeringWrite, { version: string }>;
export type Change =
  | Pick<Review, 'id' | 'action' | 'version'>
  | Pick<Extract<EngineeringWrite, { lesson: object }>, 'id' | 'action' | 'lesson'>;

export function permits(view: EngineeringResult, action: Change['action']) {
  const required =
    action === 'erase' || action === 'forget'
      ? 'admin'
      : action === 'propose' || action === 'complete' || action === 'pause'
        ? 'write'
        : 'review';
  return view.permissions.includes('read') && view.permissions.includes(required);
}

function validate(body: unknown, scope: Pick<Project, 'project' | 'workspace_id'>, repository?: string) {
  const data = EngineeringResultSchema.safeParse(body);
  if (
    !data.success ||
    data.data.workspace_id !== scope.workspace_id ||
    data.data.project !== scope.project ||
    !data.data.permissions.includes('read') ||
    (repository !== undefined && data.data.repository !== repository)
  ) {
    throw new HiveContractError('HiveMem could not confirm this project.', repository !== undefined);
  }
  return data.data;
}

export const api = {
  async projects() {
    return EngineeringProjectsSchema.parse(await memoryRequest('/engineering/projects')).projects;
  },
  async inspect({ project, workspace_id }: Project) {
    const body = EngineeringReadSchema.parse({
      project,
      workspace_id,
      view: 'inspect',
      destination: 'local',
    });
    return validate(await memoryRequest('/engineering/read', 'POST', body), body);
  },
  async save(view: EngineeringResult, change: Change) {
    const { project, workspace_id, sequence, repository } = view;
    if (!permits(view, change.action) || view.expires <= Date.now()) throw new Error('Permission expired');
    const body = EngineeringWriteSchema.parse({
      ...change,
      project,
      workspace_id,
      destination: 'local',
      repository,
      expected: sequence,
      operation: crypto.randomUUID(),
    });
    const ack = validate(await memoryRequest('/engineering/write', 'POST', body), view, repository);
    // A fresh operation commits one revision. A replay can observe intervening commits.
    const advanced =
      ack.outcome === 'ok' ? ack.sequence === sequence + 1 : ack.outcome === 'replay' && ack.sequence > sequence;
    if (!advanced || ack.facts.length || ack.tasks.length || ack.lessons.length || ack.choices !== undefined) {
      throw new HiveContractError('No revision was confirmed.', true);
    }
    return ack;
  },
};
