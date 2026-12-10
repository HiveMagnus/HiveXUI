// @vitest-environment jsdom
// The lineage drawer in the Ops edition, which has no HiveMem or Emberpath pages: an attempt that
// searched project memory still renders, without the link to HiveMem's records.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, settle, stubBrowser, type Mounted } from '../../../magnus/test-dom';
import StudioModule from '../../index';
import { resetProjectStores } from '../../state/project-store';
import { conversation, PROJECT_ID, serveStudio, snapshot, task, TEAM_CONVERSATION_ID } from '../../test-fixtures';

vi.mock('@edition/routes', () => import('../../../../editions/ops/routes'));
// The worst case: HiveMem answers although the edition has no page for it. Emberpath stays out, as
// in the suite test of this drawer: provider traces have their own test.
vi.mock('../../../../lib/runtime', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../../lib/runtime')>()),
  productInstalled: (product: string) => product !== 'emberpath',
}));

beforeAll(async () => {
  const { preloadStudioAreas } = await import('../../pages');
  await preloadStudioAreas();
}, 60_000);

const TASK_ID = task().id;
const ROOT = 'hx1:studio:inst-1:request:msg_01HZX3K6Q1V8R2M4N6P8T0W001';
const SELF = `hx1:studio:inst-1:task:${TASK_ID}`;
const ARDENT_TASK = '0b6f7a52-5a4e-4a43-8f3f-1d2a3b4c5d6e';
const execution = { root: ROOT, parent: null, self: SELF, attempt: 1, inputs: [] };

const lineage = {
  task_id: TASK_ID,
  studio: { self: SELF, root: ROOT, parent: null, execution, children: [], reassigned_from: null, reassigned_to: [], handoffs: [], assignment_revision: 1, revisions: [], workflow: null },
  ardent: {
    agent_ref: 'node-1~world',
    attempts: [{
      ardent_task_id: ARDENT_TASK, ref: `hx1:ardent:node-1.world:task:${ARDENT_TASK}`, current: true, error: null,
      lineage: {
        task_id: ARDENT_TASK, children: [], continuations: [], tools: [], artifacts: [],
        project_search: { project_id: PROJECT_ID, limit: 5, returned_ids: ['mem-1', 'mem-2'] },
        model_attempts: [{ step: 1, attempt: 1, backend: 'llamacpp', request_id: 'req-1', ref: `hx1:ardent:node-1.world:attempt:${ARDENT_TASK}/1/1`, started_ms: 1 }],
      },
    }],
  },
  ardent_unavailable: null,
  emberpath: { filter: { executionRoot: ROOT } },
};

let view: Mounted | undefined;
beforeEach(() => {
  stubBrowser();
  const tasks = [task({ state: 'completed', recovery: null, execution })];
  vi.stubGlobal('fetch', serveStudio((request) => {
    if (request.path === `/projects/${PROJECT_ID}/snapshot`) return snapshot({ conversations: [conversation()], tasks });
    if (request.path.startsWith(`/conversations/${TEAM_CONVERSATION_ID}/messages?`)) return { messages: [], next_after: null };
    if (request.path === `/projects/${PROJECT_ID}/tasks?state=all&limit=100`) return { tasks };
    if (request.path === `/projects/${PROJECT_ID}/deliverables`) return { deliverables: [], imports: [] };
    if (request.path === '/agents') return { agents: [], available_count: 0, magnus: { state: 'ok', error: null } };
    if (request.path === `/tasks/${TASK_ID}/lineage`) return lineage;
    return undefined;
  }).fetch);
});
afterEach(async () => {
  await view?.unmount();
  view = undefined;
  resetProjectStores();
  vi.unstubAllGlobals();
  history.replaceState(null, '', '/');
});

describe('the lineage drawer in the Ops edition', () => {
  it('shows what project memory returned, without a link to HiveMem', async () => {
    history.replaceState({ studioOrigin: '/' }, '', `/studio/p/${PROJECT_ID}/room?lineage=${TASK_ID}`);
    view = await mount(<StudioModule />);
    for (let index = 0; index < 4; index += 1) await settle();
    const drawer = document.querySelector<HTMLElement>('.drawer')!;
    expect(drawer.textContent).toContain('Project memory returned 2 records');
    expect(drawer.textContent).toContain('mem-1');
    expect(drawer.textContent).toContain('Step 1, attempt 1 · llamacpp');
    expect(drawer.textContent).not.toContain('Open HiveMem records');
  });
});
