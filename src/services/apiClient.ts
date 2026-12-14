/**
 * Cliente HTTP da API no modo cognito.
 *
 * - Mesma origem (/api): o cookie de sessão HttpOnly vai automaticamente; o JavaScript nunca vê tokens.
 * - Cabeçalho "X-Requested-With: JavaScript": exigido pelo backend em toda alteração (proteção CSRF)
 *   e faz o backend responder 499 em vez de redirecionar quando a sessão expira.
 * - 401/499: sessão inexistente ou expirada → avisa o AuthContext, que leva o usuário ao login.
 */
export const API_PREFIX = '/api';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

export class SessionExpiredError extends ApiError {
  constructor() {
    super(401, 'Sua sessão expirou. Entre novamente.');
    this.name = 'SessionExpiredError';
  }
}

type Listener = () => void;
let unauthorizedListener: Listener | null = null;

/** O AuthContext registra aqui o que fazer quando a sessão expira. */
export function onUnauthorized(listener: Listener | null): void {
  unauthorizedListener = listener;
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'JavaScript');
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_PREFIX}${path}`, {
    ...init,
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
  });

  if (res.status === 401 || res.status === 499) {
    unauthorizedListener?.();
    throw new SessionExpiredError();
  }
  if (res.status === 403) {
    throw new ApiError(403, 'Seu perfil não tem permissão para esta ação.');
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new ApiError(res.status, text || `Erro ${res.status} ao comunicar com o servidor.`);
  }
  return res;
}

export async function apiJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await apiFetch(path, init);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Inicia o login no Cognito (senha + 2FA). O backend devolve o usuário para "/" ao final. */
export function redirectToLogin(): void {
  window.location.assign(`${API_PREFIX}/auth/login`);
}

/** Encerra a sessão no backend e no Cognito. */
export function redirectToLogout(): void {
  window.location.assign(`${API_PREFIX}/auth/logout`);
}
