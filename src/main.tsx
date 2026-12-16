import '@fontsource/dm-sans/latin-400.css';
import '@fontsource/dm-sans/latin-500.css';
import '@fontsource/dm-sans/latin-600.css';
import '@fontsource/space-grotesk/latin-500.css';
import '@fontsource/space-grotesk/latin-600.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-600.css';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './app';
import { IdentityPrompts } from './components/identity-prompts';
import { ToastProvider } from './components/toast';
import { TrialBanner } from './components/trial-banner';
import { UpdateBanner } from './components/update-banner';
import { BRAND } from '@edition/brand';
import { StartRefused, initializeRuntime } from './lib/runtime';
import { applyStoredFxLevel } from './lib/motion';
import { installTheme } from './lib/theme';
import { installChunkReload } from './lib/chunk-reload';
import './styles/index.css';

applyStoredFxLevel();
installTheme();
// A tab left open across an upgrade asks for chunks the new image no longer has: reload once.
installChunkReload();

const root = document.getElementById('root');

if (!root) {
  throw new Error('Root element not found');
}

try {
  await initializeRuntime();
} catch (error) {
  root.setAttribute('role', 'alert');
  root.textContent =
    error instanceof StartRefused
      ? error.message
      : `${BRAND.name} could not load its configuration. Check runtime.json and reload the console.`;
  throw new Error('Invalid console runtime configuration');
}
ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <ToastProvider>
      <IdentityPrompts />
      <App />
      <TrialBanner />
      <UpdateBanner />
    </ToastProvider>
  </React.StrictMode>,
);
