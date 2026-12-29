/**
 * A small budget per key (a link's token hash, an address) on top of Parse's
 * per-address limits, for pages without sign-in. Kept in memory: each server
 * process counts its own.
 */
export function newBudget(entries = 10_000) {
  const budget = new Map<string, { count: number; resetAt: number }>();
  return function withinBudget(key: string, limit: number, windowMs = 60_000): boolean {
    const now = Date.now();
    const entry = budget.get(key);
    if (entry && entry.resetAt >= now) {
      entry.count += 1;
      return entry.count <= limit;
    }
    budget.delete(key);
    budget.set(key, { count: 1, resetAt: now + windowMs });
    // Full (random tokens, say): drop finished windows, then the oldest tokens,
    // never everyone's budget at once and never an address's.
    if (budget.size > entries) {
      for (const [k, e] of budget) if (e.resetAt < now) budget.delete(k);
      for (const k of budget.keys()) {
        if (budget.size <= entries) break;
        if (!k.startsWith('ip:')) budget.delete(k);
      }
    }
    return true;
  };
}
