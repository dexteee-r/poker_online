// Types partagés pour le jeu de poker
import type { TableSettings } from "../poker/table-settings";

export type Suit = "hearts" | "diamonds" | "clubs" | "spades";
export type Rank =
  | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "10"
  | "J" | "Q" | "K" | "A";

export interface Card {
  suit: Suit;
  rank: Rank;
}

export type PlayerStatus = "waiting" | "active" | "folded" | "all-in" | "eliminated";

export interface Player {
  id: string;
  name: string;
  chips: number;
  status: PlayerStatus;
  hand: Card[];       // Vide côté client pour les adversaires (sécurité serveur)
  currentBet: number;
  seatIndex: number;
}

export type GamePhase = "waiting" | "preflop" | "flop" | "turn" | "river" | "showdown";

/**
 * Étape de la table : salle d'attente, mises en cours de prélèvement, puis partie.
 * Une table dont la partie est finie est supprimée.
 */
export type TableStage = "lobby" | "starting" | "playing";

/** Une ligne de l'historique de la main (TABLE-8). Uniquement des informations publiques. */
export type HandEvent =
  | { type: "blind"; playerId: string; amount: number }
  | { type: "fold" | "check" | "leave"; playerId: string }
  | { type: "call"; playerId: string; amount: number; allIn: boolean } // amount : jetons ajoutés
  | { type: "raise"; playerId: string; amount: number; allIn: boolean } // amount : mise totale du tour
  | { type: "street"; phase: GamePhase; cards: Card[] }
  | { type: "win"; playerId: string; amount: number };

export interface GameState {
  id: string;
  stage: TableStage;
  hostId: string | null; // peut lancer la partie : le premier arrivé encore présent
  phase: GamePhase;
  players: Player[];
  communityCards: Card[];
  pot: number;
  currentPlayerIndex: number;
  dealerIndex: number;
  smallBlind: number;
  bigBlind: number;
  minimumRaise: number;
  history: HandEvent[]; // main en cours
  settings: TableSettings;
  // Temps du joueur dont c'est le tour. Durée restante plutôt qu'une heure : les horloges diffèrent.
  turn: { endsInMs: number; limitMs: number } | null;
  // GAME-3 : rachat par le mini-jeu, pour le joueur qui reçoit cet état. Absent s'il n'y a pas droit.
  rebuy?: RebuyOffer | null;
}

export interface RebuyOffer {
  cap: number; // jetons gagnables au plus
  minimum: number; // en dessous, pas de retour à table (une grosse blind)
}

// Réponse du serveur à la fin d'une course du mini-jeu
export interface MinigameResult {
  score: number; // score retenu pour cette course
  best: number; // meilleur score depuis le début
  chips: number; // jetons qu'un rachat donnerait maintenant
}

export type PlayerAction =
  | { type: "fold" }
  | { type: "check" }
  | { type: "call" }
  | { type: "raise"; amount: number }
  | { type: "all-in" };

// Classement des mains
export type HandRank =
  | "high_card" | "one_pair" | "two_pair" | "three_of_a_kind"
  | "straight" | "flush" | "full_house" | "four_of_a_kind"
  | "straight_flush" | "royal_flush";

export interface HandEvaluation {
  rank: HandRank;
  rankValue: number;       // 1-10
  bestCards: Card[];        // les 5 cartes de la meilleure main
  kickers: number[];        // valeurs numériques pour départager, tri décroissant
  description: string;      // ex: "Two Pair, Kings and Fours"
}

// Résultat de validation d'action
export interface ActionResult {
  valid: boolean;
  error?: string;
}

// État serveur étendu (jamais envoyé au client)
export interface ServerGameState extends Omit<GameState, "hostId" | "turn"> {
  gameId: string | null;         // partie enregistrée en base, une fois lancée
  lastStandingId: string | null; // dernier joueur en lice, s'il est parti avant la fin officielle
  deck: Card[];
  lastRaiseAmount: number;
  lastAggressorIndex: number;
  actedThisRound: number[];  // indices des joueurs qui ont agi ce tour de mise
  committed: number[];       // mise de chaque siège sur les rues précédentes (pour les side pots)
  rebuys?: Record<string, number>; // GAME-3 : rachats déjà faits, par joueur
}

// Résultat d'une main pour le showdown
export interface HandResult {
  // `hand` est absent quand tous les autres joueurs ont foldé (pas de révélation nécessaire)
  winners: { playerId: string; hand?: HandEvaluation; amountWon: number }[];
  revealedHands: { playerId: string; cards: Card[]; hand: HandEvaluation }[];
}

// Résumé d'une table pour le Lobby (pas l'état complet de la partie)
export interface TableSummary {
  id: string;
  playerCount: number;
  stage: TableStage;
  isSeated: boolean; // le joueur qui demande la liste a déjà sa place
  settings: TableSettings;
}

// WS-4 : un joueur arrive à la table ou la quitte
export interface SeatNotice {
  playerId: string;
  name?: string;
}

// Bilan d'une partie terminée
export interface GameOutcome {
  gameId: string;
  buyIn: number;
  winnerId: string | null;
  results: { playerId: string; name: string; finalChips: number; result: "win" | "loss" }[];
}

export type JoinRejection = "in_progress" | "insufficient_chips" | "table_full" | "invalid_name";
