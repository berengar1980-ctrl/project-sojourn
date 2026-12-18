import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { createOllamaProcess, discoverOllama, discoverGroq } from './ollama-process';

import { validateGroqKey } from '../../scripts/sojourn-ollama-transport.cjs';

const PREFIX = '/__sojourn/ai';
const LEASE_MS = 15_000;
const REQUEST_MS = 8_000;
const MAX_BODY_BYTES = 64_000;
const MAX_REPLY_BYTES = 32_000_000;

type RequestKind = 'state' | 'catalog' | 'diagnostics' | 'planning' | 'command';
interface Pending {
  id: string;
  kind: RequestKind;
  payload?: unknown;
  response: ServerResponse;
  timer: ReturnType<typeof setTimeout>;
  delivered: boolean;
}
interface Session {
  browserToken: string;
  accessToken: string;
  heartbeat: number;
  pending?: Pending;
  integrated: boolean;
  planner: ReturnType<typeof createOllamaProcess>;
}
function token(): string {
  return randomBytes(24).toString('hex');
}
function matches(request: IncomingMessage, expected: string): boolean {
  const value = request.headers.authorization ?? '';
  const a = Buffer.from(value);
  const b = Buffer.from('Bearer ' + expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
function local(request: IncomingMessage): boolean {
  const address = request.socket.remoteAddress;
  const host = request.headers.host ?? '';
  return (
    (address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1') &&
    /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host) &&
    !request.headers.forwarded &&
    !request.headers['x-forwarded-for'] &&
    !request.headers['x-forwarded-host']
  );
}
function sameOrigin(request: IncomingMessage): boolean {
  return (
    request.headers.origin === 'http://' + request.headers.host &&
    request.headers['sec-fetch-site'] === 'same-origin'
  );
}
function respond(response: ServerResponse, code: number, data: unknown): void {
  if (response.destroyed || response.writableEnded) return;
  response.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(JSON.stringify(data));
}
async function json(request: IncomingMessage, limit: number): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > limit) throw new Error('Request too large');
    chunks.push(buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function finish(session: Session, code: number, data: unknown): void {
  const pending = session.pending;
  if (!pending) return;
  delete session.pending;
  clearTimeout(pending.timer);
  respond(pending.response, code, data);
}
function queue(
  session: Session,
  kind: RequestKind,
  payload: unknown,
  response: ServerResponse
): void {
  if (session.pending) {
    respond(response, 409, { error: 'Another request is pending' });
    return;
  }
  const id = token();
  const timer = setTimeout(
    () => finish(session, 504, { error: 'Game tab did not answer' }),
    REQUEST_MS
  );
  session.pending = { id, kind, payload, response, timer, delivered: false };
  response.on('close', () => {
    if (session.pending?.id === id && !response.writableEnded) {
      clearTimeout(timer);
      delete session.pending;
    }
  });
}

/** Dev-server only. Browser activation and independent bearer credentials are mandatory. */
export function sojournAiBridgePlugin(): Plugin {
  let session: Session | undefined;
  let groqKey = process.env.GROQ_API_KEY ?? '';
  async function groqSettings(path: string, request: IncomingMessage, response: ServerResponse) {
    try {
      const config = await json(request, MAX_BODY_BYTES);
      if (!object(config)) throw new Error('Ungültige Groq-Einstellungen.');
      if (config.clear === true) groqKey = '';
      if (config.apiKey) groqKey = validateGroqKey(config.apiKey);
      const result = path === '/groq-models' ? await discoverGroq(config, groqKey) : {};
      respond(response, 200, { ...result, hasKey: Boolean(groqKey) });
    } catch (error) {
      respond(response, 400, {
        error: error instanceof Error ? error.message : 'Groq nicht verfügbar.',
      });
    }
  }
  function retire(): void {
    if (session) {
      session.planner.cancel();
      finish(session, 410, { error: 'Bridge disconnected' });
    }
    session = undefined;
  }
  async function browserRequest(
    path: string,
    request: IncomingMessage,
    response: ServerResponse
  ): Promise<void> {
    if (request.method !== 'POST' || !sameOrigin(request)) {
      respond(response, 403, { error: 'Only the same-origin game tab can manage the bridge' });
      return;
    }
    if (path === '/groq-settings' || path === '/groq-models') {
      await groqSettings(path, request, response);
      return;
    }
    if (path === '/ollama-models') {
      try {
        respond(response, 200, await discoverOllama(await json(request, MAX_BODY_BYTES)));
      } catch (error) {
        respond(response, 400, { error: error instanceof Error ? error.message : String(error) });
      }
      return;
    }
    if (path === '/activate') {
      const config = await json(request, MAX_BODY_BYTES);
      if (session) {
        respond(response, 409, { error: 'A game tab already owns the bridge' });
        return;
      }
      const integrated = object(config) && config.integrated === true;
      session = {
        browserToken: token(),
        accessToken: token(),
        heartbeat: Date.now(),
        integrated,
        planner: createOllamaProcess(),
      };
      respond(response, 200, {
        browserToken: session.browserToken,
        accessToken: integrated ? '' : session.accessToken,
      });
      return;
    }
    if (!session || !matches(request, session.browserToken)) {
      respond(response, 401, { error: 'Browser session expired' });
      return;
    }
    const current = session;
    current.heartbeat = Date.now();
    if (path === '/deactivate') {
      retire();
      respond(response, 200, { ok: true });
    } else if (path.startsWith('/planner-')) {
      await plannerRequest(path, request, response, current);
    } else if (path === '/poll') {
      const job = current.pending;
      if (job && !job.delivered) {
        job.delivered = true;
        respond(response, 200, { id: job.id, kind: job.kind, payload: job.payload });
      } else respond(response, 200, null);
    } else if (path === '/reply') {
      const result = await json(request, MAX_REPLY_BYTES);
      if (
        session !== current ||
        !object(result) ||
        !current.pending ||
        result.id !== current.pending.id
      ) {
        respond(response, 409, { error: 'Request expired' });
        return;
      }
      finish(current, result.ok === true ? 200 : 422, result.data);
      respond(response, 200, { ok: true });
    } else respond(response, 404, { error: 'Unknown browser route' });
  }
  async function plannerRequest(
    path: string,
    request: IncomingMessage,
    response: ServerResponse,
    current: Session
  ): Promise<void> {
    if (!current.integrated) {
      respond(response, 403, { error: 'Use integrated planner activation' });
      return;
    }
    try {
      if (path === '/planner-start') {
        const payload = await json(request, MAX_BODY_BYTES);
        if (session !== current) throw new Error('Bridge disconnected');
        if (current.planner.status().busy) throw new Error('Planner already running');
        current.accessToken = token();
        respond(
          response,
          200,
          current.planner.start(
            payload,
            'http://' + request.headers.host + PREFIX,
            current.accessToken,
            groqKey
          )
        );
      } else if (path === '/planner-cancel') {
        current.accessToken = token();
        respond(response, 200, current.planner.cancel());
      } else if (path === '/planner-status') {
        respond(response, 200, current.planner.status());
      } else respond(response, 404, { error: 'Unknown planner route' });
    } catch (error) {
      respond(response, 400, { error: error instanceof Error ? error.message : String(error) });
    }
  }
  async function route(request: IncomingMessage, response: ServerResponse): Promise<void> {
    if (!local(request)) {
      respond(response, 403, { error: 'Loopback only' });
      return;
    }
    if (session && Date.now() - session.heartbeat > LEASE_MS) retire();
    const path = new URL(request.url ?? '/', 'http://localhost').pathname.slice(PREFIX.length);
    if (request.method === 'GET' && path === '/health') {
      respond(response, 200, {
        protocol: 1,
        connected: Boolean(session),
        service: 'Sojourn AI Bridge',
      });
      return;
    }
    if (
      [
        '/activate',
        '/deactivate',
        '/poll',
        '/reply',
        '/ollama-models',
        '/groq-settings',
        '/groq-models',
      ].includes(path) ||
      path.startsWith('/planner-')
    ) {
      await browserRequest(path, request, response);
      return;
    }
    if (request.headers.origin || !session || !matches(request, session.accessToken)) {
      respond(response, 401, { error: 'Enable the bridge in the game and use its access token' });
      return;
    }
    const current = session;
    if (current.integrated && current.planner.status().phase !== 'running') {
      respond(response, 401, { error: 'Integrated planner is not running' });
      return;
    }
    if (request.method === 'GET' && ['/state', '/catalog', '/diagnostics'].includes(path)) {
      queue(current, path.slice(1) as RequestKind, undefined, response);
    } else if (request.method === 'POST' && ['/command', '/planning'].includes(path)) {
      if (!request.headers['content-type']?.startsWith('application/json')) {
        respond(response, 415, { error: 'Use application/json' });
        return;
      }
      const payload = await json(request, MAX_BODY_BYTES);
      if (current !== session) {
        respond(response, 410, { error: 'Bridge disconnected' });
        return;
      }
      if (
        current.integrated &&
        (!matches(request, current.accessToken) ||
          current.planner.status().phase !== 'running' ||
          (path === '/command' &&
            (!object(payload) ||
              ![
                'begin-ai-planning',
                'fail-ai-planning',
                'finish-ai-planning',
                'submit-ai-fleet',
              ].includes(String(payload.action)))))
      ) {
        respond(response, 403, {
          error: 'Integrated planner only permits fleet planning commands',
        });
        return;
      }
      queue(current, path === '/planning' ? 'planning' : 'command', payload, response);
    } else respond(response, 404, { error: 'Unknown bridge route' });
  }
  return {
    name: 'sojourn-local-ai-bridge',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (!request.url?.startsWith(PREFIX + '/')) return next();
        void route(request, response).catch(() =>
          respond(response, 400, { error: 'Invalid bridge request' })
        );
      });
      const expiry = setInterval(() => {
        if (session && Date.now() - session.heartbeat > LEASE_MS) retire();
      }, 5000);
      expiry.unref();
      server.httpServer?.once('close', () => {
        clearInterval(expiry);
        retire();
      });
    },
  };
}
