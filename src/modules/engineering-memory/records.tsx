import { useState } from 'react';
import type { EngineeringResult } from '@contracts/hivemem.generated';
import { Badge, Button, EmptyState, Field, Panel, Select } from '@ui';
import { permits, type Change, type Fact, type Lesson, type Task } from './api';

export interface Decision {
  label: string;
  message: string;
  tone: 'primary' | 'warning' | 'danger';
  change: Change;
}
type Actions = { view: EngineeringResult; onDecision: (decision: Decision) => void };
const phrase = (value: string) => value.replace(/[-_]/g, ' ');
const when = (date: number) => new Date(date).toLocaleString();

function Evidence({ source }: { source: Fact['source'] }) {
  return (
    <div className="eng-evidence">
      <span className="eyebrow">{source.kind}</span>
      <strong>
        {source.locator} · line {source.line}
      </strong>
      <details>
        <summary>Commit {source.revision.slice(0, 10)}</summary>
        <p>
          Commit <code>{source.revision}</code>
        </p>
        <p>
          Source digest <code>{source.digest}</code>
        </p>
      </details>
    </div>
  );
}

function LessonReview({ entry, view, onDecision }: Actions & { entry: Lesson }) {
  const { lesson, status, id, version } = entry;
  const [fix, setFix] = useState(''),
    [newId, setNewId] = useState('');
  const applicable = view.facts.filter(
    (f) => f.source.digest === lesson.applies && !view.facts.some((v) => v.previous === f.id),
  );
  const stale = view.revision !== lesson.source.revision || !applicable.length;
  const active = status === 'approved',
    pending = status === 'pending';
  const choices = view.choices ?? [];
  const ids = choices.filter(
    (i) => !view.tasks.some((t) => t.id === i) && !view.lessons.some((l) => l.id === i),
  );
  const options = (items: string[]) => [
    { label: 'Choose an approved identifier', value: '' },
    ...items.map((v) => ({ value: v, label: v })),
  ];
  const correct =
    lesson.kind === 'convention' &&
    !stale &&
    choices.length > 0 &&
    ((pending && permits(view, 'amend')) || (active && permits(view, 'propose')));
  const action = (
    op: 'approve' | 'reject' | 'withdraw' | 'erase',
    label: string,
    message: string,
    tone: Decision['tone'],
  ) =>
    permits(view, op) && (
      <Button
        variant={tone === 'primary' ? 'primary' : tone === 'danger' ? 'danger' : 'default'}
        disabled={op === 'approve' && stale}
        onClick={() => onDecision({ label, message, tone, change: { action: op, id, version } })}
      >
        {label}
      </Button>
    );
  return (
    <Panel
      title={phrase(lesson.symptom)}
      eyebrow={lesson.kind + ' · ' + id}
      actions={<Badge tone={pending ? 'warning' : active ? 'success' : 'neutral'}>{status}</Badge>}
    >
      <dl className="eng-fields">
        <dt>Cause</dt>
        <dd>{phrase(lesson.cause)}</dd>
        <dt>{lesson.kind === 'repair' ? 'Repair' : 'Convention'}</dt>
        <dd>{phrase(lesson.fix)}</dd>
        <dt>Environment</dt>
        <dd>{phrase(lesson.environment)}</dd>
        <dt>Do not apply for</dt>
        <dd>{phrase(lesson.counterexample)}</dd>
        {lesson.supersedes && (
          <>
            <dt>Replaces</dt>
            <dd>{lesson.supersedes}</dd>
          </>
        )}
        <dt>Last updated</dt>
        <dd>{when(entry.updated)}</dd>
        <dt>Expires</dt>
        <dd>{when(entry.expires)}</dd>
      </dl>
      <Evidence source={lesson.source} />
      {stale ? (
        <p role="status" className="eng-warning">
          Stale evidence. The indexed project no longer matches the source. Refresh the index from the local
          adapter.
        </p>
      ) : (
        <p>
          Evidence matched {applicable.map((f) => f.source.locator + ' line ' + f.source.line).join(', ')} in
          the indexed project.
        </p>
      )}
      <details>
        <summary>Review identifiers</summary>
        <p>
          Reviewed revision <code>{version}</code>
        </p>
        <p>
          Applies to <code>{lesson.applies}</code>
        </p>
        {lesson.proof && (
          <p>
            Regression proof <code>{lesson.proof}</code>
          </p>
        )}
      </details>
      {lesson.kind === 'repair' && (active || pending) && (
        <p className="muted-line">
          A repair correction needs new regression evidence from the local adapter.
        </p>
      )}
      {correct && (
        <details>
          <summary>{active ? 'Propose a correction' : 'Correct pending lesson'}</summary>
          <p>
            Only approved project identifiers can be used.{' '}
            {active
              ? 'The existing lesson remains in effect until a reviewer approves the replacement.'
              : 'The corrected lesson stays pending.'}
          </p>
          {active && (
            <Field label="New lesson ID">
              <Select value={newId} options={options(ids)} onChange={setNewId} />
            </Field>
          )}
          <Field label="Corrected convention">
            <Select
              value={fix}
              options={options(choices.filter((v) => v !== lesson.fix))}
              onChange={setFix}
            />
          </Field>
          <Button
            disabled={!fix || (active && !newId)}
            onClick={() =>
              onDecision({
                label: active ? 'Submit correction' : 'Save correction',
                message: active
                  ? 'Create ' + newId + ' to replace ' + id + ' with ' + fix + ' after owner review?'
                  : 'Change ' + id + ' to ' + fix + ' and keep it pending?',
                tone: 'primary',
                change: {
                  action: active ? 'propose' : 'amend',
                  id: active ? newId : id,
                  lesson: { ...lesson, fix, ...(active ? { supersedes: id } : {}) },
                },
              })
            }
          >
            {active ? 'Submit correction' : 'Save correction'}
          </Button>
        </details>
      )}
      <div className="inline-actions">
        {pending &&
          action(
            'approve',
            'Approve lesson',
            'Allow ' +
              id +
              ' to guide future work when its evidence applies.' +
              (lesson.supersedes ? ' This supersedes ' + lesson.supersedes + '.' : ''),
            'primary',
          )}
        {pending &&
          action(
            'reject',
            'Reject lesson',
            'Keep ' + id + ' out of recall and close this proposal.',
            'warning',
          )}
        {active &&
          action(
            'withdraw',
            'Withdraw lesson',
            'Remove ' + id + ' from future recall. Its review record will remain available.',
            'warning',
          )}
        {action(
          'erase',
          'Erase lesson',
          'Permanently remove ' + id + ' and retire its identifier. This cannot be undone.',
          'danger',
        )}
      </div>
    </Panel>
  );
}

function Checkpoint({ entry, view, onDecision }: Actions & { entry: Task }) {
  const { task, status, id, version } = entry;
  const drift = task.state.detached || task.state.head !== view.revision;
  const fields = [
    ['Verified', task.completed],
    ['Attempted', task.attempted],
    ['Failed', task.failed],
    ['Unverified', task.unverified],
    ['Open questions', task.open],
    ['Blockers', task.blockers],
    ['Approvals needed', task.approvals],
    ['Changed paths', task.state.changed],
  ] as const;
  return (
    <Panel title={phrase(task.objective)} eyebrow={'Checkpoint · ' + id} actions={<Badge>{status}</Badge>}>
      {drift && (
        <p className="eng-warning">
          Worktree verification needed. This checkpoint is detached or points to another revision.
        </p>
      )}
      <dl className="eng-fields">
        {fields.map(([label, items]) =>
          items.length ? (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{items.map(phrase).join(', ')}</dd>
            </div>
          ) : null,
        )}
        <dt>Saved next step</dt>
        <dd>{phrase(task.next)}</dd>
        <dt>Expires</dt>
        <dd>{when(entry.expires)}</dd>
      </dl>
      <details>
        <summary>Worktree evidence</summary>
        {(['head', 'base', 'tree', 'branch', 'dirty'] as const).map((k) => (
          <p key={k}>
            {k} <code>{task.state[k]}</code>
          </p>
        ))}
        {task.proof && (
          <p>
            Verification digest <code>{task.proof}</code>
          </p>
        )}
      </details>
      {status !== 'complete' && (
        <p>
          Verify the worktree with the configured local adapter before resuming.{' '}
          <code>node cli.mjs resume --task {id}</code>
        </p>
      )}
      <div className="inline-actions">
        {status === 'open' && permits(view, 'pause') && (
          <Button
            onClick={() =>
              onDecision({
                label: 'Pause task',
                tone: 'warning',
                message: 'Pause ' + id + ' to prevent automatic resume.',
                change: { action: 'pause', id, version },
              })
            }
          >
            Pause task
          </Button>
        )}
        {permits(view, 'forget') && (
          <Button
            variant="danger"
            onClick={() =>
              onDecision({
                label: 'Forget task',
                tone: 'danger',
                message:
                  'Permanently remove the checkpoint for ' + id + '. Local worktree files will be unchanged.',
                change: { action: 'forget', id, version },
              })
            }
          >
            Forget task
          </Button>
        )}
      </div>
    </Panel>
  );
}

export function Records({ view, onDecision }: Actions) {
  const [selected, setSelected] = useState('');
  const lesson = (entry: Lesson) => ({
    key: 'lesson-' + entry.id,
    id: entry.id,
    title: phrase(entry.lesson.symptom),
    meta: entry.status,
    detail: <LessonReview entry={entry} view={view} onDecision={onDecision} />,
  });
  const rows = [
    { label: 'Awaiting review', items: view.lessons.filter((x) => x.status === 'pending').map(lesson) },
    {
      label: 'Task checkpoints',
      items: view.tasks.map((entry) => ({
        key: 'task-' + entry.id,
        id: entry.id,
        title: phrase(entry.task.objective),
        meta: entry.status,
        detail: <Checkpoint entry={entry} view={view} onDecision={onDecision} />,
      })),
    },
    { label: 'Lesson history', items: view.lessons.filter((x) => x.status !== 'pending').map(lesson) },
    {
      label: 'Repository evidence',
      items: view.facts.map((f) => {
        const was = view.facts.find((x) => x.previous === f.id);
        return {
          key: 'fact-' + f.id,
          id: f.id,
          title: phrase(f.subject),
          meta: was ? 'superseded' : phrase(f.relation),
          detail: (
            <Panel title={phrase(f.subject)} eyebrow={'Evidence · ' + f.id}>
              <p>
                <strong>{phrase(f.subject)}</strong>{' '}
                {f.relation === 'convention' ? 'uses' : phrase(f.relation)} <strong>{phrase(f.value)}</strong>
              </p>
              {f.reason && <p>Recorded reason — {phrase(f.reason)}</p>}
              {f.previous && (
                <p>
                  Replaces <code>{f.previous}</code>
                </p>
              )}
              {was && (
                <p className="eng-warning">
                  Superseded by <code>{was.id}</code>
                </p>
              )}
              <Evidence source={f.source} />
            </Panel>
          ),
        };
      }),
    },
  ];
  const all = rows.flatMap((r) => r.items);
  const current = all.find((x) => x.key === selected) ?? all[0];
  return (
    <>
      {view.classification === 'private' && <p role="status">Private project · Local access only</p>}
      <details>
        <summary>Repository {view.repository.slice(0, 12)}</summary>
        <p>
          Repository digest <code>{view.repository}</code>
        </p>
        {view.revision && (
          <p>
            Indexed commit <code>{view.revision}</code>
          </p>
        )}
        {view.indexed_at && <p>Last indexed {when(view.indexed_at)}</p>}
      </details>
      {view.omissions.length > 0 && (
        <p role="status" className="eng-warning">
          Check the indexed sources before reuse. HiveMem reported {view.omissions.map(phrase).join(', ')}.
        </p>
      )}
      {!current ? (
        <EmptyState
          framed
          title="No records available"
          message="Use the local adapter to refresh a granted project."
        />
      ) : (
        <div className="eng-layout">
          <Panel title="Project records" padding="sm">
            {rows.map((r) =>
              r.items.length ? (
                <div className="eng-list" key={r.label}>
                  <h4 className="eyebrow">{r.label}</h4>
                  {r.items.map((item) => (
                    <button
                      className="eng-record"
                      type="button"
                      key={item.key}
                      aria-pressed={current.key === item.key}
                      aria-controls="eng-inspector"
                      onClick={() => setSelected(item.key)}
                    >
                      <span>
                        {item.title}
                        <code>{item.id}</code>
                      </span>
                      <Badge>{item.meta}</Badge>
                    </button>
                  ))}
                </div>
              ) : null,
            )}
          </Panel>
          <div className="eng-inspector" id="eng-inspector" key={current.key}>
            {current.detail}
          </div>
        </div>
      )}
    </>
  );
}
