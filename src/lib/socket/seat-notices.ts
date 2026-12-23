import type { SeatNotice } from "@/lib/types/game";

/** WS-4 : durée d'affichage d'une annonce d'arrivée ou de départ. */
export const SEAT_NOTICE_MS = 4_000;
/** Au-delà, les plus anciennes annonces sont retirées (plusieurs départs d'un coup). */
export const MAX_SEAT_NOTICES = 3;

export type SeatNoticeKind = "joined" | "left";

export interface DisplayedNotice {
  key: number;
  kind: SeatNoticeKind;
  text: string;
}

export function seatNoticeText(kind: SeatNoticeKind, notice: SeatNotice): string {
  const name = notice.name?.trim() || "Un joueur";
  return kind === "joined" ? `${name} a rejoint la table` : `${name} a quitté la table`;
}

/** Ajoute une annonce en gardant les plus récentes. */
export function pushNotice(list: DisplayedNotice[], notice: DisplayedNotice): DisplayedNotice[] {
  return [...list, notice].slice(-MAX_SEAT_NOTICES);
}
