import { z } from 'zod';
import { BRAND } from '@edition/brand';
import { editionHas } from '@edition/products';
import { EDITIONS } from '../editions/types';
import { createBrowserAuth } from './browser-auth';
import { readSetupSignedIn, REGISTRY_INVENTORY_CLIENT, REGISTRY_PREFIX, registryAllows, registryAnnouncesInventory, setRegistryRemote, startRegistry } from './registry';
import type { ConsoleSignIn } from './authorization-portal';
import {
  configureEndpoint,
  quietApiFetch,
  requireConfiguredProducts,
  setAccessProvider,
  setStepUpProvider,
  setUnauthorizedHandler,
  type Product,
} from './transport';
import { setSessionChecker, verifySession } from './session-events';

const product = z.enum([
  'emberpath',
  'oathweave',
  'hivemem',
  'hiveskills',
  'cindertrace',
  'chattermost',
  'magnus',
  'ardentstudio',
  'embermend',
  'hive-registry',
]);
const prefix = z.string().regex(/^\/api\/[a-z][a-z0-9-]*$/);
export const runtimeSchema = z
  .object({
    schema: z.literal(1),
    mode: z.enum(['suite', 'legacy', 'local']).default('suite'),
    // The edition the installation serves (src/editions). Optional: a controller that names it has
    // the UI refuse to start as any other edition, so an Ops server never shows the Agents UI.
    // Written only for an `ops` or `agents` installation, never for a `suite` one: this object is
    // strict, and so is every UI image older than this field, which rejects a runtime.json that has
    // it. A suite installation that carried `edition` could not roll back to an earlier image.
    edition: z.enum(EDITIONS).optional(),
    // A one-machine trial, written only by `hive.sh trial`. Only `true`: any other installation
    // leaves it out, because older images refuse a key they do not know.
    trial: z.literal(true).optional(),
    products: z.partialRecord(product, prefix),
    enrollmentInstallationId: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/).optional(),
    // Validate historical configuration during rollback. Discard links before
    // using the configuration. Fleet navigation is always local.
    links: z
      .object({
        magnus: z
          .url()
          .refine((value) => {
            const url = new URL(value);
            return (
              url.protocol === 'https:' &&
              !url.username &&
              !url.password &&
              !url.search &&
              !url.hash
            );
          })
          .optional(),
      })
      .strict()
      .optional(),
    identity: z
      .object({
        issuer: z.url().refine((value) => {
          const url = new URL(value);
          return (
            url.protocol === 'https:' &&
            !url.username &&
            !url.password &&
            !url.search &&
            !url.hash
          );
        }),
        apiPrefix: prefix,
        authorizationOrigin: z.url().refine(value => {
          const url = new URL(value);
          return url.protocol === 'https:' && value === url.origin;
        }).optional(),
        linkedInstallationId: z.string().regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/).max(48).optional(),
        clients: z.partialRecord(
          product,
          z.string().regex(/^hivexui-[a-z0-9-]+$/),
        ),
      })
      .strict()
      .optional(),
  })
  .strict()
  .superRefine((config, context) => {
    const linked = config.identity?.linkedInstallationId;
    if (linked && (config.edition !== 'agents' || config.mode !== 'suite' ||
        Object.values(config.identity?.clients ?? {}).some(client => client !== 'hivexui-agents--' + linked)))
      context.addIssue({ code: 'custom', message: 'Linked sign-in needs an Agents runtime and its own Oathweave client' });
    if (config.mode === 'suite' && config.edition === 'agents' && !linked)
      context.addIssue({ code: 'custom', message: 'An Agent server needs its linked Oathweave client' });
    if (config.mode === 'suite' && !config.identity)
      context.addIssue({
        code: 'custom',
        message: 'Suite runtime requires Oathweave sign-in',
      });
    if (config.mode === 'legacy' && config.identity)
      context.addIssue({
        code: 'custom',
        message: 'Legacy runtime cannot configure suite identity',
      });
    if (config.mode === 'local' && (config.identity || Object.keys(config.products).join() !== 'cindertrace'))
      context.addIssue({
        code: 'custom',
        message: 'Local runtime configures only Cindertrace, without suite identity',
      });
    if (config.identity)
      for (const name of Object.keys(config.products) as Product[])
        if (!config.identity.clients[name])
          context.addIssue({
            code: 'custom',
            message: 'A public client is required for each configured product',
          });
  })
  .transform(({ links: _retiredLinks, ...current }) => current);
let identity: ReturnType<typeof createBrowserAuth> | undefined;
let identityConfig: { clients: Partial<Record<Product, string>> } | undefined;
let local = false;
let recoveryOffered = false;
let trial = false;
/** Whether this console belongs to a trial that runs both servers on one machine. */
export const isTrial = () => trial;
let signInMissing = false;
/**
 * The runtime configures neither Oathweave browser sign-in nor Cindertrace's local sign-in (a
 * `legacy` runtime). HiveXUI no longer signs in with a password through a product, so it shows how
 * to configure Oathweave instead of a sign-in form.
 */
export const browserSignInMissing = () => signInMissing;
/**
 * The tab's choice of Cindertrace's own sign-in on a suite installation. It is a choice, not a
 * credential: the session itself is Cindertrace's HttpOnly cookie.
 */
const LOCAL_SIGN_IN_KEY = 'hivexui.sign-in';
function storedLocalChoice(): boolean {
  try {
    return sessionStorage.getItem(LOCAL_SIGN_IN_KEY) === 'cindertrace';
  } catch {
    return false;
  }
}
/**
 * Cindertrace's own sign-in instead of Oathweave: a local installation (the investigation lab or a
 * standalone Cindertrace), or recovery on a suite installation while Oathweave is unavailable.
 * Only Cindertrace's pages are offered, and Cindertrace checks every request itself.
 */
export const localSignIn = () => local;
/** Whether a suite sign-in screen may offer Cindertrace's recovery sign-in. */
export const localSignInOffered = () => recoveryOffered;
/** Switches this tab between Oathweave and Cindertrace's recovery sign-in, starting afresh. */
export function chooseLocalSignIn(on: boolean): void {
  try {
    if (on) sessionStorage.setItem(LOCAL_SIGN_IN_KEY, 'cindertrace');
    else sessionStorage.removeItem(LOCAL_SIGN_IN_KEY);
  } catch {
    // Without session storage the choice cannot outlive this page; the suite sign-in stays.
  }
  location.assign('/');
}
const enabled = new Set<Product>();
let enrollmentInstallation: string | undefined;
let identityClients: readonly string[] = [];
/** The Oathweave public clients HiveXUI signs in with, one per configured product. Empty without suite sign-in. */
export const browserClientIds = (): readonly string[] => identityClients;
/**
 * The console's own sign-in, which the authorization portal never answers: this origin and every
 * client the console signs in with, the Registry's included whether or not it is enabled yet.
 */
export const consoleSignIn = (): ConsoleSignIn => ({ origin: location.origin, clients: [...new Set([...identityClients, REGISTRY_INVENTORY_CLIENT])] });
export const enrollmentInstallationId = () => enrollmentInstallation;
export function selectEnrollmentInstallation(value: string): void {
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(value)) throw new Error('Select an explicit installation identifier');
  enrollmentInstallation = value;
}
/**
 * A console product must be one this edition has (every product, in the suite edition), configured
 * in runtime.json and, when known, installed.
 */
export const productEnabled = (product: Product) => editionHas(product) && enabled.has(product) && registryAllows(product);
export const browserIdentity = () => identity;
let linkedSignInFailed = false;
let ops: string | undefined;
/** The origin of the Ops server this Agent server is joined to; undefined anywhere else. */
export const opsOrigin = () => ops;
export const linkedSignInRefused = () => linkedSignInFailed;
/**
 * Whether the console should present a product. Legacy standalone recovery has no suite
 * identity and talks to the retained native console API, so its surface stays unfiltered.
 */
export const productInstalled = (product: Product) =>
  editionHas(product) && (local ? enabled.has(product) : !identity || productEnabled(product));
/**
 * Whether the console can show a Registry entry. One of its own products must be installed by the
 * rule above; the rest (the ingress, the Registry itself, external products) have no section.
 */
export const registryEntryPresented = (id: string) => {
  const known = product.safeParse(id);
  return !known.success || productInstalled(known.data);
};
/** This build will not start with this runtime.json. The message is for the person at the screen. */
export class StartRefused extends Error {}

/** runtime.json names an edition and this build is another one. */
export class EditionMismatch extends StartRefused {
  constructor(readonly expected: string) {
    super(
      `This is the ${BRAND.name} UI (edition "${BRAND.edition}"), but runtime.json says this installation serves the "${expected}" edition. ` +
        'Install the UI image for that edition, or correct "edition" in runtime.json, then reload.',
    );
    this.name = 'EditionMismatch';
  }
}

/**
 * runtime.json asks for local sign-in, which is Cindertrace's, in an edition without Cindertrace
 * (the Agents edition): its pages are not this edition's, and would have nowhere to link.
 */
export class LocalSignInUnsupported extends StartRefused {
  constructor() {
    super(
      `This is the ${BRAND.name} UI (edition "${BRAND.edition}"), and runtime.json sets "mode" to "local". ` +
        'Local sign-in is not supported on an Agent server: it signs in to Cindertrace, which is on the Ops server. ' +
        'Set "mode" to "suite" in runtime.json, or use the Ops UI for local sign-in, then reload.',
    );
    this.name = 'LocalSignInUnsupported';
  }
}

export async function initializeRuntime(): Promise<void> {
  const response = await fetch('/runtime.json', {
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
  });
  if (response.status === 404)
    throw new Error('A public runtime configuration is required');
  if (!response.ok)
    throw new Error('Console configuration could not be loaded');
  const config = runtimeSchema.parse(await response.json());
  if (config.edition !== undefined && config.edition !== BRAND.edition) throw new EditionMismatch(config.edition);
  if (config.mode === 'local' && !editionHas('cindertrace')) throw new LocalSignInUnsupported();
  trial = config.trial === true;
  const cindertrace = config.products.cindertrace;
  // The recovery sign-in is local sign-in too, so an edition without Cindertrace never offers it.
  recoveryOffered = config.mode === 'suite' && !!cindertrace && editionHas('cindertrace');
  if (config.mode === 'local' || (recoveryOffered && storedLocalChoice())) {
    local = true;
    configureEndpoint('cindertrace', cindertrace!);
    enabled.add('cindertrace');
    requireConfiguredProducts();
    return;
  }
  enrollmentInstallation = config.enrollmentInstallationId;
  for (const [name, path] of Object.entries(config.products))
    if (path) {
      configureEndpoint(name as Product, path);
      enabled.add(name as Product);
    }
  if (config.identity) {
    identityConfig = config.identity;
    identityClients = [...new Set(Object.values(config.identity.clients).filter((id): id is string => !!id))].sort();
    const { issuer, apiPrefix, authorizationOrigin, linkedInstallationId } = config.identity;
    ops = linkedInstallationId ? (authorizationOrigin ?? new URL(issuer).origin) : undefined;
    const linked = linkedInstallationId ? (await import('./linked-browser-session')).createLinkedBrowserSession({
      issuer, apiPrefix, authorizationOrigin, installationId: linkedInstallationId,
    }) : undefined;
    identity = createBrowserAuth(config.identity, fetch, undefined, linked);
    setAccessProvider(identity.ensure);
    if (identity.linked && location.pathname === '/auth/callback') {
      const callback = new URL(location.href);
      history.replaceState(null, '', '/auth/callback');
      try {
        history.replaceState(null, '', await identity.linked.finish(callback));
      } catch {
        linkedSignInFailed = true;
        history.replaceState(null, '', '/');
      }
    }
    setStepUpProvider(identity.linked?.stepUp ?? identity.stepUp);
    if (identity.linked) {
      requireConfiguredProducts();
      setRegistryRemote();
    }
    // Any product's 401 asks Oathweave whether the session still exists; only its refusal signs out.
    setSessionChecker(identity.me);
    setUnauthorizedHandler(() => verifySession());
    // The authorization portal shows no sections and serves other applications' sign-ins.
    if (location.pathname !== '/auth/authorize' && !identity.linked) await startRegistry([...enabled]);
  } else signInMissing = true;
}

export { REGISTRY_INVENTORY_CLIENT };
/**
 * Signs in to the Hive Registry, for its inventory read only, once the Registry announces it. The
 * client and prefix are fixed, so runtime.json need not name them. A no-op without suite sign-in.
 */
export function enableRegistryInventory(): boolean {
  if (local || !identityConfig || identity?.linked) return false;
  identityConfig.clients['hive-registry'] ??= REGISTRY_INVENTORY_CLIENT;
  configureEndpoint('hive-registry', REGISTRY_PREFIX);
  enabled.add('hive-registry');
  identityClients = [...new Set([...identityClients, identityConfig.clients['hive-registry']])].sort();
  return true;
}

/**
 * Reads the Registry's setup checklist as the signed-in person, from now until sign-out. Call it
 * only once someone is signed in. It uses the Registry sign-in above, which a Registry announces
 * with its inventory read; without one (an older Registry, or no suite sign-in) nothing is asked,
 * and the checklist is whatever the Registry gives to anyone.
 */
export function readRegistrySetupSignedIn(): Promise<void> {
  if (local || !identity || identity.linked) return Promise.resolve();
  return readSetupSignedIn(async (path) => {
    if (!productEnabled('hive-registry') && !((await registryAnnouncesInventory()) && enableRegistryInventory() && productEnabled('hive-registry')))
      return null;
    // A background read: it never opens a verification prompt.
    return quietApiFetch(REGISTRY_PREFIX + path, { headers: { Accept: 'application/json' } });
  });
}
