import { z } from 'zod';
import type { hermesInstallationSchema, hermesProfileSchema } from '@contracts/magnus/browser';

type Installation = Pick<z.output<typeof hermesInstallationSchema>, 'id' | 'rawStatus'>;
type Profile = Pick<z.output<typeof hermesProfileSchema>, 'installationId' | 'name' | 'isDefault'>;

const skillSchema = z.object({
  slug: z.string().trim().min(1),
  enabled: z.boolean(),
  category: z.string().nullish(),
  source: z.string().nullish(),
});
export type HermesSkill = z.output<typeof skillSchema>;
export type SkillInventory = { skills: HermesSkill[]; skipped: number };

const reportedProfile = z.object({ name: z.string(), metadata: z.object({ skills: z.unknown() }) });

/** Use the current observation. Stored profile metadata can predate the latest heartbeat. */
export function profileInventory(installation: Installation, profile?: Profile): SkillInventory | null {
  if (profile && profile.installationId !== installation.id) return null;
  let rows: unknown = installation.rawStatus['skills'];
  if (profile && !profile.isDefault) {
    const reports = installation.rawStatus['profiles'];
    if (!Array.isArray(reports)) return null;
    const match = reports.map((entry) => reportedProfile.safeParse(entry).data).find((entry) => entry?.name === profile.name);
    rows = match?.metadata.skills;
  }
  if (!Array.isArray(rows)) return null;
  const skills: HermesSkill[] = [];
  for (const row of rows) {
    const result = skillSchema.safeParse(row);
    if (result.success) skills.push(result.data);
  }
  return { skills, skipped: rows.length - skills.length };
}

export function skillSummary(inventory: SkillInventory | null): string {
  if (!inventory) return 'Not reported';
  const { skills, skipped } = inventory;
  if (skipped && !skills.length) return 'Unreadable report';
  return `${skills.filter((skill) => skill.enabled).length} enabled / ${skills.length} ${skipped ? 'readable' : 'total'}`;
}
