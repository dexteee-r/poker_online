// Types pour les API Routes

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  confirmPassword: string;
  inviteToken: string;
  name?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: string;
  chips: number;
}

/** Solde et bilan d'un joueur (profil, Lobby, section Recharge). */
export interface PlayerSummary {
  chips: number;
  wins: number;
  losses: number;
  recharges: number;
  inGame: boolean;
  buyIn: number;
  rechargeAmount: number;
  canRecharge: boolean;
}

export interface LoginResponse {
  token: string;
  player: {
    id: string;
    name: string;
  };
}

/** Code d'invitation encore utilisable (page admin). */
export interface Invite {
  token: string;
  expiresAt: string;
}
