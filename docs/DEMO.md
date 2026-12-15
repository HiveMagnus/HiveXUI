# The click-through demo

Both Hive consoles as released, with made-up data and no server. A visitor can open every page of an
Ops server, walk to an Agent server and back, sign out and in, and chat. Nothing is sent anywhere and
a reload starts again.

## Build and check it

```bash
npm run build:demo    # dist-demo/ops and dist-demo/agents
npm run e2e:demo      # builds both, then opens every page as a visitor would
```

Each folder is a static site for its own HTTPS origin. The host must serve `index.html` for unknown
paths and apply the `_headers` file in the folder (the format Cloudflare Pages reads), which sets the
content security policy and keeps the demo out of search results.

The two sites link to each other, so their addresses are fixed when they are built:

| Variable | Default |
| --- | --- |
| `VITE_DEMO_OPS_ORIGIN` | `https://demo-ops.hivemagnus.com` |
| `VITE_DEMO_AGENTS_ORIGIN` | `https://demo-agents.hivemagnus.com` |

To look at one locally, serve a folder with `node demo/serve.mjs`.

## How it works

`HIVEXUI_DEMO=1` makes `vite.config.ts` start the console from `demo/main.ts`. That file replaces
`fetch`, the upload request, the chat socket and chat picture addresses, then loads the normal
console. `demo/backend.ts` answers each request in the page. A service worker could do the same, but
browsers stop idle workers, which would lose the visitor's changes and the sign-in key part way
through, and some private windows have none.

- `demo/showcase.ts` holds the installation a visitor sees. Times are written around one fixed moment
  and moved to the present. `demo/showcase.test.ts` checks the answers against the product contracts.
- `demo/handlers.ts` holds the answers shared with the accessibility suite.
- A change the demo does not keep answers "Switched off in this demo. Nothing was changed."
- `window.hiveDemo.unanswered` lists reads nothing answered. The demo tests fail when it is not empty.

## Rules

- Product builds must not contain any of this. `demoModules` in `src/editions/boundary.ts` fails the
  build when one does.
- Use only made-up names, `example.com` or `example.internal` hosts and documentation IP addresses.
- A new page needs an answer in `demo/showcase.ts`, or `npm run e2e:demo` fails.
