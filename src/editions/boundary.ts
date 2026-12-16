// What each edition's bundle must not contain. The build checks it against the modules of every
// chunk (vite.config.ts) and fails on a match, so a shared file that starts importing another
// server's product cannot ship unnoticed. Paths are relative to the repository root; one that ends
// in `/` covers a folder, any other a file with or without its extension. Pure data.
import type { Edition } from './types';

/**
 * Files inside an excluded folder that an edition may still bundle, each with its reason.
 */
export const EDITION_EXCEPTIONS: Readonly<Record<Edition, readonly string[]>> = {
  suite: [],
  // Magnus's Ardent profile page lists the HiveSkills catalog with HiveSkills' own client. It is a
  // client and no screen; the panel shows nothing on Ops until it reads an Agent server.
  ops: ['src/modules/skills/api.ts'],
  agents: [],
};

export const EDITION_EXCLUDES: Readonly<Record<Edition, readonly string[]>> = {
  suite: [],
  // The pages of the products that run on Agent servers: Emberpath, HiveMem, HiveSkills, ChatterMost.
  ops: [
    'src/pages/actors', 'src/pages/routers', 'src/pages/providers', 'src/pages/provider-form', 'src/pages/routing', 'src/pages/testing', 'src/pages/traces', 'src/pages/keys', 'src/pages/audit',
    'src/pages/memory-dashboard', 'src/modules/workspaces/', 'src/modules/memory-operations/', 'src/modules/engineering-memory/',
    'src/modules/skills/',
    'src/modules/chat/',
  ],
  // Magnus and Ardent Project Studio run on the Ops server.
  agents: ['src/modules/agent-servers/actors', 'src/pages/actors', 'src/components/local-shell', 'src/modules/magnus/', 'src/modules/studio/'],
};

const relative = (id: string, root: string): string | null => {
  const path = id.split('?', 1)[0]!.replaceAll('\\', '/');
  const base = root.replaceAll('\\', '/').replace(/\/+$/, '') + '/';
  return path.startsWith(base) ? path.slice(base.length) : null;
};
const covers = (rule: string, file: string): boolean =>
  rule.endsWith('/') ? file.startsWith(rule) : file === rule || file.startsWith(rule + '.') || file.startsWith(rule + '/');

/** The bundled modules an edition must not have, as repository paths, sorted. */
export function excludedModules(edition: Edition, moduleIds: Iterable<string>, root: string): string[] {
  const rules = EDITION_EXCLUDES[edition];
  const found = new Set<string>();
  for (const id of moduleIds) {
    const file = relative(id, root);
    if (file !== null && rules.some((rule) => covers(rule, file)) && !EDITION_EXCEPTIONS[edition].includes(file)) found.add(file);
  }
  return [...found].sort();
}

/** The bundled modules that belong to the click-through demo or the tests, as repository paths, sorted. */
export function demoModules(moduleIds: Iterable<string>, root: string): string[] {
  const found = new Set<string>();
  for (const id of moduleIds) {
    const file = relative(id, root);
    if (file !== null && (file.startsWith('demo/') || file.startsWith('e2e/') || /(^|\/)(test-)?fixtures\.ts$/.test(file))) found.add(file);
  }
  return [...found].sort();
}
