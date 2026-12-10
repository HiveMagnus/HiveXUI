import { screen, type ScreenRoute } from '../../lib/route-table';

export const EMBERMEND = { id: 'embermend', product: 'embermend', title: 'Embermend', group: 'Embermend', icon: 'Shield', gate: { all: ['embermend'] },
  nav: [{ label: 'Recommendations', icon: 'Shield' }], component: screen(() => import('../../modules/embermend'), (module) => module.default), loading: 'Loading recommendations…' } as const satisfies ScreenRoute;
