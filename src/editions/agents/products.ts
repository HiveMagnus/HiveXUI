// The Agents edition: the products on an Agent server. Its installation screens read the tenant's
// Hive Registry, which is on the Ops server.
import { lazy } from 'react';
import type { Product } from '../../lib/transport';
import type { EditionHas, InboxMagnusReadsLoader, InviteRedemption, LinkedSignInView, MagnusSessionLoader } from '../contract';

export const PRODUCTS: readonly Product[] = ['emberpath', 'hivemem', 'hiveskills', 'chattermost', 'hive-registry'];
export const editionHas: EditionHas = (product) => PRODUCTS.includes(product);
export const loadMagnusSession: MagnusSessionLoader = null;
export const loadInboxMagnusReads: InboxMagnusReadsLoader = null;
export const ChatInviteRedemption: InviteRedemption = lazy(() => import('../../modules/chat/invite-redemption'));
export const LinkedSignIn: LinkedSignInView = lazy(() => import('./linked-sign-in'));
