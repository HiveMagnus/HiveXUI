/// <reference types="vitest/config" />
import { configDefaults } from 'vitest/config';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { excludedModules } from './src/editions/boundary';
import { parseEdition, type Brand, type Edition } from './src/editions/types';
import { BRAND as agentsBrand } from './src/editions/agents/brand';
import { BRAND as opsBrand } from './src/editions/ops/brand';
import { BRAND as suiteBrand } from './src/editions/suite/brand';

/**
 * The edition this build is: `suite` (the default: every product in one UI), `ops` or `agents`.
 * `@edition` resolves to its folder under src/editions, so a bundle holds only its own edition's
 * screens and names. See src/editions/types.ts.
 */
const edition: Edition = parseEdition(process.env.HIVEXUI_EDITION);
const BRANDS: Record<Edition, Brand> = { suite: suiteBrand, ops: opsBrand, agents: agentsBrand };

const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]!);
/** index.html's title, description and `data-edition` (which picks the accent in tokens.css) are the edition's (src/editions/<edition>/brand.ts). */
function brandedHtml(brand: Brand): Plugin {
  return {
    name: 'hivexui-brand',
    transformIndexHtml: (html) => html.replaceAll('%BRAND_EDITION%', brand.edition).replaceAll('%BRAND_HOME%', escapeHtml(brand.home)).replaceAll('%BRAND_DESCRIPTION%', escapeHtml(brand.description)),
  };
}

/** Fails the build when a chunk holds a module this edition must not have (src/editions/boundary.ts). */
function editionBoundary(name: Edition): Plugin {
  return {
    name: 'hivexui-edition-boundary',
    apply: 'build',
    generateBundle(_options, bundle) {
      const modules = Object.values(bundle).flatMap((chunk) => (chunk.type === 'chunk' ? Object.keys(chunk.modules) : []));
      const found = excludedModules(name, modules, import.meta.dirname);
      if (found.length) this.error(`The ${name} edition must not bundle:\n${found.map((file) => `  - ${file}`).join('\n')}`);
    },
  };
}

/**
 * /version.json names this build's version and the hashed entry script its index.html loads. An
 * open tab compares it with its own entry script to notice an upgrade (src/lib/version-watch.ts).
 * Derived from the bundle, so the same sources build the same file.
 */
function versionManifest(): Plugin {
  const { version } = JSON.parse(readFileSync(resolve(import.meta.dirname, 'package.json'), 'utf8')) as { version: string };
  return {
    name: 'hivexui-version-manifest',
    apply: 'build',
    generateBundle(_options, bundle) {
      const entry = Object.values(bundle).find((chunk) => chunk.type === 'chunk' && chunk.isEntry);
      if (!entry) this.error('No entry chunk to record in version.json');
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version, entry: '/' + entry.fileName }) + '\n' });
    },
  };
}

// Only share workers for stateless Node tests. Keep new files, browser DOM
// fixtures and suites that patch globals or mock modules isolated by default.
const pureTests = [
  'src/lib/chat-compose/{composer,mentions}.test.ts',
  'src/modules/chat/{conversation-state,location,unread}.test.ts',
  'src/modules/magnus/pages/agents/ardent/{hivemem-credential,logic,yaml-settings,profile/skill-catalog-logic,profiles/new-agent-logic}.test.ts',
  'src/modules/magnus/pages/agents/{codex/logic,skill-captures/model}.test.ts',
  'src/modules/magnus/pages/fleet/{anomalies,application-operations,node-credentials,readiness}/model.test.ts',
  'src/modules/magnus/pages/fleet/{fleet-map/layout,fleet-timeline/timeline,node-detail/charts,nodes/agent-upgrade-view,shared/severity,shared/sweep}.test.ts',
  ...['audit', 'commands', 'cron', 'files', 'incidents', 'logs', 'retention', 'rollouts', 'webhooks']
    .map(area => `src/modules/magnus/pages/operations/${area}/${area}.test.ts`),
  'src/modules/magnus/pages/operations/cron/managed-model.test.ts',
  'src/modules/magnus/pages/provisioning/{library,roles,skills}/logic.test.ts',
  'src/modules/{setup/checklist,software/compare}.test.ts',
  'src/modules/studio/{agents/logic,gallery/definition-deploy-logic,gallery/diff,lab/logic,review/logic,team/model}.test.ts',
  'src/modules/studio/room/{addressing,layout-map,room-presence,scene/geometry}.test.ts',
];

export default defineConfig({
  root: resolve(import.meta.dirname),
  plugins: [react(), tailwind(), brandedHtml(BRANDS[edition]), versionManifest(), editionBoundary(edition)],
  resolve: {
    alias: {
      '@contracts': resolve(import.meta.dirname, './contracts'),
      '@security': resolve(import.meta.dirname,'./src/modules/security'),
      '@magnus': resolve(import.meta.dirname, './src/modules/magnus'),
      '@ui': resolve(import.meta.dirname, './src/components/ui.tsx'),
      '@lib': resolve(import.meta.dirname, './src/lib'),
      '@edition': resolve(import.meta.dirname, './src/editions', edition),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        // The PDF worker ships as .mjs, which the image's nginx serves without a JavaScript type, and
        // nosniff then stops the worker. The same file as .js is served as JavaScript.
        assetFileNames: (asset) => (asset.names.some((name) => name.endsWith('.mjs')) ? 'assets/[name]-[hash].js' : 'assets/[name]-[hash][extname]'),
      },
    },
  },
  test: {
    // e2e/ holds the Playwright end-to-end specs (npm run e2e), not unit tests.
    projects: [
      { extends: true, test: { name: 'logic', include: pureTests, isolate: false } },
      { extends: true, test: { name: 'isolated', exclude: [...configDefaults.exclude, 'e2e/**', ...pureTests] } },
    ],
  },
  server: {
    port: 5174,
    host: '0.0.0.0',
  },
});
