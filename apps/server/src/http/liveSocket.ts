import type { Server } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';

/**
 * Limits for one LiveQuery connection (docs/plans/security-review-2.md, S23, S24).
 * Parse's own WebSocket server takes messages of up to 100 MiB and parses each
 * before checking anything, and lets one connection hold any number of
 * subscriptions. The web app sends messages of a few hundred bytes and holds
 * about twenty subscriptions on its busiest screen.
 */
export const LIVE_SOCKET_LIMITS = {
  /** Largest message, in bytes; `ws` closes the connection (1009) above it. */
  maxPayload: 64 * 1024,
  /** Subscriptions one connection may hold at once. */
  maxSubscriptions: 100,
  /** Messages one connection may send per minute before it is closed. */
  maxMessagesPerMinute: 300,
};

/** Parse LiveQuery's error code for a refused request (its `pushError`). */
const TOO_MANY_SUBSCRIPTIONS = { op: 'error', code: 155, reconnect: false };

/**
 * The part of a socket Parse LiveQuery uses (ParseWebSocketServer and
 * ParseWebSocket in parse-server): it reads messages through `onmessage`,
 * which lets this wrapper count subscriptions and drop what goes over the limit
 * before Parse sees it.
 */
export class GuardedSocket {
  waitingForPong = false;
  private readonly subscriptions = new Set<unknown>();
  private window = { start: Date.now(), count: 0 };

  constructor(
    private readonly ws: WebSocket,
    private readonly limits = LIVE_SOCKET_LIMITS,
  ) {}

  set onmessage(handler: (event: { data: string }) => void) {
    this.ws.on('message', (data, isBinary) => {
      if (isBinary) {
        this.ws.close(1003, 'Text messages only');
        return;
      }
      const text = Buffer.isBuffer(data) ? data.toString('utf8') : String(data);
      if (this.admit(text)) handler({ data: text });
    });
  }

  set onclose(handler: () => void) {
    this.ws.on('close', handler);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  on(event: string, listener: (...args: any[]) => void) {
    this.ws.on(event, listener);
    return this;
  }

  send(message: string) {
    this.ws.send(message);
  }

  ping() {
    this.ws.ping();
  }

  terminate() {
    this.ws.terminate();
  }

  close(code?: number, reason?: string) {
    this.ws.close(code, reason);
  }

  private admit(text: string): boolean {
    const now = Date.now();
    if (now - this.window.start >= 60_000) this.window = { start: now, count: 0 };
    if (++this.window.count > this.limits.maxMessagesPerMinute) {
      this.ws.close(1008, 'Too many messages');
      return false;
    }
    let request: { op?: unknown; requestId?: unknown };
    try {
      request = JSON.parse(text) as typeof request;
    } catch {
      return true; // Parse answers malformed messages itself.
    }
    if (request?.op === 'subscribe') {
      // Subscribing again under the same id replaces that subscription.
      if (
        !this.subscriptions.has(request.requestId) &&
        this.subscriptions.size >= this.limits.maxSubscriptions
      ) {
        this.ws.send(
          JSON.stringify({
            ...TOO_MANY_SUBSCRIPTIONS,
            error: 'Too many subscriptions on one connection.',
            requestId: request.requestId,
          }),
        );
        return false;
      }
      this.subscriptions.add(request.requestId);
    } else if (request?.op === 'unsubscribe') {
      this.subscriptions.delete(request.requestId);
    }
    return true;
  }
}

/**
 * Parse LiveQuery's `wssAdapter`: the `ws` server it would build itself, with
 * a message size limit, and each connection wrapped in a GuardedSocket. Parse
 * assigns `onListen`, `onConnection` and `onError` before calling `start`.
 */
export class GuardedWebSocketAdapter {
  onListen: () => void = () => {};
  onConnection: (socket: GuardedSocket) => void = () => {};
  onError: (error: unknown) => void = () => {};
  private wss: WebSocketServer | undefined;

  constructor(private readonly options: { server: Server }) {}

  start() {
    const wss = new WebSocketServer({
      server: this.options.server,
      maxPayload: LIVE_SOCKET_LIMITS.maxPayload,
    });
    wss.on('listening', () => this.onListen());
    wss.on('connection', (ws) => this.onConnection(new GuardedSocket(ws)));
    wss.on('error', (error) => this.onError(error));
    this.wss = wss;
  }

  close() {
    for (const client of this.wss?.clients ?? []) client.terminate();
    this.wss?.close();
  }
}
