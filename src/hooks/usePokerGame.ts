"use client";

import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { SOCKET_EVENTS } from "@/lib/socket/events";
import { settingsFromQuery } from "@/lib/poker/table-settings";
import { pushNotice, SEAT_NOTICE_MS, seatNoticeText, type DisplayedNotice, type SeatNoticeKind } from "@/lib/socket/seat-notices";
import type { GameOutcome, GameState, HandResult, JoinRejection, PlayerAction, MinigameResult, SeatNotice } from "@/lib/types/game";

const ERROR_DISPLAY_MS = 5_000;

// Réglages choisis dans le Lobby, passés dans l'adresse. Ignorés si la table existe déjà.
function join(socket: Socket, tableId: string) {
  socket.emit(SOCKET_EVENTS.JOIN_TABLE, { tableId, settings: settingsFromQuery(window.location.search) });
}

/**
 * Hook principal — pont entre l'UI et le serveur (WebSocket).
 * Rejoint automatiquement `tableId` à la connexion, quitte proprement au démontage.
 */
export function usePokerGame(tableId: string) {
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [handResult, setHandResult] = useState<HandResult | null>(null);
  const [gameOver, setGameOver] = useState<GameOutcome | null>(null);
  const [rejection, setRejection] = useState<JoinRejection | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [minigameResult, setMinigameResult] = useState<MinigameResult | null>(null);
  const [notices, setNotices] = useState<DisplayedNotice[]>([]);
  const socketRef = useRef<Socket | null>(null);
  // Partie finie ou place refusée : une reconnexion automatique ne doit pas nous rasseoir.
  const isDoneRef = useRef(false);

  // Un message d'erreur s'efface tout seul, ou dès l'action suivante.
  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(null), ERROR_DISPLAY_MS);
    return () => clearTimeout(timer);
  }, [error]);

  useEffect(() => {
    const socket = io({ withCredentials: true });
    socketRef.current = socket;
    // WS-4 : chaque annonce s'efface toute seule.
    const noticeTimers = new Set<ReturnType<typeof setTimeout>>();
    let noticeKey = 0;
    const announce = (kind: SeatNoticeKind) => (notice: SeatNotice) => {
      const key = ++noticeKey;
      setNotices((list) => pushNotice(list, { key, kind, text: seatNoticeText(kind, notice) }));
      const timer = setTimeout(() => {
        noticeTimers.delete(timer);
        setNotices((list) => list.filter((n) => n.key !== key));
      }, SEAT_NOTICE_MS);
      noticeTimers.add(timer);
    };
    socket.on(SOCKET_EVENTS.PLAYER_JOINED, announce("joined"));
    socket.on(SOCKET_EVENTS.PLAYER_LEFT, announce("left"));

    socket.on("connect", () => {
      setIsConnected(true);
      if (!isDoneRef.current) join(socket, tableId);
    });
    socket.on("disconnect", () => setIsConnected(false));

    socket.on(SOCKET_EVENTS.GAME_STATE_UPDATE, (state: GameState) => {
      setGameState(state);
      // Le nouvel état arrive avant le résultat : ne pas montrer celui de la main d'avant.
      if (state.phase !== "showdown") setHandResult(null);
    });
    socket.on(SOCKET_EVENTS.HAND_RESULT, (result: HandResult) => setHandResult(result));
    socket.on(SOCKET_EVENTS.MINIGAME_RESULT, (result: MinigameResult) => setMinigameResult(result));
    socket.on(SOCKET_EVENTS.GAME_OVER, (outcome: GameOutcome) => {
      isDoneRef.current = true;
      setGameOver(outcome);
    });
    socket.on(SOCKET_EVENTS.JOIN_REJECTED, ({ reason }: { reason: JoinRejection }) => {
      isDoneRef.current = true;
      setRejection(reason);
    });
    socket.on(SOCKET_EVENTS.ERROR, ({ message }: { message: string }) => setError(message));

    return () => {
      noticeTimers.forEach(clearTimeout);
      socket.emit(SOCKET_EVENTS.LEAVE_TABLE);
      socket.disconnect();
    };
  }, [tableId]);

  function sendAction(action: PlayerAction) {
    setError(null);
    socketRef.current?.emit(SOCKET_EVENTS.PLAYER_ACTION, action);
  }

  function startGame() {
    setError(null);
    socketRef.current?.emit(SOCKET_EVENTS.START_GAME);
  }

  /** Retourne dans la salle d'attente de la même table pour une nouvelle partie. */
  function playAgain() {
    isDoneRef.current = false;
    setGameOver(null);
    setGameState(null);
    setHandResult(null);
    setError(null);
    if (socketRef.current) join(socketRef.current, tableId);
  }

  /** GAME-3 : le serveur note le début de la course, puis reçoit le score à la fin. */
  function startMinigameRun() {
    socketRef.current?.emit(SOCKET_EVENTS.MINIGAME_START);
  }

  function sendMinigameScore(score: number) {
    socketRef.current?.emit(SOCKET_EVENTS.MINIGAME_SCORE, { score: Math.floor(score) });
  }

  function rebuy() {
    setError(null);
    socketRef.current?.emit(SOCKET_EVENTS.MINIGAME_REBUY);
  }

  function fold() {
    sendAction({ type: "fold" });
  }

  function check() {
    sendAction({ type: "check" });
  }

  function call() {
    sendAction({ type: "call" });
  }

  function raise(amount: number) {
    sendAction({ type: "raise", amount });
  }

  function allIn() {
    sendAction({ type: "all-in" });
  }

  return {
    gameState,
    isConnected,
    gameOver,
    rejection,
    startGame,
    playAgain,
    handResult,
    error,
    fold,
    check,
    call,
    raise,
    allIn,
    minigameResult,
    notices,
    startMinigameRun,
    sendMinigameScore,
    rebuy,
  };
}
