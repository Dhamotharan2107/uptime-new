// Shared /api/me fetch.
// BottomNav and several screens request the same user on every page load.
// Deduplicating it removes redundant authenticated DB round-trips (which
// matters when Postgres is under connection pressure) and makes the UI snappier.

type Me = { username?: string; email?: string; avatar?: string } | null;

let cached: Promise<Me> | null = null;
let cachedAt = 0;
const TTL_MS = 15_000;

export function fetchMe(): Promise<Me> {
  const now = Date.now();
  if (cached && now - cachedAt < TTL_MS) return cached;
  cachedAt = now;
  cached = fetch('/api/me', { credentials: 'same-origin' })
    .then(async (r) => {
      if (!r.ok) {
        cachedAt = 0; // never cache a failure (e.g. 503 while the DB is busy)
        return null;
      }
      return (await r.json()) as Me;
    })
    .catch(() => {
      cachedAt = 0;
      return null;
    });
  return cached;
}

export function invalidateMe() {
  cached = null;
  cachedAt = 0;
}
