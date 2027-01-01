import { useState } from 'react';
import { Badge, Button, DataTable, EmptyState, TextInput, sortBy } from '@ui';
import type { HermesSkill, SkillInventory } from '@lib/hermes-skills';

const states = ['All', 'Enabled', 'Disabled'] as const;

export function HermesSkillList({ inventory }: { inventory: SkillInventory | null }) {
  const [filter, setFilter] = useState<typeof states[number]>('All');
  const [query, setQuery] = useState('');
  if (!inventory) return <EmptyState compact title="Skills not reported" message="The latest inventory has no skill list for this profile." />;
  const { skills, skipped } = inventory;
  if (!skills.length) return <EmptyState compact title={skipped ? 'Skill report could not be read' : 'No skills installed on this profile'} />;

  const enabled = skills.filter((skill) => skill.enabled).length;
  const counts = { All: skills.length, Enabled: enabled, Disabled: skills.length - enabled };
  const term = query.trim().toLowerCase();
  const visible = skills.filter((skill) =>
    (filter === 'All' || skill.enabled === (filter === 'Enabled')) &&
    [skill.slug, skill.category, skill.source].some((value) => value?.toLowerCase().includes(term)),
  ).sort((a, b) => Number(b.enabled) - Number(a.enabled) || a.slug.localeCompare(b.slug));

  return (
    <div className="grid min-w-0 gap-3">
      {skipped > 0 ? <p role="status" className="m-0 text-sm text-warning">Unreadable skill entries omitted ({skipped}).</p> : null}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Skill status">
        {states.map((state) => (
          <Button key={state} size="sm" type="button" aria-pressed={filter === state}
            variant={filter === state ? 'primary' : 'default'} onClick={() => setFilter(state)}>
            {state} <span className="num">{counts[state]}</span>
          </Button>
        ))}
      </div>
      <TextInput type="search" aria-label="Search skills" placeholder="Search skills, categories or sources" value={query} onChange={setQuery} />
      <span role="status" className="sr-only">{visible.length} matching skills</span>
      <DataTable<HermesSkill>
        label="Skills on this profile"
        rows={visible}
        rowKey={(row, index) => `${row.slug}-${index}`}
        className="max-h-[55vh]"
        tableClassName="hermes-skill-table"
        empty="No skills match these filters"
        columns={[
          { key: 'skill', header: 'Skill', sort: sortBy((skill) => skill.slug), cell: (skill) => (
            <div className="wrap-anywhere">
              <span className="font-mono">{skill.slug}</span>
              {skill.category || skill.source ? <div className="mt-1 text-xs text-text-muted">{[skill.category, skill.source].filter(Boolean).join(' · ')}</div> : null}
            </div>
          ) },
          { key: 'status', header: 'Status', headerClassName: 'w-32', sort: sortBy((skill) => Number(skill.enabled)),
            cell: (skill) => <Badge tone={skill.enabled ? 'success' : 'neutral'} dot>{skill.enabled ? 'Enabled' : 'Disabled'}</Badge> },
        ]}
      />
    </div>
  );
}
