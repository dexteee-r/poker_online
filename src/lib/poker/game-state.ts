import type {
  Player,
  ServerGameState,
  PlayerAction,
  ActionResult,
  HandResult,
} from "../types/game";
import { createShuffledDeck, dealHoleCards, dealCards } from "./deck";
import { getBlindsPositions, postBlinds } from "./table";
import { determineWinners } from "./hand-evaluator";
import { buildPots } from "./pots";

const isInHand = (p: Player) => p.status === "active" || p.status === "all-in";
/** Peut jouer la prochaine main : toujours à table, et avec des jetons. */
export const canPlayNextHand = (p: Player) => p.status !== "eliminated" && p.chips > 0;

/**
 * Trouve le prochain joueur avec status "active" à partir d'un index (rotation clockwise).
 * Suppose que `players` est ordonné par siège (index tableau = seatIndex).
 */
export function getNextToAct(players: Player[], fromIndex: number): number {
  const len = players.length;
  for (let offset = 1; offset <= len; offset++) {
    const idx = (fromIndex + offset) % len;
    if (players[idx].status === "active") return idx;
  }
  throw new Error("No active players to act");
}

/** Comme `getNextToAct`, mais rend `fallback` quand tout le monde est all-in. */
function nextToActOr(players: Player[], fromIndex: number, fallback: number): number {
  return players.some((p) => p.status === "active") ? getNextToAct(players, fromIndex) : fallback;
}

export function getHighestBet(players: Player[]): number {
  return Math.max(0, ...players.filter(isInHand).map((p) => p.currentBet));
}

function withMinimumRaise(state: ServerGameState): ServerGameState {
  return {
    ...state,
    minimumRaise: getHighestBet(state.players) + state.lastRaiseAmount,
  };
}

/**
 * Vrai si un seul joueur reste en lice (tous les autres ont foldé) : la main se termine
 * sans révélation, pas besoin d'attendre la fin des rues de mise.
 */
export function isHandOver(state: ServerGameState): boolean {
  return state.players.filter(isInHand).length <= 1;
}

/**
 * Vrai si le tour de mise en cours est terminé : tous les joueurs encore à agir
 * ont égalisé la mise la plus haute et ont agi au moins une fois ce tour.
 * Si un seul joueur peut encore miser (les autres sont all-in), il n'a rien à décider
 * dès qu'il a égalisé.
 */
export function isBettingRoundComplete(state: ServerGameState): boolean {
  const toAct = state.players.filter((p) => p.status === "active");
  if (toAct.length === 0) return true;

  const highestBet = getHighestBet(state.players);
  if (toAct.length === 1 && toAct[0].currentBet >= highestBet) return true;

  return toAct.every(
    (p) => p.currentBet === highestBet && state.actedThisRound.includes(p.seatIndex)
  );
}

/**
 * Démarre une nouvelle main : mélange, distribue les hole cards, poste les blinds,
 * passe en phase "preflop". Les joueurs partis ou sans jetons sont "eliminated" et ne
 * reçoivent pas de cartes. Les blinds peuvent mettre un joueur all-in : appeler ensuite
 * `progressHand` pour régler une main où plus personne n'a de décision à prendre.
 */
export function startHand(state: ServerGameState): ServerGameState {
  const eligible = state.players.filter(canPlayNextHand);
  if (eligible.length < 2) {
    throw new Error("Need at least 2 players with chips to start a hand");
  }

  const deck = createShuffledDeck();
  const { hands, remaining } = dealHoleCards(deck, eligible.length);

  let handIndex = 0;
  const dealtPlayers = state.players.map((p) =>
    canPlayNextHand(p)
      ? { ...p, hand: hands[handIndex++], currentBet: 0, status: "active" as const }
      : { ...p, hand: [], currentBet: 0, status: "eliminated" as const }
  );

  const withBlinds = postBlinds(dealtPlayers, state.dealerIndex, state.smallBlind, state.bigBlind);
  const { bigBlindIndex } = getBlindsPositions(state.dealerIndex, dealtPlayers);

  return withMinimumRaise({
    ...state,
    players: withBlinds,
    deck: remaining,
    communityCards: [],
    pot: 0,
    phase: "preflop",
    currentPlayerIndex: nextToActOr(withBlinds, bigBlindIndex, bigBlindIndex),
    lastRaiseAmount: state.bigBlind,
    lastAggressorIndex: bigBlindIndex,
    actedThisRound: [],
    committed: [],
  });
}

/**
 * Fait avancer la partie à la rue suivante (preflop→flop→turn→river→showdown) :
 * encaisse les mises du tour dans le pot, révèle les cartes communes, réinitialise
 * le tour de mise. Suppose qu'il reste ≥2 joueurs en lice (voir `isHandOver`).
 */
export function advancePhase(state: ServerGameState): ServerGameState {
  const potThisRound = state.players.reduce((sum, p) => sum + p.currentBet, 0);
  const players = state.players.map((p) => ({ ...p, currentBet: 0 }));
  const pot = state.pot + potThisRound;

  let phase = state.phase;
  let communityCards = state.communityCards;
  let deck = state.deck;

  if (phase === "preflop") {
    const { dealt, remaining } = dealCards(deck, 3);
    communityCards = [...communityCards, ...dealt];
    deck = remaining;
    phase = "flop";
  } else if (phase === "flop") {
    const { dealt, remaining } = dealCards(deck, 1);
    communityCards = [...communityCards, ...dealt];
    deck = remaining;
    phase = "turn";
  } else if (phase === "turn") {
    const { dealt, remaining } = dealCards(deck, 1);
    communityCards = [...communityCards, ...dealt];
    deck = remaining;
    phase = "river";
  } else if (phase === "river") {
    phase = "showdown";
  } else {
    throw new Error(`Cannot advance phase from "${phase}"`);
  }

  const nextState: ServerGameState = {
    ...state,
    players,
    deck,
    communityCards,
    pot,
    phase,
    lastRaiseAmount: state.bigBlind,
    lastAggressorIndex: -1,
    actedThisRound: [],
    committed: totalContributions(state),
  };

  if (phase === "showdown") {
    return nextState;
  }

  return withMinimumRaise({
    ...nextState,
    currentPlayerIndex: nextToActOr(players, state.dealerIndex, state.currentPlayerIndex),
  });
}

/** Mise totale de chaque siège depuis le début de la main, rue en cours comprise. */
function totalContributions(state: ServerGameState): number[] {
  return state.players.map((p, i) => (state.committed[i] ?? 0) + p.currentBet);
}

/**
 * Règle la main en phase "showdown" : distribue le pot (et les side pots) au(x) gagnant(s).
 * Gère à la fois le vrai showdown (évaluation des mains) et la victoire par fold
 * (un seul joueur restant, pas de révélation nécessaire).
 */
export function resolveShowdown(state: ServerGameState): { state: ServerGameState; result: HandResult } {
  const potThisRound = state.players.reduce((sum, p) => sum + p.currentBet, 0);
  const pot = state.pot + potThisRound;
  const players = state.players.map((p) => ({ ...p, currentBet: 0 }));
  const contenders = players.filter(isInHand);

  if (contenders.length === 1) {
    const winnerId = contenders[0].id;
    const finalPlayers = players.map((p) =>
      p.id === winnerId ? { ...p, chips: p.chips + pot } : p
    );
    const result: HandResult = {
      winners: [{ playerId: winnerId, amountWon: pot }],
      revealedHands: [],
    };
    return { state: { ...state, players: finalPlayers, pot: 0, phase: "showdown" }, result };
  }

  const contenderSeats = players.flatMap((p, i) => (isInHand(p) ? [i] : []));
  const { pots, refund } = buildPots(totalContributions(state), contenderSeats);
  // Premier siège servi après le dealer : c'est lui qui reçoit les jetons indivisibles.
  const distanceFromDealer = (seat: number) =>
    (seat - state.dealerIndex - 1 + players.length) % players.length;

  const winners = new Map<string, HandResult["winners"][number]>();
  for (const { amount, eligibleSeats } of pots) {
    const bySeatOrder = [...eligibleSeats].sort((a, b) => distanceFromDealer(a) - distanceFromDealer(b));
    const potWinners = determineWinners(bySeatOrder.map((s) => players[s]), state.communityCards, amount).winners;
    const oddChips = amount - potWinners.reduce((sum, w) => sum + w.amountWon, 0);

    potWinners.forEach((w, i) => {
      const alreadyWon = winners.get(w.playerId)?.amountWon ?? 0;
      winners.set(w.playerId, { ...w, amountWon: alreadyWon + w.amountWon + (i === 0 ? oddChips : 0) });
    });
  }

  const finalPlayers = players.map((p, seat) => ({
    ...p,
    chips: p.chips + (winners.get(p.id)?.amountWon ?? 0) + (refund?.seat === seat ? refund.amount : 0),
  }));
  const { revealedHands } = determineWinners(contenders, state.communityCards, pot);

  return {
    state: { ...state, players: finalPlayers, pot: 0, phase: "showdown" },
    result: { winners: [...winners.values()], revealedHands },
  };
}

/**
 * Fait avancer la main tant que personne n'a de décision à prendre : rue suivante si le
 * tour de mise est fini, cartes communes jusqu'au bout si tout le monde est all-in,
 * puis règlement. Rend l'état tel quel si un joueur doit encore parler.
 */
export function progressHand(state: ServerGameState): ApplyActionResult {
  let current = state;
  while (!isHandOver(current) && current.phase !== "showdown") {
    if (!isBettingRoundComplete(current)) return { state: current };
    current = advancePhase(current);
  }
  const { state: finalState, result } = resolveShowdown(current);
  return { state: finalState, handResult: result };
}

/**
 * Valide qu'une action est légale pour le joueur dont c'est le tour, sans muter l'état.
 */
export function validateAction(state: ServerGameState, playerId: string, action: PlayerAction): ActionResult {
  // L'action vient du réseau : le type TypeScript ne garantit rien à l'exécution.
  if (typeof action !== "object" || action === null) {
    return { valid: false, error: "Invalid action" };
  }
  if (state.phase === "waiting" || state.phase === "showdown") {
    return { valid: false, error: "No betting round in progress" };
  }

  const playerIndex = state.players.findIndex((p) => p.id === playerId);
  if (playerIndex === -1) {
    return { valid: false, error: "Player not found" };
  }
  if (playerIndex !== state.currentPlayerIndex) {
    return { valid: false, error: "Not your turn" };
  }

  const player = state.players[playerIndex];
  if (player.status !== "active") {
    return { valid: false, error: "Player cannot act" };
  }

  const highestBet = getHighestBet(state.players);
  const toCall = highestBet - player.currentBet;

  switch (action.type) {
    case "fold":
      return { valid: true };

    case "check":
      return toCall > 0
        ? { valid: false, error: "Cannot check, must call or fold" }
        : { valid: true };

    case "call":
      return toCall <= 0
        ? { valid: false, error: "Nothing to call" }
        : { valid: true };

    case "all-in":
      return player.chips <= 0
        ? { valid: false, error: "No chips left" }
        : { valid: true };

    case "raise": {
      if (!Number.isSafeInteger(action.amount)) {
        return { valid: false, error: "Raise must be a whole number" };
      }
      const minRaiseTo = highestBet + state.lastRaiseAmount;
      const maxRaiseTo = player.currentBet + player.chips;
      if (action.amount <= highestBet) {
        return { valid: false, error: "Raise must exceed the current bet" };
      }
      if (action.amount > maxRaiseTo) {
        return { valid: false, error: "Raise exceeds available chips" };
      }
      // Un all-in pour moins que la relance minimale légale est autorisé.
      if (action.amount < minRaiseTo && action.amount < maxRaiseTo) {
        return { valid: false, error: `Raise must be at least ${minRaiseTo}` };
      }
      return { valid: true };
    }

    default:
      return { valid: false, error: "Unknown action" };
  }
}

export interface ApplyActionResult {
  state: ServerGameState;
  handResult?: HandResult;
}

/**
 * Valide puis applique l'action d'un joueur. Enchaîne automatiquement sur la rue
 * suivante (ou le showdown) si le tour de mise est terminé. Throw si l'action est invalide
 * — appeler `validateAction` en amont pour un message d'erreur user-facing.
 */
export function applyAction(state: ServerGameState, playerId: string, action: PlayerAction): ApplyActionResult {
  const validation = validateAction(state, playerId, action);
  if (!validation.valid) {
    throw new Error(validation.error ?? "Invalid action");
  }

  const playerIndex = state.players.findIndex((p) => p.id === playerId);
  const player = state.players[playerIndex];
  const highestBet = getHighestBet(state.players);

  const players = [...state.players];
  let lastRaiseAmount = state.lastRaiseAmount;
  let lastAggressorIndex = state.lastAggressorIndex;

  switch (action.type) {
    case "fold": {
      players[playerIndex] = { ...player, status: "folded" };
      break;
    }
    case "check": {
      players[playerIndex] = { ...player };
      break;
    }
    case "call": {
      const callAmount = Math.min(highestBet - player.currentBet, player.chips);
      const newChips = player.chips - callAmount;
      players[playerIndex] = {
        ...player,
        chips: newChips,
        currentBet: player.currentBet + callAmount,
        status: newChips === 0 ? "all-in" : player.status,
      };
      break;
    }
    case "raise": {
      const additional = action.amount - player.currentBet;
      const newChips = player.chips - additional;
      // Un all-in trop court ne doit pas abaisser la relance minimum suivante.
      lastRaiseAmount = Math.max(lastRaiseAmount, action.amount - highestBet);
      lastAggressorIndex = playerIndex;
      players[playerIndex] = {
        ...player,
        chips: newChips,
        currentBet: action.amount,
        status: newChips === 0 ? "all-in" : player.status,
      };
      break;
    }
    case "all-in": {
      const totalCommitted = player.currentBet + player.chips;
      if (totalCommitted > highestBet) {
        lastRaiseAmount = Math.max(lastRaiseAmount, totalCommitted - highestBet);
        lastAggressorIndex = playerIndex;
      }
      players[playerIndex] = { ...player, chips: 0, currentBet: totalCommitted, status: "all-in" };
      break;
    }
  }

  const nextState: ServerGameState = {
    ...state,
    players,
    lastRaiseAmount,
    lastAggressorIndex,
    actedThisRound: [...state.actedThisRound, playerIndex],
  };

  const progressed = progressHand(nextState);
  if (progressed.handResult || progressed.state !== nextState) return progressed;

  return {
    state: withMinimumRaise({
      ...nextState,
      currentPlayerIndex: getNextToAct(nextState.players, playerIndex),
    }),
  };
}
