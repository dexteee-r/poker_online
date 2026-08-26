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

export interface LoginResponse {
  token: string;
  player: {
    id: string;
    name: string;
  };
}
