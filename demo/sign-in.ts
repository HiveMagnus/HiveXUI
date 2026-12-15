// A visitor to the Agent server demo arrives signed in. A real Agent server sends the browser to its
// Ops server and back; this starts at the end of that trip, with the request the console would have
// saved and the address Ops would have sent back, so the console's own checks run on both.
import { ISSUER } from './handlers';
import { AGENT_CLIENT } from './origins';

const opaque = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
};

export function startSignedIn(): void {
  // Back from the Ops demo with a real answer: leave it to the console.
  if (location.pathname === '/auth/callback') return;
  const request = { state: opaque(), verifier: opaque(), nonce: opaque(), returnPath: location.pathname + location.search + location.hash, startedAt: Date.now(), issuer: ISSUER, clientId: AGENT_CLIENT };
  try {
    sessionStorage.setItem('hive.agent.authorization', JSON.stringify(request));
  } catch {
    return; // Without session storage the console shows its sign-in page instead.
  }
  const code = btoa(JSON.stringify({ client: AGENT_CLIENT, nonce: request.nonce })).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
  history.replaceState(null, '', '/auth/callback?' + new URLSearchParams({ code, state: request.state, iss: ISSUER }).toString());
}
