# HiveXUI

HiveXUI gives Hive operators and Agent server users a browser console for their installed services.

![Hive installation overview in the browser console](https://hivemagnus.com/captures/hive-overview.webp)

**Try it on its own.** HiveXUI needs a configured product API. For a local example, [start the Cindertrace demo](https://github.com/HiveMagnus/Cindertrace#install).

**In Hive 4.** Ops and Agent servers each serve their own edition. Both use Ops for sign-in.

[Hive:Magnus](https://hivemagnus.com/) · [HiveXUI guide](https://hivemagnus.com/guides/hivexui.md)

## How the console connects

It is a static React application. Every operation goes to the
owning product's API with the signed-in user's own credentials. Products keep their independent
APIs and can still run without it.

It is one product in the [Hive:Magnus](https://github.com/HiveMagnus/Hive) suite. The
[Hive installer](https://github.com/HiveMagnus/Hive#readme) deploys tested combinations of the
suite's products.

This project was extracted from Hive with its migration history and client protocols intact.
`provenance.json` records the source revision and original file hashes.

## Modules

The sidebar has one section per installed product, named by what it does with the product's name
beneath, plus Hive and System.

| Section | Runtime key | What it covers |
| --- | --- | --- |
| Hive | | Installation overview; Inbox, the HiveEvent feeds of every installed product (also the header bell); Incidents across Emberpath, Oathweave and HiveMem; the setup checklist for administrators (opened from the header nudge); and Agent 360 at `/agents`, one agent's view across Magnus, HiveMem, Studio, Cindertrace, Emberpath and HiveSkills (opened from agent links) |
| Oathweave | `oathweave` | Overview, account security (password change, your own sessions, passkeys, MFA, recovery, consent and step-up), users, roles, service accounts, clients, sessions, system users, security and audit |
| Oathweave: Actors (Suite) | `oathweave`, `emberpath`, `hivemem` | Agent enrollment. Needs all three products, because each enrollment links all three |
| Oathweave: Actors (Ops) | `oathweave` | Select an active Agent server to review explicit subject roles. Links open with your own access on that server. Enter the ID of an existing HiveMem workspace you administer. The implicit default workspace cannot be used. Oathweave coordinates credentials for Emberpath and HiveMem. For a partial or uncertain result, review the existing actor, recover the receipt and resume the recorded operation. Switching servers clears the form and receipts. |
| Emberpath | `emberpath` | Routers, providers, routing, testing, traces, API keys and audit log |
| HiveMem | `hivemem` | Memories, memory operations, workspaces and opt-in engineering memory |
| HiveSkills | `hiveskills` | Skills catalogue, immutable releases, assignments, agent targets, distribution receipts, deployment jobs and registry audit; Signatures: pinned publisher and revocation keys, each release's signature status, the signed revocation list and the transparency log head (registry administrators) |
| Embermend | `embermend` | Recommendations, with their findings, evidence and jobs; readiness, accepted risk, assessment profiles, auto-remediation policies, schedules, source scans and the audit export |
| Cindertrace | `cindertrace` | Security cases, entities, events, evidence, sources, policies, audit and approval controls, and the investigation lab when HiveXUI is a lab's UI (see Cindertrace sign-in below) |
| ChatterMost | `chattermost` | Channels, DMs, threads, files, search, message editing, reactions, realtime refresh and administration. Invite redemption is at `/signup` |
| Magnus | `magnus` | Fleet, operations, provisioning, Hermes Agent, Ardent and Codex pages at `/fleet`, and a web terminal on node detail where a fleet gateway is deployed |
| Studio | `ardentstudio` | Ardent Project Studio: Projects and Gallery open a fullscreen page at `/studio`. Needs at least one Ardent agent in Magnus |
| System | | API docs and settings |

Cindertrace's [investigation lab](https://github.com/HiveMagnus/Cindertrace/blob/main/docs/INVESTIGATION-LAB.md)
is a separate disposable installation that rejects Oathweave settings. HiveXUI serves it in local
mode (below) and adds the Lab tab only when the connected Cindertrace reports its lab enabled.

[Magnus operator coverage](src/modules/magnus/PORTING.md) maps the former standalone
dashboard to Fleet, Oathweave and Cindertrace. The separate SSH proxy for the embedded
Hermes dashboard is retired. The Magnus Control API remains usable on its own.
Cindertrace standalone installations and its lab serve HiveXUI in local mode.

Synthetic browser renders do not establish backend authorization or workflow parity. See the
[releases](https://github.com/HiveMagnus/HiveXUI/releases) for what has been published.

## Theme

The UI has a dark and a light theme. By default it follows the operating system's
`prefers-color-scheme`; the theme button in the top bar (System, Light, Dark) pins one, and the
choice is remembered in that browser. Dark is the Magnus look: near-black surfaces, neon cyan and
magenta, glowing status colors, a grid and scanlines. Light keeps the same voice (mono uppercase
headings, corner brackets, the grid) on cool paper-white surfaces:

| Role | Light | Dark |
| --- | --- | --- |
| Page, panel, raised surface | `#f3f5f9`, `#fbfcfe`, `#ffffff` | `#000000`, `#06060d`, `#0a0a14` |
| Text, secondary text | `#1d2032`, `#4f546e` | `#e0e0ec`, `#9496b6` |
| Accent (actions, links, focus, headings) | deep cyan `#006b7d` | neon cyan `#00e5ff` |
| Signal (active data, unread counts) | deep magenta `#b0005a` | magenta `#ff006e` |
| Success, warning, danger, info | `#08702f`, `#8a5300`, `#c4102e`, `#0060a8` | `#00ff41`, `#ffb300`, `#ff1744`, `#00b0ff` |

Light uses the dark theme's hues, deepened until each reads as text at WCAG AA on every surface and
on its own tint, with white labels on the solid colors. Glow becomes a faint tint, headings do not
glow, and there are no scanlines; the grid and the wash from the top stay, quieter. Both themes
follow `prefers-contrast: more` (secondary text at 7:1, stronger outlines, no glow or backdrop) and
forced colors (no backdrop or scanlines, system colors for state). `tokens.test.ts` checks the
contrast of every token pair in each theme and the accessibility suite runs every page in both.
[docs/THEME.md](docs/THEME.md) describes the tokens and components, and how a page adopts them.

## Build and run

Build with `npm ci --ignore-scripts && npm run build`; run the browser boundary
regressions with `npm test`. `Dockerfile` serves only compiled assets as UID 101.
The web container has no application backend, database client, signing keys or
infrastructure credentials. Configure HTTPS and API routing in a separate ingress.

### Editions

Starting with the next release after 0.34.0, the release workflow publishes two images.
Read the **Ops edition** and **Agents edition** entries in the release notes and pin
the digest for each server. Automation that reads the former single `Image` entry
must select the matching edition. Existing full-image tags and digests stay in place.

Use `HIVEXUI_EDITION` for a source build or the `EDITION` build argument for Docker.

| Edition | Name shown | Screens | Image |
| --- | --- | --- | --- |
| `suite` | HiveXUI | Legacy test and recovery builds | Previous `hivexui` digests only |
| `ops` (default) | Hive:Magnus Ops | Installation, Setup, Software, Incidents, Agent servers, Magnus, Studio, Oathweave, Actors, Embermend, Cindertrace | `hivexui-ops` |
| `agents` | Hive:Magnus Agents | Installation, Setup, Software, Emberpath, HiveMem, HiveSkills, ChatterMost | `hivexui-agents` |

Agent 360, Search, the Inbox, API Docs and Settings are in every edition, each over the products
its edition has. A product outside the edition never shows, even when `runtime.json` configures it.

```bash
npm run build                          # Ops, into dist/
HIVEXUI_EDITION=agents npm run build   # Agents, into dist/
npm run check:editions                 # build Ops and Agents into dist-editions/ and check their size
docker build --build-arg EDITION=agents -t hivexui-agents .
```

An existing full-edition installation should keep its exact digest until the operator
has verified the two destinations, enrollment and credential recovery. For standalone
Cindertrace use the product's managed upgrade. Preserve its local sign-in and gateway.
Do not repoint the old image tag or change authenticated runtime `mode: "suite"`.

For local Hive ingress tests, keep the image name and edition together. Build in this
checkout, then run the test from the matching Hive checkout with its ingress image.

| Test | Build here | Selection in Hive |
| --- | --- | --- |
| Ops ingress | `docker build -t hivexui-ops:candidate .` | `HIVEXUI_TEST_IMAGE=hivexui-ops:candidate npm run test:suite:ingress` |
| Full compatibility and mixed Oathweave/Emberpath fixtures | `docker build --build-arg EDITION=suite -t hivexui:candidate .` | Keep the fixture's default `hivexui:candidate` |

For a local full build without Docker, run `HIVEXUI_EDITION=suite npm run build`.

Each edition is a folder under `src/editions` with the same files: its route table, its names and
the few places where shared code reaches into one product. Shared code imports them as
`@edition/<file>`, so a bundle holds only its own edition's pages. The build fails when a bundle
holds a page its edition must not have (`src/editions/boundary.ts`).

Hive 4 installs these editions: a tenant runs the Ops edition on its one Ops server and the Agents
edition on each Agent server (`./hive.sh install --kind ops` or `--kind agents`). On the Ops
server, **Agent servers** creates join tokens, approves join requests and assigns access. An Agent
server's UI signs in through the Ops server (see [runtime.json](#runtimejson)). For a historical Hive 3
installation, keep the original full image, signed controller, configuration and backup together.
The [Suite 3 split procedure is retired](https://github.com/HiveMagnus/Hive/blob/v4.3.0/deployment/SPLIT_MIGRATION.md).
A new tenant needs fresh Ops and Agent installations.

### runtime.json

Mount a public `/usr/share/nginx/html/runtime.json` in the static container.
For the default Ops image, list the installed Ops products and their registered clients.
This minimal example enables Oathweave and Magnus.

```json
{
  "schema": 1,
  "edition": "ops",
  "mode": "suite",
  "products": {
    "oathweave": "/api/oathweave",
    "magnus": "/api/magnus"
  },
  "identity": {
    "issuer": "https://identity.example.com",
    "apiPrefix": "/api/oathweave",
    "clients": {
      "oathweave": "hivexui-oathweave",
      "magnus": "hivexui-magnus"
    }
  }
}
```

An optional top-level `"edition"` (`"suite"`, `"ops"` or `"agents"`) names the edition the
installation serves. A UI built as another edition then refuses to start and says which edition it
is, so an Ops server cannot come up with the Agents UI by mistake. Without it, any edition starts.

Write `"edition"` only for an `ops` or `agents` installation. A `suite` installation's
`runtime.json` must not carry it: every HiveXUI image older than this field reads `runtime.json`
strictly and refuses to start on a key it does not know, so a suite installation that carried
`"edition"` could not roll back to an earlier image. Keep each configuration with its matching edition.

An optional `"trial": true` marks a trial that runs both servers on one machine. Every screen, sign-in
included, then says that they share the machine and are not isolated. Leave it out everywhere else:
an image older than this field refuses to start with it.

The Agents edition does not support local mode (`"mode": "local"`): local sign-in is Cindertrace's,
and Cindertrace is on the Ops server. An Agents UI given a local `runtime.json` refuses to start and
says so, and it never offers the recovery sign-in.

A linked Agent server sets `identity.linkedInstallationId` to its approved Oathweave installation
ID and points `identity.issuer` to the Ops issuer. Set every configured product's public client
to `hivexui-agents--<installationId>`. The UI redirects to the Ops sign-in portal, accepts its
registered `/auth/callback` code, and keeps the rotating refresh token and scoped product
credentials in memory. The Agent ingress relays only the OAuth endpoints used by this browser
flow. Ending the Ops session ends Agent access.

When Ops sign-in lives on a different HTTPS origin from the issuer, set
`identity.authorizationOrigin` to that portal origin. It must differ from the
Agent console's own origin. The issuer still controls token verification.
Register each console's exact callback before serving the Agent UI at an additional
origin.

Register every selected public client and its exact
`https://hivexui.example.com/auth/callback` redirect URI in Oathweave. Configure
resource permission ceilings and reviewed product-account links in each backend.
List only the products the installation has; every key is optional. The optional
`enrollmentInstallationId` is sent as `installationId` on Actors enrollment requests.
Runtime JSON contains public endpoint/client identifiers only. Never put bearer
credentials, infrastructure keys or passwords in it.

Suite runtime requires an Oathweave identity configuration and a public client for
each configured product. A missing runtime file or missing identity fails before
sign-in. HiveXUI signs in only through Oathweave (or, in local mode, Cindertrace's own
store): no product ever receives a person's password. A `mode: "legacy"` runtime, which used to
sign in with a password through Emberpath's native console API, now shows **Configure Oathweave
browser sign-in** instead of a sign-in form: add the `identity` block above (the installation's
`IAM_BROWSER_ISSUER`, its Oathweave API prefix and a public client per product) and reload. The
legacy `links.magnus` runtime key is validated and stripped when reading older configurations. New installations use local Fleet navigation.

### Re-authentication (step-up)

A product that needs a recent sign-in before a sensitive action answers `403 STEP_UP_REQUIRED`.
HiveXUI then re-authenticates as an OpenID Connect round trip in the page, so the pending action
never leaves memory:

1. For Emberpath, `POST /api/emberpath/auth/step-up/challenge` hands out a single-use nonce (other
   products get a random one).
2. HiveXUI asks Oathweave to authorize the product's public client with `prompt=login`, S256 PKCE,
   that nonce and a new state. Oathweave answers `LOGIN_REQUIRED` with a login ticket.
3. **Verify your identity** offers **Verify with a passkey** (a user-verified passkey alone, for
   passkey-only accounts) and the password with the authenticator code or a passkey. Either goes
   only to Oathweave's own step-up endpoint, which re-authenticates the same session and user
   (Oathweave 2.7.0). An Oathweave with `IAM_PASSWORDLESS_PASSKEYS=false` answers
   `PASSWORD_REQUIRED` to a passkey alone; the dialog then asks for the password next time.
4. The same authorization is repeated with the ticket, and the code exchanged with the verifier.
   HiveXUI checks the ID token: signature, issuer, client, nonce, the same person (`sub`), an
   `auth_time` no older than the start, and `at_hash`.
5. Emberpath gets the ID token at `POST /api/emberpath/auth/step-up` and checks it again on the
   server. Every product's access token is then renewed, so each carries the new `auth_time` (Magnus
   checks it itself).

A read that was refused is repeated once; a refused change is not replayed, and the page says to
submit it again. Cancelling **Verify your identity** ends Oathweave's ticket
(`POST /oauth/authorize/cancel`), leaves the action undone and shows a dismissible notice.

### Sign-out

**Sign out** ends the ChatterMost cookie session, then the Oathweave session
(`POST /browser/logout`), then asks Oathweave whether a session is left (`GET /browser/session`).
The sign-in form appears, and the console's other tabs sign out, only after Oathweave answers that
there is none. A sign-out that is refused, gets no answer within 10 seconds or leaves a session
keeps the console open with **Sign-out failed. You are still signed in on this browser.** and
**Try signing out again**. Local mode does the same against Cindertrace. Every request to Oathweave
has a deadline (30 seconds), so a hung identity service reads as an outage, not as a spinner.

### Cindertrace sign-in (local mode and recovery)

Cindertrace's API has its own sign-in (`/api/v1/auth/local/*`, an HttpOnly `cindertrace_session`
cookie, its local administrator). HiveXUI uses it in two cases, and then shows only Cindertrace's
pages; no other product is reachable, and requests to unconfigured products are refused in the
browser:

- **Local mode**, for a standalone Cindertrace or its investigation lab:
  `{"schema": 1, "mode": "local", "products": {"cindertrace": "/api/cindertrace"}}`. It must name
  only Cindertrace and no `identity`. The page's origin must be Cindertrace's
  `DASHBOARD_PUBLIC_ORIGIN`, and `/api/cindertrace/*` must reach the API's `/api/v1/*`.
- **Recovery** on a suite installation with Cindertrace: the sign-in page offers **Oathweave
  unavailable? Cindertrace recovery sign-in**. The choice lasts for the tab (session storage holds
  the choice, never a credential) until **Return to Oathweave sign-in**. Cindertrace needs
  `CINDERTRACE_BROWSER_AUTH_ENABLED=true` and its local administrator, which the suite controller
  configures.

### Installed products

There are sections only for installed products. The Hive Registry, one installation's install
catalog, is the source of which products those are when it is reachable. `runtime.json` stays the
bootstrap, with API prefixes and OAuth clients, so a section shows only for a product that it
configures and the Registry lists. The UI reads the Registry's public `/api/registry` routes
anonymously. If they fail, send something unreadable or list no configured product, it follows
`runtime.json` and warns on the overview. The Hive overview, Incidents, API Docs and Settings cover
and call only installed products. A bookmark to an absent product opens the overview.

The setup checklist is the exception: it says what is still unfinished on the installation, so
nothing before sign-in reads it. Once an administrator is signed in, the UI reads
`/api/registry/v1/installation` again with the `hivexui-registry` client's token, takes the
checklist from that answer and forgets it at sign-out. A Registry that still includes `setup` in
its anonymous answer is used as it is and sent no token; one that refuses the token (401, 403 or
404) is asked once per sign-in, and the Setup page then says there is no checklist.

### Proser

Proser, the writing studio, has its own web app and sign-in, so it has no section here. When the
Registry lists it, the overview shows a Proser card with its status and an **Open Proser** link. An
operator registers it as a public externally managed product, for example with
`./hive.sh registry add proser --file proser.json`:

```json
{
  "displayName": "Proser",
  "description": "Writing studio for novelists",
  "links": { "documentation": "https://github.com/HiveMagnus/proser/blob/HEAD/README.md" },
  "public": true,
  "connection": { "nativeApis": { "web": "https://proser.example.com" } }
}
```

`nativeApis.web` is the app the card links to. The UI never calls Proser's own origin (its CSP
allows only its own), so the card says the Registry lists Proser and nothing more, unless the
ingress also routes Proser under a same-origin `browserPrefix` such as `/api/proser`. Then the
card reads Proser's anonymous readiness check, `browserPrefix + /api/readiness`, without a token or
cookie, and names the components that are not ready. Book counts are not shown: Proser's book list
needs a Proser session, and the UI holds no Proser credential.

### Installed software

`/?page=software`, for administrators, puts the signed release's pins beside what the hosts
report: each host's activation receipt against the release and manifest digest, and each
component's pinned version and image digest against the image its host last reported running
(`hive.sh` records host observations in the Registry). A digest that differs is flagged whatever
the version says. For Magnus it reads `GET /api/magnus/system/installation` (Magnus administrators):
the running version against the pin, whether it is a native npm install, and every dependency npm
resolved differently from the `npm-shrinkwrap.json` the Magnus package shipped. Host agents are
counted against the pinned version; they report no installed integrity yet.

The inventory is the Registry's only signed-in read. The UI enables it when the Registry's own
public product entry announces `inventory.v1` (Hive Registry 1.4.0), with the fixed Oathweave client
`hivexui-registry` and prefix `/api/registry`, so `runtime.json` does not name it (an older UI would
refuse the key after a rollback). An upgraded installation adds the client with
`./hive.sh console-clients add`.

## Click-through demo

`npm run build:demo` builds both consoles with made-up data and no server behind them, for a static
host. See [docs/DEMO.md](docs/DEMO.md).

## Credentials

Access tokens live only in memory; replacement credentials use the server-owned SSO cookie. Chat
exchanges a resource credential for a short native cookie and uses that cookie for attachments and
WebSockets. Nothing puts credentials in URLs or browser storage. Bearer-authorized API requests omit
browser cookies. Shared ingress must also strip Oathweave's SSO and refresh cookies from other
products and reject those products' attempts to set identity cookies; this also covers native
WebSocket and attachment requests that necessarily include cookies.

Recovery codes and MFA setup material stay in memory and disappear when dismissed or on navigation.

## Contracts

Contracts are browser-safe files owned by this checkout. They do not import a sibling backend. Their
provenance records the original public source revision. `npm run check:contracts` checks the
reviewed artifacts; each producer separately checks source/export drift. A released contract
publication and drift pipeline remains part of migration work.

Identity administration, account security and enrollment use a reviewed immutable Oathweave browser
export. Skills uses the equivalent owning-product export. These standalone Zod modules are pinned by
version and checksum, preserve native request refinements, and import only Zod.

Memory and workspace administration use the reviewed immutable HiveMem OpenAPI artifact in
`contracts/`, pinned by source revision and checksum with license and notice attribution. The check
covers provenance and generated browser validators, including URL and array limits.

The Hive Registry uses Hive's own browser contract export (`services/hive-registry/src/browser-contract.ts`),
vendored unchanged as `contracts/hive-registry/browser.ts` (version 6). The administrator inventory
contract is vendored as `contracts/hive-registry/inventory.ts` (version 2). Both are pinned by
source revision and checksum. They accept Hive 3.x responses and describe installation kinds,
tenants and linked Agent servers for Hive 4.

Proser's anonymous readiness answer is `contracts/proser-readiness.ts`, written from Proser's public
readiness view (`ProserFactory/src/api/readinessView.ts`) and pinned by source revision and
checksums in `contracts/proser-readiness.provenance.json`. It imports only Zod.

Models, routing policies and revisions, inference tests and previews, client-key management and
quota usage, telemetry and traces, audit, settings, API docs and Codex authorization use Emberpath's
reviewed browser-safe request and response contract export. The check verifies its exact source
checksum, public provenance, product version and immutable source revision. Request types and runtime
validation come from that vendored artifact, including the distinct model read-to-write conversion.
The original Apache license and notice are retained in `notices/`.

## Module notes

### Memory

Memory browsing sends the native `offset` query parameter. Every dashboard response is validated
before browser aggregation. Memory writes, queue administration and workspace ownership are checked
independently; the owning API enforces them when UI controls are bypassed. Archived workspace
IDs remain reserved, and restoration preserves existing ownership, membership and stored memories.

Open **Memories → Open memory operations** for session creation, metadata editing, current memory
history, source-cited context/chat and session archival; workspace webhook creation, editing,
archival, signing-secret rotation, test emission and paginated delivery history; graph neighborhoods,
entities, relations and source evidence; unresolved conflict review; consolidation
scheduling/history; and queue inspection, run, retry and pre-execution cancellation. The workspace
selector limits each operation. Product scopes govern reads and mutations independently; HiveMem also
checks current ownership and workspace permissions when UI controls are bypassed.

The module consumes HiveMem's owned OpenAPI snapshot and generated browser schemas. It calls product
APIs directly using the resource token held in memory. Webhook signing secrets are submitted only to
HiveMem and cleared from the form on success; existing secrets are never returned. Tests emit to all
enabled endpoints owned by the caller in the selected workspace. Delivery acceptance means queued,
with actual HTTPS outcomes visible in history. Consolidation uses an explicit durable operation ID
and retains that ID for retry after a failed response. Check the original queue record before
creating replacement work after a browser reload.

Deep links use `?page=memories&memoryTab=sessions&workspace=default` (also `webhooks`, `graph`,
`conflicts`, `consolidation`, `queue`, `review`); optional `session` and `webhook` IDs reopen permitted
records. Disabled operations explain the missing product permission. These workflows do not certify a
production migration or enable cutover.

### Review and inference

In Memory operations, open **Review and inference**. Inspect a memory in the selected
workspace and request suggestions. A human reviewer with `memories:review` can record
a decision against the exact evidence. The source memory stays unchanged.

The server lists available operations. Comparison needs `inference:compare`. Select two
to four permitted aliases and confirm sending the typed prompt. Image descriptions need
`inference:media` and accept a PNG or JPEG up to 512 KiB. Explicitly consent to sending
the chosen image to the displayed provider. HiveMem stores its description with the
reference. Removing the reference deletes that description. These actions use Emberpath
and require separate server configuration and memory access.

Keep the reference ID to reopen a description after reloading. In the original workspace,
enter the ID in **Saved image reference** and select **Open saved description**. If the
response was interrupted, check for a saved result before retrying. This read uses no
provider. **Close reference** leaves the record intact. **Remove reference** asks for
confirmation and requires write access.

### Engineering memory

In the suite or Agents console, open **Agent memory → Engineering memory**. Select an
enrolled project to review its source references, retention period, task checkpoints and
lesson revisions. Private projects are local-only and also require an explicit `engineering:private` grant. HiveMem must grant
`engineering:read` explicitly and authorize the project and workspace. Ordinary memory
search does not include these records.

Reviewers can amend a pending convention, approve or reject a proposal, or withdraw an
approved lesson. Proposing a replacement convention also requires write permission.
It stays pending until reviewed. Repair corrections require new regression evidence
from the local adapter. Administrators with explicit engineering admin permission can
erase a lesson or forget a checkpoint. Each action checks the displayed project revision.
After a conflict or an unconfirmed save, refresh the evidence before deciding again.

Inspect the saved next step, blockers and outstanding approvals before selecting a task
in the configured local adapter. The browser cannot validate the current Git worktree.
The adapter checks for changed files and intervening commits before resuming.

### Chat

Chat invites are redeemed at `/signup`, the one page that needs no sign-in. It creates a
native ChatterMost account for Mattermost-compatible apps through the product's public signup route.
Using chat in the UI also needs an Oathweave account with `chattermost:session` and a reviewed
entry in `OATHWEAVE_CHAT_IDENTITIES_JSON`; redeeming an invite creates neither, and nothing matches
accounts by name or email.

Chat administration is available to the effective ChatterMost system administrator through **Open
administration**. Task sections cover native users, invitations, password/session recovery, reviewed
test cleanup, privacy, custom emoji, supervision decisions and history, agent policy
registrations/simulation, Hermes health and bot credentials. Administrative APIs enforce
authorization independently. The policy simulator displays the product's preview; it does not certify
an agent's actual authority.

Deep links add `chatAdmin=users`, `system`, `supervision`, `agents` or `hermes` to `?page=chat`. Bot
credential changes require the released caller-bound receipt capability. Create only refuses existing
usernames; identity edits preserve tokens. A non-secret, administrator-bound operation ID is saved in
session storage before a mutation. Interrupted requests are reconciled through a read-only receipt
and are never automatically repeated. A missing receipt holds further credential changes for review.
Revealed bot tokens and invitation codes stay in memory and clear on section changes, page hiding,
timeout or explicit clearing. If a token response is lost, acknowledge the committed receipt before
explicitly rotating a replacement and updating the owning agent's protected configuration.

### Magnus

To register a node on a Hive server with shared HTTPS callbacks, choose **Hive server**
and enter the enrolled Agent server HTTPS origin or the Ops management origin. Include
the console port when it differs from 443. Check the displayed host and port before
submitting. Configure the signed callback relay on that installation. For an existing
binding, use the Hive controller's reviewed migration instead of registering again.
Choose **Independent machine** for a node without a Hive installation. Its direct
management port defaults to 4100.

With `magnus` in `products`, the fleet pages are the module at `/fleet`, signed in through Oathweave
like every other product. See `src/modules/magnus/PORTING.md`.

The module reads Magnus per-node credentials from Magnus 3.0.0 through Magnus 5.2.0. The vendored browser
contract comes from Magnus 5.2.0 at `e81369378627409170a18a0be5c58bbe25387c50` and includes reviewed Lucent provisioning,
the Emberpath client key routes and the captured-skill review routes.
Nodes has a Node key column and, for
administrators and operators, a Node credentials panel: the `NODE_AUTH_MODE` in force and whether it
was set or is the default (`enforce` since Magnus 3.0.0), a warning for an explicit, deprecated
`compat` or `warn`, the server key and its rotation, and each blocker of enforce with what to do.
Node detail has a Node credential card where administrators list and revoke a node's keys, and
administrators can approve or reject a key binding Magnus refused for its address. Reset stays disabled in enforce mode,
because Magnus refuses it there. Against a Magnus without per-node credentials all of this stays
hidden.

Node detail's Software revisions card reads Magnus 3.1.0's read-only software status
(`GET /api/v1/nodes/:nodeId/software`) when you press **Check versions** or **Read update cache**:
installed versions and the pending updates in the node's existing APT cache, with its refresh time.
It runs no command on the node. Against a Magnus server without the route (404) or a node agent
older than 3.1.0 (`SOFTWARE_STATUS_UNAVAILABLE`), the card says the status is unavailable and to
update Magnus and the agent; it never falls back to a shell command.

### Ardent Project Studio

With `ardentstudio` in `products`, the Studio entries open `/studio/*` as a fullscreen page outside
the UI shell, with its own top bar. You write a project brief, design a team and bind each role
to a Magnus-managed Ardent agent, talk to the team in a Conversation Room where replies stream live,
tune each agent in Agent Studio and review what it delivers. **Close Studio** (✕) returns to the
UI page it was opened from, kept in `history.state`, or to the suite home; Escape does not close
it. Each area has a **?** guide in the top bar.

Studio needs the ArdentStudio service at `/api/ardentstudio`, Magnus with at least one reachable
Ardent agent, HiveMem for project knowledge and Oathweave for sign-in. Creating an agent and applying
changes to one also need a Magnus ADMIN. [docs/STUDIO.md](docs/STUDIO.md) covers the routes, each
area's workflows, the room's agent states, the keyboard map, accessibility and known limits.

#### End-to-end tests

`npm run e2e` runs the Studio acceptance scenarios (`e2e/studio/*.spec.ts`: an adventure and a
research project, through the Studio API and in the browser, an agent's fleet lifecycle, the
node software card, the Ardent client SDK through Magnus, and console smoke checks of IAM users,
Memories, the Skills catalogue, sign-out and sign-in again and token renewal) against
a real stack built from the product checkouts next to this one: Oathweave, HiveMem, HiveSkills,
Magnus (server, PostgreSQL, Redis and one node agent in a systemd container that manages Ardent
gateways), ArdentStudio and the UI behind Hive's ingress configuration
(`../Hive/deployment/Caddyfile`). The lifecycle spec deploys an agent with New Agent in the Magnus
module, which Magnus enrolls in HiveMem as its own Oathweave service identity (the stack gives Magnus
no HiveMem token), installs the synthetic HiveSkills skill the bootstrap publishes from Agent Studio,
applies a model change from Agent Studio's draft, and watches Magnus renew the agent's HiveMem
credential: the stack issues one-hour credentials (`STUDIO_E2E_HIVEMEM_HOURS`), and the spec makes
one due and restarts Magnus, whose renewal job runs at start. The stack uses a fixture model in
`e2e/stack/model/server.mjs`, a deterministic OpenAI-compatible streaming server with scripted
replies and mission tool calls. The recovery test also arms a one-use fixture in the disposable
node’s Ardent user service. It stops that gateway on either side of a synthetic write, checks its
restart, verifies that the task waits for an operator, then confirms exactly one effect after
a repeated decision request. The fixture is never loaded by a product image. Every secret and
certificate is generated per run.

```bash
npm run e2e:stack -- up      # build the images (once), start, enroll the node, deploy two agents
npm run e2e -- --trace off   # the specs; they start the stack themselves when none is running
npm run e2e:stack -- down    # remove the stack's containers, volumes and run directory
```

Docker with Compose is required; without it the specs are skipped, so `npm run e2e` stays green
where Docker is unavailable. `STUDIO_E2E_REQUIRED=1` makes it a gate instead: missing Docker, a stack
that does not start (whose containers are then removed) and any skipped spec fail the run. This includes
scenarios declared with `test.fixme`. The
`Real-stack end-to-end` workflow (`.github/workflows/e2e-stack.yml`) runs it that way nightly and on
demand, building the stack from every product's default branch. The token renewal check waits out
one access token lifetime (15 minutes by default); `STUDIO_E2E_ACCESS_TTL=120` when starting a stack
sets Oathweave's lifetime to two minutes for a faster local run. The stack uses the compose project `studio-e2e`, publishes only the
UI on a free loopback port and keeps its state in `output/studio-e2e/`; screenshots go to
`output/studio-e2e-shots/` (or `STUDIO_E2E_SHOTS`). `STUDIO_E2E_PRODUCTS_ROOT` points at another
directory of checkouts, `STUDIO_E2E_MAGNUS_DIR` at another Magnus checkout,
`STUDIO_E2E_ARDENT_TGZ` at an Ardent package to stage on the node instead of one packed from
`../Ardent`, `STUDIO_E2E_REBUILD=1` rebuilds the images and `STUDIO_E2E_TAG` names their tag (default
`local`), so stacks built from different checkouts keep their own images. `STUDIO_E2E_KEEP=1` keeps a
stack the specs started. The bootstrap activates the node's Ardent-only scope over the evidence Magnus's
ADMIN API reports (`GET /resource-leases/enrollment/:nodeId/ardent-scope/evidence`). The stack needs
Magnus 3.0.0 or later and writes no shared node key (`NODE_MANAGER_SECRET`, `RESULT_SIGNING_SECRET`,
`COMMAND_RECONCILIATION_SECRET`) into the Magnus server's or the node agent's environment. The
bootstrap registers the node, and the stack binds the node's key with the one-time enrollment token
(`magnus-agent enroll --token-file -` in the node container, the token on standard input only).
Magnus starts with `NODE_AUTH_MODE` unset, so its start-up guard runs on every start, including the
restart in the lifecycle spec; the bootstrap checks that the node-credentials summary reports the
default enforce mode with no blocker. Magnus signs the decision that reconciles an Ardent action whose
outcome is unknown (from the Ardent installations page) with its server key. The node container runs systemd and
needs `CAP_SYS_ADMIN` in a private cgroup namespace; it never touches the host's cgroups.

### Sign-in portal

The central `/auth/authorize` portal accepts standard Code with S256 PKCE requests for explicitly
registered Oathweave public clients. It reuses sign-in, MFA and consent, validates state/nonce and the
configured issuer, and returns only the backend-issued code to the exact registered HTTPS callback.
The requesting application's backend retains its verifier and performs token exchange. It honours
OpenID Connect `prompt` (`login`, `select_account`, `consent`, `none`) and `max_age` (Oathweave
2.7.0): for `prompt=login`, `select_account` or `max_age` it asks Oathweave first, shows the sign-in
form when Oathweave answers `LOGIN_REQUIRED`, and repeats the request with Oathweave's login ticket.
**Cancel** returns `access_denied` to the application through Oathweave
(`/oauth/authorize/cancel`), and a declined consent and `prompt=none` errors go back the same way.
Those OAuth errors are sent only to the exact callback the request named, with its state and the
configured issuer. Unknown or repeated parameters and unsafe callbacks remain local errors; the
portal does not redirect errors to unvalidated targets. Authorization requests and one-use continuations live only in
memory and are invalidated on logout or session invalidation. Existing suite sign-in and UI deep
links retain their original behavior.

The portal serves other applications only. It refuses, without asking Oathweave, a request whose
callback is on the console's own origin or whose client is one the console signs in with (the
`identity.clients` of `runtime.json` and `hivexui-registry`): the console receives its own codes in
memory, never in an address. Register a separate Oathweave client for each application that signs
in through the portal. The image's access log records request paths without the query or the
referrer, so a code in a callback address is not logged.

**Sign in with a passkey** on the console sign-in form and the portal (normal and forced sign-in)
uses Oathweave's passwordless sign-in: a discoverable passkey with user verification required, no
password. It is offered when the browser supports WebAuthn, never on Cindertrace's local sign-in,
and disappears with a notice when Oathweave answers 404 (passwordless sign-in turned off).

## Community

Ask usage questions and share examples in [Hive Discussions](https://github.com/HiveMagnus/Hive/discussions).
For a reproducible bug, [open an issue in HiveXUI](https://github.com/HiveMagnus/HiveXUI/issues/new/choose).

### Proposing a generated runbook

From an anomaly, select an enabled rule and optionally a generated runbook revision.
Check the target and revision digest. The signed approval bridge presents the server's
fixed command and its recovery limits for the final decision. Editing the draft
invalidates approval. The execution list shows the plan, status and evidence.
The UI cannot grant execution permission or turn a draft into a runnable shell file.

### Agent access and inference policy

Open **Fleet → Ardent → Overview** or **Agent Studio → Capabilities** for a profile.
Both read the running profile's authenticated status through Magnus. The report
distinguishes configured service origins and credential purposes from the tools
selected on the last task in each context. Older runtimes have no report.
Native extensions share the profile process. Read-only Codex settings apply
to the model session and do not isolate these extensions.

In the Emberpath client-key editor, **Restrict inference** requires model and
provider allowlists in metadata. Include the resolved model. **Allow Jev shadow
classification** authorizes processing by an external service, even for local
model routes. Restricting either list or selecting metadata-only traces disables
that option. Update Emberpath before using the new metadata fields.
