// Chat in the demo: posts a visitor writes are kept until the page reloads, and the demo's agent
// answers once, saying what it is.
import { CHAT_CHANNEL, CHAT_ME, CHAT_POSTS, CHAT_USERS, type MockRequest, type Route } from './handlers';

type Post = (typeof CHAT_POSTS)['posts'][string];
/** What ChatterMost's socket would send. */
export type ChatEvent = { event: string; data: Record<string, unknown>; broadcast: Record<string, unknown>; seq: number };

const CHAT_AGENT = { ...CHAT_ME, id: 'cu00000000000000000000lea1', username: 'lead', email: 'lead@example.com', first_name: 'Lead', last_name: '', roles: 'system_user', is_bot: true, bot_description: 'Ardent agent on node-01' };
const PEOPLE = [...CHAT_USERS, CHAT_AGENT];

export function chatRoutes(now: () => number, send: (event: ChatEvent) => void, later: (work: () => void, ms: number) => void = (work, ms) => void setTimeout(work, ms)): Route[] {
  const posts: Record<string, Post[]> = { [CHAT_CHANNEL.id]: CHAT_POSTS.order.map((id) => CHAT_POSTS.posts[id]!) };
  let count = 0;
  const add = (channel: string, user: string, message: string, root: string): Post => {
    const at = now();
    const post: Post = { ...Object.values(CHAT_POSTS.posts)[0]!, id: `demo${String(++count).padStart(22, '0')}`, channel_id: channel, user_id: user, message, root_id: root, create_at: at, update_at: at, reply_count: 0 };
    (posts[channel] ??= []).unshift(post);
    return post;
  };
  const list = (found: Post[]) => ({ order: found.map((post) => post.id), posts: Object.fromEntries(found.map((post) => [post.id, post])), next_post_id: '', prev_post_id: '' });
  const answer = (channel: string, root: string) => later(() => {
    const reply = add(channel, CHAT_AGENT.id, 'This is a demo, so no model is running behind me. On your own Agent server I would answer here, using the model, memory and skills you gave me.', root);
    send({ event: 'posted', data: { post: JSON.stringify(reply), channel_type: 'O', sender_name: `@${CHAT_AGENT.username}` }, broadcast: { channel_id: channel }, seq: count });
  }, 900);
  return [
    ['POST', /^\/api\/chat\/api\/v4\/users\/(ids|search)$/, PEOPLE],
    ['GET', /^\/api\/chat\/api\/v4\/users\/(cu[a-z0-9]+)$/, (match: RegExpMatchArray) => PEOPLE.find((user) => user.id === match[1]) ?? CHAT_ME],
    ['GET', /^\/api\/chat\/api\/v4\/channels\/([^/]+)\/posts(\?.*)?$/, (match: RegExpMatchArray, url: URL) => list(url.searchParams.has('before') ? [] : posts[match[1]!] ?? [])],
    ['GET', /^\/api\/chat\/api\/v4\/posts\/([^/]+)\/thread$/, (match: RegExpMatchArray) => list(Object.values(posts).flat().filter((post) => post.id === match[1] || post.root_id === match[1]))],
    ['POST', /^\/api\/chat\/api\/v4\/posts$/, (_match: RegExpMatchArray, _url: URL, request: MockRequest) => {
      const body = request.json() as { channel_id: string; message: string; root_id?: string };
      const post = add(body.channel_id, CHAT_ME.id, body.message, body.root_id ?? '');
      answer(body.channel_id, body.root_id ?? '');
      return post;
    }],
  ];
}
