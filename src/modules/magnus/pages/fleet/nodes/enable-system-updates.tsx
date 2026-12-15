import { useState } from 'react';
import { RefreshCcwDot } from 'lucide-react';
import type { systemUpdateInventoryItemSchema } from '@contracts/magnus/browser';
import { Button } from '@ui';
import type { z } from 'zod';
import { useToast } from '../../../../../components/toast';
import { errorMessage } from '../../../api/errors';
import { enableSystemUpdates, enrollmentNotice } from '../shared/system-updates';

export function EnableSystemUpdates({ node, canWrite, refresh }: {
  node: z.output<typeof systemUpdateInventoryItemSchema>;
  canWrite: boolean;
  refresh: () => Promise<void>;
}) {
  const toast = useToast();
  const [enabling, setEnabling] = useState(false);
  const [awaitingReport, setAwaitingReport] = useState(false);
  const [error, setError] = useState<string>();
  const online = node.nodeStatus === 'ONLINE';

  async function enable() {
    if (node.systemUpdateEnrollmentRequired || !canWrite || !online || enabling || awaitingReport) return;
    setEnabling(true);
    setError(undefined);
    try {
      await enableSystemUpdates(node.id);
      setAwaitingReport(true);
      toast.success(`Automatic updates enabled on ${node.name}`);
    } catch (cause) {
      setError(errorMessage(cause, 'Automatic updates could not be enabled'));
    } finally {
      await refresh();
      setEnabling(false);
    }
  }

  return (
    <li className="min-w-0">
      <div className="flex min-h-7 min-w-0 items-center justify-between gap-2">
        <span className="truncate text-sm font-medium" title={node.name}>{node.name}</span>
        {awaitingReport ? (
          <span role="status" className="shrink-0 text-xs text-success">Enabled<span className="sr-only">. Waiting for the next health report.</span></span>
        ) : !online ? (
          <span className="shrink-0 text-xs text-text-muted" title="Node must be online">Offline</span>
        ) : canWrite && node.systemUpdateEnrollmentRequired ? (
          <span className="text-xs text-text-muted">{enrollmentNotice}</span>
        ) : canWrite ? (
          <Button type="button" size="sm" variant="primary" className="shrink-0" loading={enabling} icon={<RefreshCcwDot className="size-4" />} aria-label={`${enabling ? 'Enabling auto-updates' : 'Enable auto-updates'} on ${node.name}`} onClick={() => void enable()}>
            Enable
          </Button>
        ) : null}
      </div>
      {error ? <p role="alert" className="m-0 mt-1 text-xs text-danger">{error}</p> : null}
    </li>
  );
}
