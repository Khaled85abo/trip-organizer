/** Three spread over a list in order (its beginning, middle and end); all of a shorter one. */
export function threeOf<T>(items: T[]): T[] {
  if (items.length <= 3) return items;
  return [1, 3, 5].map((sixth) => items[Math.floor((items.length * sixth) / 6)]!);
}
