import { useState, type ReactNode } from 'react';
import { z } from 'zod';
import { Activity, CheckCircle2, Clock, Loader2, Terminal, XCircle } from 'lucide-react';
import { quickCommandResponseSchema } from '@contracts/magnus/browser';
import { Button, Drawer } from '@ui';
import { magnus, segment } from '../../../api/client';
import { errorMessage } from '../../../api/errors';
import { FxPanel, PageItem } from '../../../effects';

interface QuickCommand {
  id: string;
  label: string;
  command: string;
  args: string[];
  icon: ReactNode;
  timeoutSeconds: number;
}
/**
 * The finite read-only checks Magnus reviews and runs from a button (its completion registry), each
 * with the exact arguments and timeout the server matches. It refuses every other quick command, so
 * only these are offered: upgrades, restarts and reboots have their own pages or the terminal.
 */
export const QUICK_COMMANDS: readonly QuickCommand[] = [
  { id: 'uptime', label: 'Uptime and load', command: '/usr/bin/uptime', args: [], icon: <Clock className="size-4" />, timeoutSeconds: 60 },
  { id: 'magnus-status', label: 'Magnus agent status', command: 'systemctl', args: ['status', 'magnus-agent', '--no-pager'], icon: <Activity className="size-4" />, timeoutSeconds: 15 },
];

type CommandResult = z.output<typeof quickCommandResponseSchema>['data'];

/** Read-only checks with their output. A free command line is the terminal, which has its own gateway. */
export function QuickCommandBar({ nodeId, nodeStatus }: { nodeId: string; nodeStatus: string }) {
  const [active, setActive] = useState<QuickCommand | null>(null);
  const [open, setOpen] = useState(false);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<CommandResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const disabled = nodeStatus !== 'ONLINE';

  async function run(command: QuickCommand) {
    setActive(command);
    setResult(null);
    setError(null);
    setRunning(true);
    setOpen(true);
    try {
      const answer = await magnus.post(`/quick-command/${segment(nodeId)}/exec`, quickCommandResponseSchema, {
        body: { command: command.command, args: command.args, timeoutSeconds: command.timeoutSeconds },
        timeoutMs: (command.timeoutSeconds + 10) * 1000,
      });
      setResult(answer.data);
    } catch (caught) {
      setError(errorMessage(caught, 'Command execution failed'));
    } finally {
      setRunning(false);
    }
  }
  return (
    <>
      <PageItem>
        <FxPanel padding="sm" aria-label="Quick checks">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-2 flex items-center gap-2 text-sm font-semibold text-text-muted"><Terminal aria-hidden="true" className="size-4" />Quick checks</span>
            {QUICK_COMMANDS.map((command) => (
              <Button
                key={command.id}
                size="sm"
                icon={command.icon}
                disabled={disabled}
                onClick={() => void run(command)}
              >
                {command.label}
              </Button>
            ))}
            {disabled ? <span className="text-sm text-text-muted">This host is {nodeStatus.toLowerCase()}. These checks run once it reports as online again.</span> : null}
          </div>
        </FxPanel>
      </PageItem>
      <Drawer open={open} title={active?.label ?? 'Command'} {...(active ? { eyebrow: `${active.command} ${active.args.join(' ')}` } : {})} onClose={() => setOpen(false)}>
        <div className="grid gap-4">
          <div role="status" className="flex items-center gap-2 text-sm">
            {running ? (
              <><Loader2 aria-hidden="true" className="size-4 animate-spin text-accent" /><span className="text-accent">Executing on the node…</span></>
            ) : error ? (
              <><XCircle aria-hidden="true" className="size-4 text-danger" /><span className="text-danger">Error</span></>
            ) : result ? (
              <>
                {result.exitCode === 0 ? <CheckCircle2 aria-hidden="true" className="size-4 text-success" /> : <XCircle aria-hidden="true" className="size-4 text-danger" />}
                <span className={result.exitCode === 0 ? 'text-success' : 'text-danger'}>Exit code: {result.exitCode}</span>
                <span className="num ml-auto flex items-center gap-1 text-text-muted"><Clock aria-hidden="true" className="size-3" />{(result.durationMs / 1000).toFixed(2)}s</span>
              </>
            ) : null}
          </div>
          {error ? <p className="m-0 rounded-control border border-danger bg-danger-soft p-3 text-sm text-danger">{error}</p> : null}
          {result ? (
            <>
              {result.stdout ? <Output label="stdout" text={result.stdout} className="max-h-80 text-success" /> : null}
              {result.stderr ? <Output label="stderr" text={result.stderr} className="max-h-40 border-danger text-danger" /> : null}
              {!result.stdout && !result.stderr ? <p className="m-0 text-sm text-text-muted">No output captured</p> : null}
              {result.truncated ? <p className="m-0 text-sm text-warning">Output was truncated (exceeded 1MB)</p> : null}
            </>
          ) : null}
        </div>
      </Drawer>
    </>
  );
}

function Output({ label, text, className }: { label: string; text: string; className: string }) {
  return (
    <div>
      <p className="m-0 mb-1 text-xs font-semibold text-text-muted">{label}</p>
      <pre className={`m-0 overflow-auto rounded-control border border-border bg-surface-sunken p-3 font-mono text-sm whitespace-pre-wrap ${className}`}>{text}</pre>
    </div>
  );
}
