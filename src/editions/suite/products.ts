// The suite edition has every product.
import { lazy } from 'react';
import type { EditionHas, InboxMagnusReadsLoader, InviteRedemption, LinkedSignInView, MagnusSessionLoader } from '../contract';

export const editionHas: EditionHas = () => true;
export const loadMagnusSession: MagnusSessionLoader = () => import('../../modules/magnus/session-store').then((module) => module.sessionStore);
export const loadInboxMagnusReads: InboxMagnusReadsLoader = () => import('../../modules/inbox/magnus-reads').then((module) => module.magnusReads);
export const ChatInviteRedemption: InviteRedemption = lazy(() => import('../../modules/chat/invite-redemption'));
export const LinkedSignIn: LinkedSignInView = null;
