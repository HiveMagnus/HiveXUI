import { enableSystemUpdatesResponseSchema } from '@contracts/magnus/browser';
import { magnus, segment } from '../../../api/client';

export const enrollmentNotice = 'Automatic updates require full Magnus node enrollment. Review the additional permissions before enrolling.';

export async function enableSystemUpdates(nodeId: string): Promise<void> {
  const { data } = await magnus.post(`/nodes/${segment(nodeId)}/system-updates/enable`, enableSystemUpdatesResponseSchema, { timeoutMs: 22 * 60_000 });
  if (data.automaticUpdates !== 'enabled') throw new Error('The node still reports an incomplete automatic update policy.');
}
