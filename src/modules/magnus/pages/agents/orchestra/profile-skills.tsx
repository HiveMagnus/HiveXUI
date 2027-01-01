import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, Puzzle } from 'lucide-react';
import { Drawer, Field, Select } from '@ui';
import { profileInventory, skillSummary } from '@lib/hermes-skills';
import { HermesSkillList } from '../../../../../components/hermes-skills';
import { installLabel, type HermesInstallation, type HermesProfile } from './shared';

type Props = {
  installation: HermesInstallation;
  profiles?: readonly HermesProfile[];
  /** On the profiles page the surrounding card already names this profile. */
  profile?: HermesProfile;
};

export function ProfileSkills({ installation, profiles = installation.profiles ?? [], profile }: Props) {
  const [selection, setSelection] = useState<string | null>(null);
  const options = profiles.map((item) => ({ value: item.id, label: item.name }));
  const current = profiles.find((item) => item.id === selection);
  const triggers = profile ? [profile] : profiles.length ? profiles : [undefined];
  const label = installLabel(installation);

  return (
    <div className="grid min-w-0 gap-2">
      {triggers.map((item) => {
        const summary = skillSummary(profileInventory(installation, item));
        const name = item?.name ?? 'Installation';
        return (
          <button key={item?.id ?? ''} className="hermes-skills-link" type="button" aria-haspopup="dialog"
            onClick={() => setSelection(item?.id ?? '')}>
            <Puzzle aria-hidden="true" className="size-4 shrink-0 text-accent" />
            <span className="min-w-0 flex-1 text-left font-medium wrap-anywhere">{profile ? 'Skills' : name}</span>
            <span className="num text-xs text-text-muted">{summary}</span>
            <span className="sr-only">{profile ? `for ${name}` : 'skills'} on {label}</span>
            <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
          </button>
        );
      })}
      {selection !== null && (current || (!profiles.length && selection === '')) ? createPortal(
        <Drawer open title="Hermes skills" eyebrow={label} onClose={() => setSelection(null)}>
          {current ? (
            <Field label="Profile">
              <Select options={options} value={current.id} onChange={setSelection} />
            </Field>
          ) : null}
          <HermesSkillList key={selection} inventory={profileInventory(installation, current)} />
        </Drawer>,
        document.body,
      ) : null}
    </div>
  );
}
