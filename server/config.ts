/** Durée en ms lue dans l'environnement (les tests la raccourcissent), sinon la valeur par défaut. */
function durationFromEnv(name: string, defaultMs: number): number {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : defaultMs;
}

/**
 * Nombre de proxys à nous (nginx, Caddy...) devant le serveur, qui ajoutent l'adresse du client à
 * `x-forwarded-for`. 0 : accès direct, l'en-tête est ignoré.
 */
export const TRUSTED_PROXIES = Math.max(0, Math.floor(Number(process.env.TRUSTED_PROXIES) || 0));

/** Pause entre la fin d'une main et la suivante. */
export const NEXT_HAND_DELAY_MS = durationFromEnv("NEXT_HAND_DELAY_MS", 4_000);

/** Pause plus longue quand les cartes sont montrées : il faut le temps de lire les mains. */
export const SHOWDOWN_DELAY_MS = durationFromEnv("SHOWDOWN_DELAY_MS", 8_000);

/** ENGINE-8 : délai avant fold/check automatique si le joueur dont c'est le tour n'agit pas. */
export const TURN_TIME_LIMIT_MS = durationFromEnv("TURN_TIME_LIMIT_MS", 30_000);

/** ENGINE-9 : temps laissé à un joueur déconnecté pour revenir avant de quitter la partie. */
export const RECONNECT_GRACE_MS = durationFromEnv("RECONNECT_GRACE_MS", 60_000);
