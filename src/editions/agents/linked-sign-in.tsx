import { useState } from 'react';
import { Button } from '@ui';
import { HiveSigil } from '../../components/icons';
import { useDocumentTitle } from '../../lib/document-title';
import { linkedSignInRefused } from '../../lib/runtime';
import { BRAND } from './brand';

export default function LinkedSignIn({ start, notice }: { start: (path: string) => Promise<string>; notice?: string | undefined }) {
  useDocumentTitle('Sign in');
  const [error, setError] = useState<string | undefined>(linkedSignInRefused() ? 'Sign-in could not be completed. Try again from this server.' : undefined);
  const [busy, setBusy] = useState(false);
  async function signIn() {
    setBusy(true);
    setError(undefined);
    try {
      location.assign(await start(location.pathname + location.search + location.hash));
    } catch {
      setError('Could not start Ops sign-in. Try again.');
      setBusy(false);
    }
  }
  return <main className="login-shell"><section className="login-card" aria-labelledby="agent-sign-in-title">
    <HiveSigil className="login-sigil" />
    <h1 id="agent-sign-in-title">Sign in to {BRAND.name}</h1>
    {error || notice ? <p role="alert" className="error-banner">{error ?? notice}</p> : null}
    <Button disabled={busy} onClick={() => void signIn()}>Continue to Ops sign-in</Button>
  </section></main>;
}
