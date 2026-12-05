/**
 * Liveness for Kubernetes (infra/helm): the Next.js server answers. No data,
 * no session, never cached.
 */
export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json({ status: 'ok' }, { headers: { 'Cache-Control': 'no-store' } });
}
