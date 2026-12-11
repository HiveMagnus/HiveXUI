// A screenshot walkthrough of the Ops and Agents editions, in the dark and the light theme, against
// each edition's production build with the mocked runtime the accessibility checks use
// (e2e/a11y/mock-runtime.ts). It needs no Docker or backends: `npm run e2e:walkthrough`.
// The pictures land in output/walkthrough/<edition>-<theme>/ and gate nothing: they are for
// looking at every screen before and after a change to the look.
import { defineConfig } from '@playwright/test';

const EDITIONS = { ops: 4321, agents: 4322 } as const;

export default defineConfig({
  testDir: 'e2e/walkthrough',
  testMatch: '*.spec.ts',
  fullyParallel: true,
  timeout: 300_000,
  reporter: [['list']],
  webServer: Object.entries(EDITIONS).map(([edition, port]) => ({
    command: `HIVEXUI_EDITION=${edition} npx vite build --logLevel warn --outDir dist-editions/${edition} && npx vite preview --outDir dist-editions/${edition} --host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}/`,
    timeout: 240_000,
    reuseExistingServer: false,
  })),
  use: {
    browserName: 'chromium',
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    timezoneId: 'UTC',
    locale: 'en-US',
  },
  projects: Object.entries(EDITIONS).flatMap(([edition, port]) =>
    (['dark', 'light'] as const).map((theme) => ({
      name: `${edition}-${theme}`,
      use: { baseURL: `http://127.0.0.1:${port}`, colorScheme: theme },
    })),
  ),
});
