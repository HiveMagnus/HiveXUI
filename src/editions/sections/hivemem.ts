import { screen, type ProductGate, type ScreenRoute } from '../../lib/route-table';

const HIVEMEM_GATE: ProductGate = { all: ['hivemem'] };

export const HIVEMEM = [
  { id: 'memories', product: 'hivemem', title: 'Memories', group: 'HiveMem', icon: 'Brain', gate: HIVEMEM_GATE,
    component: screen(() => import('../../pages/memory-dashboard'), (module) => module.MemoriesScreen) },
  { id: 'workspaces', product: 'hivemem', title: 'Workspaces', group: 'HiveMem', icon: 'Library', gate: HIVEMEM_GATE,
    component: screen(() => import('../../modules/workspaces'), (module) => module.WorkspacesScreen) },
  { id: 'engineering-memory', product: 'hivemem', title: 'Engineering memory', group: 'HiveMem', icon: 'Workflow', gate: HIVEMEM_GATE,
    component: screen(() => import('../../modules/engineering-memory'), (module) => module.EngineeringMemoryScreen) },
] as const satisfies readonly ScreenRoute[];
