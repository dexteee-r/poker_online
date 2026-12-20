const DEV_SECRET = "fallback-secret-dev-only";
const MIN_LENGTH = 32;

/**
 * Clé qui signe les sessions. Qui la connaît peut se faire passer pour n'importe qui, admin
 * compris : en production, on refuse de démarrer sans une vraie clé.
 * Lue à l'appel et non au chargement du module, car `next build` n'en a pas besoin.
 */
export function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (process.env.NODE_ENV === "production" && (!secret || secret.length < MIN_LENGTH)) {
    throw new Error(`JWT_SECRET doit contenir au moins ${MIN_LENGTH} caractères aléatoires (voir README).`);
  }
  return new TextEncoder().encode(secret || DEV_SECRET);
}
