/*
 * TREK's MCP endpoint, read by a machine client (ADR-019): the token is asked with the
 * endpoint's public address as `resource`, one session is kept and opened again only when
 * TREK says it is gone (it drops the oldest of a user's twenty), and every request says it
 * came over https, or TREK redirects an internal one. Nothing here logs what TREK answers.
 */
import { z } from 'zod';
import type { Get } from '../scripts/weather';

/** Asked by name, so the token can never write whatever the client was given. */
const TREK_SCOPES = 'trips:read places:read reservations:read budget:read todos:read journey:read';
/** Asked too, and left out for good when TREK refuses the grant of it: a client made before it existed
 *  holds no such scope, and TREK then turns the whole request away (`invalid_scope`, 400). */
const COLLAB_SCOPE = 'collab:read';

const TIMEOUT_MS = 10_000;

export interface TrekConfig {
  /** Where to reach TREK, e.g. `http://trek:3000`. */
  url: string;
  /** The MCP endpoint's public address, which the token must name. */
  resource: string;
  clientId: string;
  clientSecret: string;
}

/** JSON, or an error that does not quote what was read, as the parser's own would. */
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error('not JSON');
  }
}

const grantSchema = z.object({ access_token: z.string().min(1), expires_in: z.number() });
const answerSchema = z.object({
  id: z.number().optional(),
  result: z.unknown(),
  error: z.object({ message: z.string() }).optional(),
});
const resourceSchema = z.object({ contents: z.array(z.object({ text: z.string().optional() })) });
const toolSchema = z.object({
  isError: z.boolean().optional(),
  content: z.array(z.object({ type: z.string(), text: z.string().optional() })),
});

interface Token {
  value: string;
  until: number;
}

export function trekClient(config: TrekConfig, get: Get, now: () => number) {
  let token: Token | undefined;
  let granting: Promise<Token> | undefined;
  let session: string | undefined;
  let opening: Promise<string> | undefined;
  let lastId = 0;
  /** Whether the grant asked for, and so holds, `collab:read`. */
  let collab = true;

  const send = (path: string, init: RequestInit, headers: Record<string, string>): Promise<Response> =>
    get(new URL(path, config.url).href, {
      ...init,
      headers: { 'x-forwarded-proto': 'https', 'user-agent': 'khe-trips-reader/1', ...headers },
      // A redirect would carry the secret or the token to another address.
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

  const askToken = (scope: string): Promise<Response> =>
    send(
      '/oauth/token',
      {
        method: 'POST',
        body: new URLSearchParams({
          grant_type: 'client_credentials',
          client_id: config.clientId,
          client_secret: config.clientSecret,
          resource: config.resource,
          scope,
        }).toString(),
      },
      { 'content-type': 'application/x-www-form-urlencoded' },
    );

  async function grant(): Promise<Token> {
    let response = await askToken(collab ? `${TREK_SCOPES} ${COLLAB_SCOPE}` : TREK_SCOPES);
    if (collab && response.status === 400 && (await response.clone().text()).includes('invalid_scope')) {
      // The client holds no Collab scope: read without it, and do not ask again, if that grant is given.
      const without = await askToken(TREK_SCOPES);
      if (without.ok) {
        collab = false;
        response = without;
      }
    }
    if (!response.ok) throw new Error(`token: HTTP ${String(response.status)}`);
    const granted = grantSchema.parse(parseJson(await response.text()));
    // Renewed a minute early.
    return { value: granted.access_token, until: now() + Math.max(granted.expires_in - 60, 30) * 1000 };
  }

  async function bearer(): Promise<string> {
    if (token && now() < token.until) return token.value;
    granting ??= grant().finally(() => { granting = undefined; });
    token = await granting;
    return token.value;
  }

  async function post(message: object, sessionId: string | undefined) {
    const used = await bearer();
    const response = await send(
      '/mcp',
      { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', ...message }) },
      {
        authorization: `Bearer ${used}`,
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        ...(sessionId ? { 'mcp-session-id': sessionId } : {}),
      },
    );
    return { response, used };
  }

  /** The answer with this id, from a JSON body or from an event stream. */
  async function answer(response: Response, id: number): Promise<unknown> {
    const text = await response.text();
    const messages = text.trimStart().startsWith('{')
      ? [text]
      : text.split('\n').filter((line) => line.startsWith('data:')).map((line) => line.slice(5));
    for (const message of messages) {
      const parsed = answerSchema.parse(parseJson(message));
      if (parsed.id !== id) continue;
      if (parsed.error) throw new Error(parsed.error.message.slice(0, 100));
      return parsed.result;
    }
    throw new Error('no answer');
  }

  async function open(): Promise<string> {
    const id = (lastId += 1);
    const { response, used } = await post(
      {
        id,
        method: 'initialize',
        params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'khe-trips', version: '1' } },
      },
      undefined,
    );
    if (response.status === 401 && token?.value === used) token = undefined;
    if (!response.ok) throw new Error(`initialize: HTTP ${String(response.status)}`);
    const opened = response.headers.get('mcp-session-id');
    if (!opened) throw new Error('initialize: no session id');
    await answer(response, id);
    await (await post({ method: 'notifications/initialized' }, opened)).response.text();
    session = opened;
    return opened;
  }

  function sessionId(): Promise<string> {
    if (session) return Promise.resolve(session);
    opening ??= open().finally(() => { opening = undefined; });
    return opening;
  }

  /** One request on the kept session, asked anew once when TREK has dropped the token or the session. */
  async function request(what: string, method: string, params: object): Promise<unknown> {
    for (let attempt = 0; ; attempt += 1) {
      const current = await sessionId();
      const id = (lastId += 1);
      const { response, used } = await post({ id, method, params }, current);
      const { status } = response;
      if (status === 401 && token?.value === used) token = undefined;
      if ((status === 404 || status === 403) && session === current) session = undefined;
      if (attempt === 0 && (status === 401 || status === 403 || status === 404)) continue;
      if (!response.ok) throw new Error(`${what}: HTTP ${String(status)}`);
      return answer(response, id);
    }
  }

  return {
    /** One tool's answer, parsed from its JSON text. */
    async call(tool: string, args: Record<string, unknown>): Promise<unknown> {
      const result = toolSchema.parse(await request(tool, 'tools/call', { name: tool, arguments: args }));
      const text = result.content.map((part) => part.text ?? '').join('\n');
      if (result.isError) throw new Error(`${tool}: refused`);
      return parseJson(text);
    },

    /** One MCP resource, parsed from its JSON text. */
    async resource(uri: string): Promise<unknown> {
      const result = resourceSchema.parse(await request(uri, 'resources/read', { uri }));
      return parseJson(result.contents.map((part) => part.text ?? '').join('\n'));
    },

    /** Whether the token holds `collab:read`; false once TREK has refused the grant of it. */
    async canCollab(): Promise<boolean> {
      await bearer();
      return collab;
    },

    /** A file TREK serves without a login, so it is asked without the token. */
    file(path: string): Promise<Response> {
      return send(path, { method: 'GET' }, {});
    },
  };
}
