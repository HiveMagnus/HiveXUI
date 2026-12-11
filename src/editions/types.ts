// What an edition is. HiveXUI builds three from one source tree, chosen at build time by
// HIVEXUI_EDITION (vite.config.ts points the `@edition` alias at that edition's folder):
//
//   suite   every product in one UI. The default, and what HiveXUI has always been.
//   ops     "Hive:Magnus Ops": the UI of a tenant's Ops server.
//   agents  "Hive:Magnus Agents": the UI of an Agent server.
//
// Each folder holds the same files with the same exports, so shared code imports `@edition/<file>`
// and never names an edition. Pure data: the build configuration imports this file too.
export const EDITIONS = ['suite', 'ops', 'agents'] as const;
export type Edition = (typeof EDITIONS)[number];
export const DEFAULT_EDITION: Edition = 'suite';

/** The edition a build setting names. Unset or empty is the default; anything else is refused. */
export function parseEdition(value: string | undefined): Edition {
  if (value === undefined || value === '') return DEFAULT_EDITION;
  if ((EDITIONS as readonly string[]).includes(value)) return value as Edition;
  throw new Error(`HIVEXUI_EDITION must be one of ${EDITIONS.join(', ')}; got "${value}"`);
}

/** The names an edition shows. Product names (Magnus, Oathweave) are not brand and stay in the pages. */
export interface Brand {
  edition: Edition;
  /** The UI's name: after a page's name in the tab title, and in messages about the UI itself. */
  name: string;
  /** The tab title without a page, and index.html's title. */
  home: string;
  /** index.html's description. */
  description: string;
  /** The line above the heading on the sign-in screens. */
  eyebrow: string;
  /** The two lines beside the sigil at the top of the sidebar. */
  sidebar: { title: string; subtitle: string };
  /**
   * The chip in the top bar that says which server of the installation this UI is, and the way to
   * the other kind: a screen of this UI (`view`), or the Ops server this Agent server is joined to
   * (`ops`). Null where one UI is the whole installation.
   */
  server: { label: string; link: { label: string; view: string } | { label: string; ops: true } } | null;
}
