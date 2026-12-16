import { isTrial } from '../lib/runtime';

/**
 * Shown on every screen of a one-machine trial, the sign-in screens included. It has no close
 * control on purpose: someone who opens the console later must not mistake it for a real install.
 */
export function TrialBanner() {
  if (!isTrial()) return null;
  return (
    <aside className="trial-banner" aria-label="Trial installation">
      <p><strong>Trial.</strong> Both servers share this machine. They are not isolated.</p>
    </aside>
  );
}
