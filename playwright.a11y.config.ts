// Accessibility checks with axe, in the dark and the light theme, against the production build, served by `vite preview` with a mocked
// runtime (e2e/a11y/mock-runtime.ts). Needs no Docker or backends: `npm run e2e:a11y`.
import { defineConfig } from '@playwright/test';

const PORT = 4317;
const preview = `npx vite preview --host 127.0.0.1 --port ${PORT} --strictPort`;

export default defineConfig({
  testDir: 'e2e/a11y',
  testMatch: '*.spec.ts',
  fullyParallel: true,
  timeout: 60_000,
  reporter: [['list']],
  webServer: {
    command: process.env.HIVEXUI_A11Y_PREBUILT === '1' ? preview : `HIVEXUI_EDITION=suite npx vite build --logLevel warn && ${preview}`,
    url: `http://127.0.0.1:${PORT}/`,
    timeout: 240_000,
    reuseExistingServer: false,
  },
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    browserName: 'chromium',
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    timezoneId: 'UTC',
    locale: 'en-US',
  },
  // Every check runs in both themes. With no stored choice the UI follows the operating system,
  // which these projects emulate.
  projects: [
    { name: 'dark', use: { colorScheme: 'dark' } },
    { name: 'light', use: { colorScheme: 'light' } },
  ],
});
