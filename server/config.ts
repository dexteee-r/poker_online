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

/**
 * ENGINE-8 : délai avant fold/check automatique. Chaque table choisit le sien ; s'il est fixé ici
 * (tests), il les remplace tous.
 */
export const TURN_TIME_OVERRIDE_MS = process.env.TURN_TIME_LIMIT_MS ? durationFromEnv("TURN_TIME_LIMIT_MS", 30_000) : null;

/** ENGINE-9 : temps laissé à un joueur déconnecté pour revenir avant de quitter la partie. */
export const RECONNECT_GRACE_MS = durationFromEnv("RECONNECT_GRACE_MS", 60_000);

/** Onglets ouverts en même temps par un joueur. Au-delà, la connexion est coupée. */
export const MAX_SOCKETS_PER_PLAYER = 10;

/** Taille maximale d'un message WebSocket : une action de jeu fait moins de 100 octets. */
export const MAX_SOCKET_MESSAGE_BYTES = 10_000;
