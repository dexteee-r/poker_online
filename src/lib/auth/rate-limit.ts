interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const store = new Map<string, RateLimitEntry>();

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS = 10;
const CLEANUP_SIZE = 1000;

/** En-tête posé par notre serveur (server/client-ip.ts), jamais celui envoyé par le client. */
export const CLIENT_IP_HEADER = "x-poker-client-ip";

export function getRequestIp(request: Request): string {
  return request.headers.get(CLIENT_IP_HEADER) ?? "unknown";
}

/** Compte une tentative. À appeler avant de vérifier le mot de passe, pour que des essais simultanés comptent tous. */
export function checkRateLimit(key: string, maxAttempts = MAX_ATTEMPTS): {
  allowed: boolean;
  remaining: number;
} {
  const now = Date.now();
  const entry = store.get(key);

  // No entry or window expired → reset
  if (!entry || now > entry.resetAt) {
    if (store.size >= CLEANUP_SIZE) removeExpired(now);
    store.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return { allowed: true, remaining: maxAttempts - 1 };
  }

  // Within window
  entry.count++;
  const remaining = Math.max(0, maxAttempts - entry.count);
  return { allowed: entry.count <= maxAttempts, remaining };
}

/**
 * Annule une tentative réussie. On ne remet pas le compteur à zéro : sinon, se connecter à son
 * propre compte entre deux essais permettrait de deviner sans fin le mot de passe d'un autre.
 */
export function refundAttempt(key: string): void {
  const entry = store.get(key);
  if (entry && entry.count > 0) entry.count--;
}

function removeExpired(now: number): void {
  for (const [key, entry] of store) {
    if (now > entry.resetAt) store.delete(key);
  }
}
