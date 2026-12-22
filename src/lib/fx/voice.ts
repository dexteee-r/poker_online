import type { HandRank } from "../types/game";
import { HAND_LABELS } from "../poker/hand-labels";

/** Ce qu'il faut savoir d'une voix du navigateur pour choisir. */
export interface VoiceInfo {
  name: string;
  lang: string;
}

// Voix françaises féminines connues : Windows, macOS/iOS, Android/Chrome, Edge.
const FEMALE = /amélie|amelie|audrey|aurélie|aurelie|hortense|julie|denise|éloïse|eloise|marie|virginie|céline|celine|léa\b|lea\b|chantal|sylvie|brigitte|vivienne|coralie|jacqueline|josephine|joséphine|female|femme|google français/i;
const MALE = /thomas|paul|henri|claude|nicolas|daniel|jacques|r[ée]my|guillaume|mathieu|antoine|jean|alain|fabrice|gerard|gérard|male\b|homme/i;

/**
 * Voix française pour annoncer la combinaison : d'abord une voix féminine connue, puis toute voix
 * française qui ne semble pas masculine, puis n'importe quelle voix française. Null si aucune.
 */
export function pickFrenchVoice<V extends VoiceInfo>(voices: readonly V[]): V | null {
  const french = voices.filter((v) => v.lang.toLowerCase().replace("_", "-").startsWith("fr"));
  const france = (list: V[]) => list.find((v) => /^fr-fr/i.test(v.lang.replace("_", "-"))) ?? list[0];
  const female = french.filter((v) => FEMALE.test(v.name) && !/\bmale\b/i.test(v.name));
  if (female.length > 0) return france(female);
  const notMale = french.filter((v) => !MALE.test(v.name));
  if (notMale.length > 0) return france(notMale);
  return french.length > 0 ? france(french) : null;
}

/** La phrase dite à la fin de la main : juste le nom de la combinaison. */
export function announcement(rank: HandRank): string {
  return HAND_LABELS[rank];
}
