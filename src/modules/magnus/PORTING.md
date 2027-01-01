# Magnus operator coverage

The reference is [Magnus 3ea3dd9](https://github.com/HiveMagnus/Magnus/tree/3ea3dd9fad344b1798866416b3e2b50717ddbd50/apps/dashboard/src/app).
Its 49 page files map to 38 paths in the Fleet module, nine pages handled by other products,
and two retired proxy pages. The new base is `/fleet` in the suite and Ops editions.
The Agents edition has no fleet administration. Sign in with Oathweave and configure
Magnus as described in the [README](../../../README.md).

| Operator task | Where it lives | Important differences |
| --- | --- | --- |
| Overview, mission control, nodes and detail, application operations, readiness, timeline, map, notifications and anomaly investigation/remediation | Fleet routes in `routes/fleet.ts` | The overview reports server updates, maintenance needs and agent version differences. Review upgrades opens the existing drawer. The terminal needs the separate fleet gateway. |
| Dispatch and track commands, inspect logs, audit, schedules, files, incidents, rollout progress, Governor jobs, retention, webhooks and API documentation | `routes/operations.ts` | Command results use read-only polling. Live log filters stay fixed until Stop. Webhook creation uses the same detail route as editing. |
| Node roles, library and installed skills | `routes/provisioning.ts` | HiveSkills owns the registry. |
| Ardent profiles, packages and pending command decisions, Codex installations, Hermes profiles, inventory and drift | `routes/agents.ts` | Hermes needs its capability. Captured skill review is additional. |
| Login and the eight security fusion pages | Oathweave and Cindertrace | The suite owns sign-in, authorization and investigation. Old dashboard cookies and passwords do not transfer. |
| Hermes web gateway and SSH proxy audit | Retired | The browser no longer embeds a remote dashboard or reads its private SSH trust files. |

Use one configured API per installation. Control-node federation, arbitrary proxy targets and
browser-held infrastructure secrets are intentionally excluded. The historical share-token page
was already absent from the reference. The server remains responsible for authorization. Verify real installations with a named account, working ingress, configured capabilities
and a reachable gateway before retiring a separate service.

## Former dashboard pages

These are destinations for migrated bookmarks. A role here grants entry to the Fleet page.
Individual actions can require additional permissions. Hermes pages also require the Hermes
capability. Cindertrace and Oathweave enforce their own access policies.

| Former page | Destination | Fleet roles or owner |
| --- | --- | --- |
| `/` | `/fleet` | ADMIN OPERATOR VIEWER |
| `/anomalies` | `/fleet/anomalies` | ADMIN OPERATOR VIEWER |
| `/anomalies/[anomalyId]` | `/fleet/anomalies/[anomalyId]` | ADMIN OPERATOR VIEWER |
| `/anomalies/remediation` | `/fleet/anomalies/remediation` | ADMIN OPERATOR VIEWER |
| `/api-docs` | `/fleet/api-docs` | ADMIN OPERATOR VIEWER |
| `/application-operations` | `/fleet/application-operations` | ADMIN OPERATOR VIEWER |
| `/ardent` | `/fleet/ardent` | ADMIN |
| `/ardent/installations` | `/fleet/ardent/installations` | ADMIN |
| `/ardent/profiles` | `/fleet/ardent/profiles` | ADMIN |
| `/ardent/profiles/[id]` | `/fleet/ardent/profiles/[id]` | ADMIN |
| `/audit` | `/fleet/audit` | ADMIN OPERATOR VIEWER |
| `/codex` | `/fleet/codex` | ADMIN |
| `/codex/installations` | `/fleet/codex/installations` | ADMIN |
| `/commands` | `/fleet/commands` | ADMIN OPERATOR |
| `/cron` | `/fleet/cron` | ADMIN OPERATOR |
| `/files` | `/fleet/files` | ADMIN OPERATOR |
| `/fleet-map` | `/fleet/fleet-map` | ADMIN OPERATOR VIEWER |
| `/fleet-readiness` | `/fleet/fleet-readiness` | ADMIN OPERATOR VIEWER |
| `/fleet-timeline` | `/fleet/fleet-timeline` | ADMIN OPERATOR VIEWER |
| `/governor/operations` | `/fleet/governor/operations` | ADMIN OPERATOR VIEWER |
| `/hermes-drift` | `/fleet/hermes-drift` | ADMIN OPERATOR VIEWER |
| `/hermes-security` | `Retired` | None |
| `/incidents` | `/fleet/incidents` | ADMIN OPERATOR VIEWER |
| `/library` | `/fleet/library` | ADMIN OPERATOR VIEWER |
| `/login` | `Suite sign-in` | Oathweave |
| `/logs` | `/fleet/logs` | ADMIN OPERATOR VIEWER |
| `/mission-control` | `/fleet/mission-control` | ADMIN OPERATOR VIEWER |
| `/nodes` | `/fleet/nodes` | ADMIN OPERATOR VIEWER |
| `/nodes/[nodeId]` | `/fleet/nodes/[nodeId]` | ADMIN OPERATOR VIEWER |
| `/notifications` | `/fleet/notifications` | ADMIN OPERATOR VIEWER |
| `/orchestra` | `/fleet/orchestra` | ADMIN OPERATOR VIEWER |
| `/orchestra/installations` | `/fleet/orchestra/installations` | ADMIN OPERATOR VIEWER |
| `/orchestra/profiles` | `/fleet/orchestra/profiles` | ADMIN OPERATOR VIEWER |
| `/orchestra/web-gateway` | `Retired` | None |
| `/retention` | `/fleet/retention` | ADMIN OPERATOR VIEWER |
| `/roles` | `/fleet/roles` | ADMIN OPERATOR VIEWER |
| `/rollouts` | `/fleet/rollouts` | ADMIN OPERATOR VIEWER |
| `/security-fusion` | `/security-fusion` | Cindertrace |
| `/security-fusion/cases` | `/security-fusion/cases` | Cindertrace |
| `/security-fusion/cases/[caseId]` | `/security-fusion/cases/[caseId]` | Cindertrace |
| `/security-fusion/entities` | `/security-fusion/entities` | Cindertrace |
| `/security-fusion/events` | `/security-fusion/events` | Cindertrace |
| `/security-fusion/evidence` | `/security-fusion/evidence` | Cindertrace |
| `/security-fusion/policies` | `/security-fusion/policies` | Cindertrace |
| `/security-fusion/sources` | `/security-fusion/sources` | Cindertrace |
| `/skills` | `/fleet/skills` | ADMIN OPERATOR VIEWER |
| `/webhooks` | `/fleet/webhooks` | ADMIN |
| `/webhooks/[id]` | `/fleet/webhooks/[id]` | ADMIN |
| `/webhooks/new` | `/fleet/webhooks/new` | ADMIN |

Run `npx vitest run src/modules/magnus/routes/routes.test.ts` to verify every mapping,
route parameter and role against the registered pages. Run
`npm run e2e:a11y -- fleet-retirement.spec.ts` for Chromium checks with synthetic identity,
Magnus and terminal responses. The existing `a11y.spec.ts` exercises the eight Cindertrace
destinations. The browser tests never contact a node or start an SSH session.

Before detaching a standalone UI, repeat the critical paths on the intended installation.
Check the actual role returned by Magnus for each Oathweave account. Follow an inventory link
to a node, check a populated alert and log entry, and verify the live event feed. On a
disposable node, preview and confirm one approved diagnostic and read its final result.
A queued or refused command leaves successful execution unverified. Check the restricted
account cannot dispatch it. With the gateway enabled and an authorized administrator,
verify terminal open, output, close and the audit record. Also verify a refused session and
a gateway-disabled installation. Record only aggregate outcomes, with no tokens, terminal
output, command results or host details in shared reports.

### Hermes skill inventory

Open a profile's skill count on a fleet node, in Hermes installations or in Hermes profiles.
The drawer switches between profiles on the same installation. Agent 360 also shows the
selected Hermes profile on its Skills tab. Search by skill name, category or source and
filter by enabled state. The display is read-only.

The default profile uses the installation's latest `rawStatus.skills`. A named profile uses
its own `metadata.skills` in `rawStatus.profiles`. A missing report stays unavailable. An
empty list means the profile reported zero skills. Entries without a usable name or a
boolean enabled state are excluded and counted in the drawer.

## Maintaining the module

For historical comparisons, read files at their recorded revision. Keep source hashes in
`routes/*.provenance.json` and use the [shared theme](../../../docs/THEME.md).
The original port used the following mapping.

| Package | Route file | Page directories | Old paths |
| --- | --- | --- | --- |
| `fleet` | `routes/fleet.ts` | `pages/fleet/` | `/application-operations` `/fleet-readiness` `/fleet-timeline` `/fleet-map` `/anomalies` `/anomalies/[anomalyId]` `/anomalies/remediation` `/notifications` `/nodes/[nodeId]`, and the Upgrade Agents action on `/nodes` (`components/nodes/agent-upgrade-modal.tsx`, `?upgrade=agents`) |
| `operations` | `routes/operations.ts` | `pages/operations/` | `/commands` `/logs` `/audit` `/cron` `/files` `/incidents` `/rollouts` `/governor/operations` `/retention` `/webhooks` `/webhooks/new` `/webhooks/[id]` `/api-docs` |
| `provisioning` | `routes/provisioning.ts` | `pages/provisioning/` | `/roles` `/library` `/skills` |
| `agents` | `routes/agents.ts` | `pages/agents/` | `/orchestra` `/orchestra/installations` `/orchestra/profiles` `/hermes-drift` `/ardent` `/ardent/installations` `/ardent/profiles` `/ardent/profiles/[id]` `/codex` `/codex/installations` |

## What replaces what

| Old | Here |
| --- | --- |
| `next/link` | `import Link from '../../../navigation'`. `href` stays module-relative: `/nodes`. |
| `next/navigation` | `usePathname`, `useSearchParams`, `useParams`, `useRouter`, `notFound`, `redirect` from `navigation`. Paths are module-relative, and `usePathname` gives `/nodes`, never `/fleet/nodes`. |
| `next/dynamic` | `React.lazy`, as in `effects/charts/lazy-area-chart.tsx`. |
| A link to a page that may not be ported yet | Wrap it in `hasRoute('/rollouts')` from `routes`. It appears on its own once the page is. |
| An `href` from API data | `Link` handles it. It maps the path under `/fleet` and renders plain text for anything unsafe. For your own markup, use `toFleetHref`. |
| `ky`, `lib/api-client.ts`, `fleetFetch`, `orchestraFetch` | `magnus` from `api/client`. |
| `api.getAuthHeaders()`, a hand-written fetch stream, `EventSource` | `openStream` from `api/stream`, below. |
| `use-event-stream`, `eventFeed` | `useEventFeed` from `live/use-live-events`. The module already holds the one connection. |
| `useToast` from `components/ui/toast-provider` | `useToast` from `src/components/toast`: `toast.success(title, message)`, `toast.error`, `toast.info`. |
| `confirm()` | `ConfirmDialog` from `@ui`. |
| `Modal` with a form | `Drawer` from `@ui`, or a page-level form. |
| `Card`, `GlowPanel` | `FxPanel` from `effects`, which is the shared `Panel` plus the effects. |
| `StatCard` | `StatCard` from `@ui`, with `TileTrend` from `effects` as its `footer`. |
| `Badge variant=`, `statusVariant` | `Badge tone=`, `statusTone` from `@ui`. |
| `StatusDot`, `Button`, `PageHeader`, `EmptyState`, `Skeleton` | From `@ui`. The props differ: `description` on `EmptyState` is `message`; `Button variant="secondary"` is the default. |
| `MeterBar` | `FxMeter` from `effects`. |
| `Gauge`, `Sparkline`, `AnimatedNumber`, `FleetRadar`, `LazyAreaChart`, `useSessionSamples` | The same names from `effects`. Chart tones are `accent`, `signal`, `info`, `success`, `warning`, `danger`, `neutral`. `primary` becomes `accent`, and `accent` becomes `signal`. |
| `PageTransition` / `PageItem` | Drop `PageTransition` for `<div className="page-stack">`. `PageItem` is in `effects`. |
| `NodeSelector` | `ui/node-selector` (single select; call it for each node if the old page was multi). |
| `SkeletonTable`, `SkeletonText`, an inline error state | `LoadingRows` and `ResourceError` from `@ui`. |
| `formatDate`, `formatBytes` | `formatTime`, `relativeTime` from `@lib/format`. Write `formatBytes` beside the page if you need it. |
| `<h1>`, `text-[10px]`, `uppercase`, `tracking-*`, `bg-black` | Per `docs/THEME.md`. It covers what the guard tests enforce. |

## Effects

The owner asked to keep the visually impressive parts of the old console. Do not flatten a page, and do not
reimplement an effect. Use what exists, driven by real data, in theme colors. Shared hooks are in
`src/styles/effects.css` and `tokens.css`, the module's own in `effects/`:

| Old | Here | Use for |
| --- | --- | --- |
| `animate-ticker`, `HeaderTicker` | `Ticker` | A marquee of real items. Already above every page in `live/live-band`. |
| `LiveEventList` | `live/live-list` | A panel of fleet events. |
| `FleetRadar`, `animate-sweep` | `FleetRadar`; the shared `Radar` from `components/radar` for your own | A rotating sweep over real blips. |
| Gauge glow | `Gauge` | Hero figures. |
| `GlowPanel` | `FxPanel`, with `hero`, `fxTone`, `interactive={false}` | Every panel. It is the shared `Panel` plus `panel-corners`, `glow-hover` and `grid-bg`. |
| `glow-hover`, `panel-corners`, `grid-bg` | The same classes | A tile or link: see `QuickLinks` in Mission Control. |
| `glow-text-*` | The same classes, or `GLOW_TEXT[tone]` | A figure that matters, beside a status or accent text color. |
| `neon-text`, `neon-border`, `accent-glow` | `glow-text-primary`, `glow-accent` | |
| `MeterBar` glow | `FxMeter` | Lights by itself past the warning threshold. |
| `animate-page-in` | `PageItem` | Each block of a page. |
| `scan-sweep` | The same class | A row as it arrives. Keying a row on its status makes it sweep again when the status changes. |
| `animate-halo`, `animate-pulse` on a dot | `HaloDot`, `animate-halo`, `fx-pulse`, `Badge dot` with `fx-badge-pulse` | A live or failing state. The shared `StatusDot` already pulses for live states. |
| Hover rail on a table row | `fx-rail` on the `<tr>` | Table rows. |
| Bus line between stations | `fx-bus` | See `SystemBus` in Mission Control. |
| `ScanAnimation` and its scan line | `ScanPanel`, `fx-scanline` | Fleet scans. `/cron` and `/skills` use it. |
| `glitch` | `fx-glitch` | Error and not-found states. The module's own already use it. |
| `cursor-blink`, `animate-flicker`, `draw-stroke` | `fx-cursor`, `animate-flicker`, `fx-draw` | Small signals. |
| `motion/react` | CSS. Do not add `motion`. | |
| Fleet map's canvas | Port it to `pages/fleet/fleet-map/`. Read colors with `readThemeColors` from `@lib/theme-colors` and stop its frame loop when `useReducedMotion()` is true. | Fleet package. |

Shared effects and navigation:

| Effect | Status |
| --- | --- |
| Fleet map canvas | Fleet package. |
| Sidebar hover sheen and spring indicator, breadcrumb cursor | In the shell. |
| Toast slide-in and progress bar | `src/components/toast`. |
| Command palette | `src/components/command-palette`, for screens across every product. Record search covers nodes, detected Hermes installations and profiles, and HiveSkills when installed. |
| Notification bell | Replaced by the suite inbox, `src/modules/inbox`, which merges every product's event feed. Magnus's own read flags still apply to its events. |
| `text-glow`, `glow-pulse`, `scanline-scroll`, `neon-border`, `accent-glow` | Defined in the old CSS, used by nothing there. |

Rules for anything you add to a page:

- Render a `Drawer` or `ConfirmDialog` outside any element with a transform, filter or running animation, or it
  will be positioned inside that element. `PageItem` is safe once its arrival has finished; `nodes/page.tsx` shows
  the usual shape, with them last in the page.
- CSS animation is fine and costs nothing. A timer or a request exists only to refresh real data, never for a
  visual. `useMagnusResource` with `pollMs` is the way to poll. The walkthrough waits for the network to be quiet, so
  a request made for looks would hang it.
- Anything driven by script checks `useReducedMotion()`. CSS is switched off for you by `styles/base.css`.
- Use theme tokens only. For SVG attributes, use `TONE_COLOR` from `effects`.
- Use theme tokens for glows and durations: `--glow-accent`, `--duration-slow` and so on.
- An effect that two pages need belongs in `effects/`. Ask in your report rather than editing it.

## Commands and confirmations

Viewing a page never runs anything on a host. A probe or a scan that reaches a node is a `POST`, and it waits for a click,
even when the old console ran it on arrival: `useMagnusResource(load, [], { enabled: false })`, then `refresh()`. An action
that changes a host or cannot be undone asks first, with `ConfirmDialog`, or `ActionConfirm` from `ui/action-confirm` when
it deletes nothing. From inside a `Drawer`, hide the drawer while asking, or both trap the keyboard.
`command-safety.test.tsx` holds this to account.

## Streams and rate limits

`EventSource` cannot send the bearer token, so read a stream with `openStream`:

```ts
const stream = openStream({ path: '/logs/stream', query: { levels: 'error' }, onEvent: ({ event, data }) => { /* JSON.parse(data) */ }, onState: setState });
// stream.close() in the effect's cleanup
```

It reconnects with a fresh token, backs off, stops on logout and gives up on 403 and 404. Only open a stream after an
operator's action, such as a Live button, or after `STREAM_DWELL_MS` as `live/use-live-events` does, so a stream does
not take one of the browser's connections while the first page loads. The band above every page shows the stream's
real state: Recent while waiting, then Connecting, Live, Reconnecting or Not live.

The server allows each subject 20 `/hermes/*` and 30 `/orchestra/*` requests a minute. `api/rate-gate` makes requests
wait rather than exceed that. Poll those paths with `HERMES_POLL_MS` or slower, or pages will feel slow.

Safe reads repeat once after step-up, in the transport. Mutations are never repeated: the error has
`retryAfterStepUp`, and its message asks the operator to submit again. Do not add retries.

## The web terminal

It lives in `pages/fleet/node-detail/terminal/`, and node detail is the only place that offers it. The controls show only
when `session.capabilities.terminal` is true. `gateway.ts` is its API, `session.ts` its logic and `terminal-panel.tsx` its
lazy chunk, the only file allowed to import xterm. Output from a node goes to xterm as bytes and nowhere else. Never render
it as HTML, log it, or load an xterm addon that reaches the clipboard or opens links.

## Contracts

`contracts/magnus` is a verified copy of an export from Magnus, checked by `npm run check:contracts`. To take a
newer one:

```bash
# In Magnus
npm run contracts:browser -- --output ./output/magnus-browser-contracts
# In HiveXUI
npm run contracts:magnus:import -- <path to that directory>
```

Then run the checks. Importing the contract brings all of it, so import it only from inside this module: never from
`nav.ts`, `paths.ts` or `routes/`, which the main chunk loads.
