"use client";

import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { SOCKET_EVENTS } from "@/lib/socket/events";
import type { GameState, HandResult, PlayerAction } from "@/lib/types/game";

/**
 * Hook principal — pont entre l'UI et le serveur (WebSocket).
 * Rejoint automatiquement `tableId` à la connexion, quitte proprement au démontage.
 */
export function usePokerGame(tableId: string) {
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [handResult, setHandResult] = useState<HandResult | null>(null);
  const [isClosed, setIsClosed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    const socket = io({ withCredentials: true });
    socketRef.current = socket;

    socket.on("connect", () => {
      setIsConnected(true);
      socket.emit(SOCKET_EVENTS.JOIN_TABLE, { tableId });
    });
    socket.on("disconnect", () => setIsConnected(false));

    socket.on(SOCKET_EVENTS.GAME_STATE_UPDATE, (state: GameState) => setGameState(state));
    socket.on(SOCKET_EVENTS.HAND_RESULT, (result: HandResult) => setHandResult(result));
    socket.on(SOCKET_EVENTS.TABLE_CLOSED, () => setIsClosed(true));
    socket.on(SOCKET_EVENTS.ERROR, ({ message }: { message: string }) => setError(message));

    return () => {
      socket.emit(SOCKET_EVENTS.LEAVE_TABLE);
      socket.disconnect();
    };
  }, [tableId]);

  function sendAction(action: PlayerAction) {
    socketRef.current?.emit(SOCKET_EVENTS.PLAYER_ACTION, action);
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
    isClosed,
    handResult,
    error,
    fold,
    check,
    call,
    raise,
    allIn,
  };
}
