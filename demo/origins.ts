// Where the two demos are served. Each links to the other, so a visitor can walk from the Ops
// server to an Agent server and back. Set both when building for other addresses.
const read = (value: unknown, fallback: string) => (typeof value === 'string' && value ? new URL(value).origin : fallback);
export const OPS_ORIGIN = read(import.meta.env.VITE_DEMO_OPS_ORIGIN, 'https://demo-ops.hivemagnus.com');
export const AGENTS_ORIGIN = read(import.meta.env.VITE_DEMO_AGENTS_ORIGIN, 'https://demo-agents.hivemagnus.com');
/** The Agent server the demo Ops server has joined: the name its sign-in client carries. */
export const AGENT_SERVER = 'agents-east';
export const AGENT_CLIENT = `hivexui-agents--${AGENT_SERVER}`;
