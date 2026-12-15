// The entry of a demo build (HIVEXUI_DEMO=1): the console as released, with its network calls
// answered in the page. The console reaches a server through fetch, one XMLHttpRequest upload path,
// the chat WebSocket and the address of a chat picture. Each is replaced before any of its code loads.
//
// It answers in the page rather than in a service worker: a browser stops an idle worker, which
// would lose the visitor's changes and the signing key part way through, and some private windows have
// no workers at all. In the page both last exactly until a reload.
import './banner.css';
import { BRAND } from '@edition/brand';
import { showBanner } from './banner';
import { createBackend, type DemoEdition } from './backend';
import type { ChatEvent } from './chat';
import { startSignedIn } from './sign-in';

const edition = BRAND.edition as DemoEdition;
const sockets = new Set<DemoSocket>();

const backend = createBackend(edition, {
  origin: location.origin,
  onChat: (event: ChatEvent) => sockets.forEach((socket) => socket.deliver(event)),
});
const ours = (url: URL) => url.origin === location.origin && (url.pathname.startsWith('/api/') || url.pathname === '/runtime.json');

const pageFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const request = new Request(input, init);
  const url = new URL(request.url);
  if (!ours(url)) return pageFetch(input, init);
  request.signal.throwIfAborted();
  if (url.pathname.endsWith('/events/stream') || /\/projects\/[^/]+\/(events|stream)$/.test(url.pathname)) return openStream(request.signal);
  const text = request.method === 'GET' || request.method === 'HEAD' ? '' : await request.text();
  const answer = await backend.answer(url, { method: request.method, json: () => JSON.parse(text || 'null') as unknown, form: () => new URLSearchParams(text) });
  // A real server takes a moment; without one, loading states would never be seen.
  await new Promise((done) => setTimeout(done, 40));
  request.signal.throwIfAborted();
  if ('bytes' in answer) return new Response(answer.bytes as BodyInit, { status: answer.status, headers: { 'content-type': answer.contentType } });
  return Response.json(answer.json, { status: answer.status });
};

/** A live event stream that stays open with nothing new on it. */
function openStream(signal: AbortSignal): Response {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('event: connected\ndata: {}\n\n'));
      signal.addEventListener('abort', () => controller.error(signal.reason), { once: true });
    },
  });
  return new Response(body, { headers: { 'content-type': 'text/event-stream' } });
}

/** Chat's socket. */
class DemoSocket extends EventTarget {
  static readonly CONNECTING = 0; static readonly OPEN = 1; static readonly CLOSING = 2; static readonly CLOSED = 3;
  readyState = DemoSocket.CONNECTING;
  onopen: ((event: Event) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onclose: ((event: CloseEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  constructor(readonly url: string | URL) {
    super();
    setTimeout(() => {
      if (this.readyState !== DemoSocket.CONNECTING) return;
      this.readyState = DemoSocket.OPEN;
      sockets.add(this);
      this.onopen?.(new Event('open'));
    });
  }
  deliver(event: ChatEvent) {
    this.onmessage?.(new MessageEvent('message', { data: JSON.stringify(event) }));
  }
  send() {}
  close() {
    if (this.readyState === DemoSocket.CLOSED) return;
    this.readyState = DemoSocket.CLOSED;
    sockets.delete(this);
    setTimeout(() => this.onclose?.(new CloseEvent('close')));
  }
}
window.WebSocket = DemoSocket as unknown as typeof WebSocket;

/** Uploads (src/lib/upload-progress.ts) answer like every other change: switched off. */
class DemoUpload {
  upload: { onprogress: ((event: ProgressEvent) => void) | null } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  responseType = '';
  withCredentials = false;
  status = 0;
  statusText = '';
  responseURL = '';
  response: ArrayBuffer | null = null;
  private method = 'GET';
  open(method: string, url: string) {
    this.method = method;
    this.responseURL = new URL(url, location.href).href;
  }
  setRequestHeader() {}
  getAllResponseHeaders() { return 'content-type: application/json\r\n'; }
  abort() { this.onabort?.(); }
  send() {
    void backend.answer(new URL(this.responseURL), { method: this.method, json: () => null, form: () => new URLSearchParams() }).then((answer) => {
      this.status = answer.status;
      this.response = new TextEncoder().encode('json' in answer ? JSON.stringify(answer.json) : '').buffer as ArrayBuffer;
      this.onload?.();
    });
  }
}
window.XMLHttpRequest = DemoUpload as unknown as typeof XMLHttpRequest;

/** Chat pictures (/api/chat/.../image and file previews) are loaded by the browser itself: draw one instead. */
const PICTURE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="#8b5cf6"/><circle cx="20" cy="16" r="7" fill="#fff"/><path d="M6 38a14 14 0 0 1 28 0z" fill="#fff"/></svg>')}`;
const picture = (value: string) => (ours(new URL(value, location.href)) ? PICTURE : value);
const setAttribute = HTMLImageElement.prototype.setAttribute;
HTMLImageElement.prototype.setAttribute = function (name: string, value: string) {
  setAttribute.call(this, name, name.toLowerCase() === 'src' ? picture(value) : value);
};
const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src')!;
Object.defineProperty(HTMLImageElement.prototype, 'src', { ...src, set(this: HTMLImageElement, value: string) { src.set!.call(this, picture(value)); } });

Object.assign(window, { hiveDemo: { unanswered: backend.unanswered } });
showBanner(edition);
if (edition === 'agents') startSignedIn();
await import('../src/main');
