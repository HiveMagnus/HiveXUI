// The shape every edition's files have beyond its route table and brand: the few places where
// shared code reaches into one product. An edition without that product exports null (or a source
// that answers "not here"), and so never bundles the product's code. Types only.
import type { ComponentType } from 'react';
import type { SystemInstallation } from '@contracts/magnus/browser';
import type { MagnusReads } from '../modules/inbox/store';
import type { AgentNode } from '../modules/software/compare';
import type { Product } from '../lib/transport';

/** Whether the edition has the product at all. Sections, gates and searches count only these. */
export type EditionHas = (product: Product) => boolean;

type MagnusSessionStore = typeof import('../modules/magnus/session-store').sessionStore;
/** The Magnus session store, loaded on demand; null in an edition without Magnus. */
export type MagnusSessionLoader = (() => Promise<MagnusSessionStore>) | null;
/** Magnus's own read flags for the inbox, loaded on demand; null in an edition without Magnus. */
export type InboxMagnusReadsLoader = (() => Promise<MagnusReads>) | null;
/** The public chat invite page at /signup; null in an edition without ChatterMost. */
export type InviteRedemption = ComponentType | null;
export type LinkedSignInView = ComponentType<{ start: (path: string) => Promise<string>; notice?: string | undefined }> | null;

/** What the Installed software page reads from Magnus; null in an edition without Magnus. */
export type SoftwareMagnus = {
  installation: (signal?: AbortSignal) => Promise<SystemInstallation>;
  agents: (signal?: AbortSignal) => Promise<AgentNode[]>;
} | null;

/** The Installation overview's "recent Studio work" panel; null in an edition without Studio. */
export type RecentWorkPanel = ComponentType | null;

/**
 * What the Installation overview says and leads with in an edition. `hero` is the radar and gauges
 * above the figures; `intents` is the "What would you like to do?" panel, which needs Magnus and
 * Studio close by; `Lead` is the edition's own first panel, or null.
 */
export interface EditionOverview {
  title: string;
  description: string;
  hero: boolean;
  intents: boolean;
  /** `onWaiting` reports how many things in the panel wait for this person's approval. */
  Lead: ComponentType<{ onWaiting?: (count: number) => void }> | null;
}
