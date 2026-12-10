// The Ops edition: the products on a tenant's Ops server. The Hive Registry is the tenant's only
// one, and the installation screens read it.
import type { Product } from '../../lib/transport';
import type { EditionHas, InboxMagnusReadsLoader, InviteRedemption, LinkedSignInView, MagnusSessionLoader } from '../contract';

export const PRODUCTS: readonly Product[] = ['magnus', 'ardentstudio', 'oathweave', 'embermend', 'cindertrace', 'hive-registry'];
export const editionHas: EditionHas = (product) => PRODUCTS.includes(product);
export const loadMagnusSession: MagnusSessionLoader = () => import('../../modules/magnus/session-store').then((module) => module.sessionStore);
export const loadInboxMagnusReads: InboxMagnusReadsLoader = () => import('../../modules/inbox/magnus-reads').then((module) => module.magnusReads);
export const ChatInviteRedemption: InviteRedemption = null;
export const LinkedSignIn: LinkedSignInView = null;
