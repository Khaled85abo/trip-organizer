import express, { type NextFunction, type Request, type Response } from 'express';

/**
 * The largest request body `/parse` takes. Parse's default is 20 MB, parsed
 * before the app id, the session or any rate limit is checked: four such
 * bodies of `[{},{},…]` took 1.4 GB of heap, enough to kill the server pod
 * (docs/plans/security-review-2.md, S24). Files go to `/uploads`, never here;
 * the largest real input is an activity, capped well below this.
 */
export const PARSE_BODY_LIMIT_BYTES = 512 * 1024;

/** A body above this size counts as large: few may be parsed at once. */
const LARGE_BODY_BYTES = 16 * 1024;
/** Large bodies parsed at once, from one address and in all. */
export const LARGE_BODY_LIMITS = { perAddress: 4, total: 32 };

/**
 * Development: answers only to localhost, IP addresses and the listed names.
 * A DNS-rebinding page always comes with its own host name (S57).
 */
export function devHostsOnly(allowed: readonly string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const host = (req.headers.host ?? '')
      .toLowerCase()
      .replace(/:\d+$/, '')
      .replace(/^\[|\]$/g, '');
    const ok =
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      /^\d{1,3}(\.\d{1,3}){3}$/.test(host) ||
      host.includes(':') ||
      allowed.includes(host);
    if (ok) next();
    else res.status(403).json({ error: 'HOST_NOT_ALLOWED' });
  };
}

/** True when the request came through the ingress or the web app. */
export function viaProxy(req: Request) {
  return req.get('x-forwarded-for') !== undefined || req.get('forwarded') !== undefined;
}

/**
 * The key a visitor's address is counted under: an IPv4 address as is, an IPv6
 * address by its /64, which is what one subscriber is usually given.
 */
export function addressKey(ip: string | undefined): string {
  if (!ip) return 'unknown';
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) return mapped[1]!;
  if (!ip.includes(':')) return ip;
  const [head = '', tail = ''] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = ip.includes('::')
    ? [...left, ...Array<string>(8 - left.length - right.length).fill('0'), ...right]
    : left;
  return `${groups
    .slice(0, 4)
    .map((g) => parseInt(g || '0', 16).toString(16))
    .join(':')}::/64`;
}

/**
 * Requests a minute per network for the routes anyone can call without
 * signing in. Parse limits these too, but per full address, so each address of
 * an IPv6 /64 had its own budget, and its counts live in Redis when configured,
 * where an outage lets everything through (docs/plans/security-review-2.md,
 * S39). These count per /64 (IPv4: per address), in memory, always.
 */
export const NETWORK_LIMITS: Record<string, number> = {
  '/users': 30,
  requestSignInCode: 20,
  signInWithCode: 60,
  getInvitationPreview: 60,
  partnerView: 120,
  partnerAction: 120,
};

export function limitByNetwork(limits = NETWORK_LIMITS, windowMs = 60_000) {
  const hits = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction) => {
    // Parse also takes doubled slashes.
    const path = req.path.replace(/\/{2,}/g, '/');
    const fn = path.match(/^\/functions\/([A-Za-z0-9_]+)\/?$/i)?.[1];
    const name = fn ?? (req.method === 'POST' && /^\/users\/?$/i.test(path) ? '/users' : '');
    const limit = limits[name];
    if (!limit) {
      next();
      return;
    }
    const key = `${name}|${addressKey(req.ip)}`;
    const now = Date.now();
    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) {
      hits.set(key, recent);
      res.status(429).json({ code: 100, error: 'Too many requests. Try again in a minute.' });
      return;
    }
    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 100_000) hits.delete(hits.keys().next().value!);
    next();
  };
}

/**
 * Refuses the master key on anything that came through a proxy, in every form
 * Parse accepts it: the `X-Parse-Master-Key` header, HTTP Basic auth, and
 * `_MasterKey` in the body (docs/plans/security-review.md S6, and
 * security-review-2.md S27). The worker calls the server directly, without
 * forwarding headers, and is the only caller that holds the key.
 */
export function refuseProxiedMasterKey(req: Request, res: Response, next: NextFunction) {
  if (viaProxy(req)) {
    const auth = req.get('authorization') ?? '';
    const body = req.body as Record<string, unknown> | undefined;
    if (
      req.get('x-parse-master-key') ||
      req.get('x-parse-maintenance-key') ||
      /^basic\s/i.test(auth) ||
      (body && typeof body === 'object' && ('_MasterKey' in body || '_maintenanceKey' in body))
    ) {
      res.status(403).json({ code: 119, error: 'Permission denied' });
      return;
    }
  }
  next();
}

/**
 * Limits how many large bodies are being read and parsed at once, from one
 * visitor and in all, so parallel requests cannot add up to the pod's memory.
 * Direct calls from inside the cluster (the worker) are not counted.
 */
export function limitLargeBodies(limits = LARGE_BODY_LIMITS) {
  const perAddress = new Map<string, number>();
  let total = 0;
  return (req: Request, res: Response, next: NextFunction) => {
    const length = req.get('content-length');
    const declared = length === undefined ? undefined : Number(length);
    if (declared !== undefined && declared > PARSE_BODY_LIMIT_BYTES) {
      res.status(413).json({ code: 130, error: 'Request too large.' });
      return;
    }
    const hasBody =
      declared !== undefined ? declared > 0 : req.get('transfer-encoding') !== undefined;
    const large = hasBody && (declared === undefined || declared > LARGE_BODY_BYTES);
    if (!large || !viaProxy(req)) {
      next();
      return;
    }
    const key = addressKey(req.ip);
    const mine = perAddress.get(key) ?? 0;
    if (mine >= limits.perAddress || total >= limits.total) {
      res.status(429).json({ code: 155, error: 'Too many requests at once. Try again shortly.' });
      return;
    }
    perAddress.set(key, mine + 1);
    total++;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      total--;
      const left = (perAddress.get(key) ?? 1) - 1;
      if (left > 0) perAddress.set(key, left);
      else perAddress.delete(key);
    };
    res.on('close', release);
    res.on('finish', release);
    next();
  };
}

/**
 * Parses `/parse` bodies the way Parse does, but with the app's own size limit,
 * so the master-key check can see `_MasterKey`. Parse's own parsers then skip
 * the request (body-parser marks it as read).
 */
export const parseBodies = [
  express.urlencoded({ extended: false, limit: PARSE_BODY_LIMIT_BYTES }),
  express.json({
    type: (req) => !(req as Request).is('multipart/form-data'),
    limit: PARSE_BODY_LIMIT_BYTES,
  }),
];

/** Answers a body that is too large or not JSON as Parse would, instead of Express's HTML page. */
export function answerBodyErrors(
  err: { status?: number; type?: string },
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  if (res.headersSent) {
    next(err);
    return;
  }
  if (err.status === 413) res.status(413).json({ code: 130, error: 'Request too large.' });
  else if (err.status === 400) res.status(400).json({ code: 107, error: 'Invalid JSON.' });
  else next(err);
}

/**
 * Parse's file route, refused before Parse sees it, whatever Parse's defaults
 * become (S1). Parse also accepts a doubled slash (`/parse//files/…`), which a
 * plain `/parse/files` mount missed (security-review-2.md, S48).
 */
export const PARSE_FILES_ROUTE = /^\/parse\/+files(?:\/|$)/i;
