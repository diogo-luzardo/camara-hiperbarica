/**
 * Modo de execução do frontend.
 *
 * - "cognito": sistema real. Login pelo Amazon Cognito (senha + 2FA) conduzido pelo backend,
 *   dados somente no servidor (/api), nada de paciente gravado no navegador.
 * - "demo": demonstração sem backend (GitHub Pages / desenvolvimento de telas), com 50 pacientes fictícios
 *   e login simulado. Nunca usar com dados reais.
 *
 * Padrão seguro: builds de produção são "cognito" a menos que VITE_AUTH_MODE=demo seja definido
 * explicitamente (npm run build:demo). O servidor de desenvolvimento usa "demo" (npm run dev),
 * ou "cognito" com npm run dev:server.
 */
export type AuthMode = 'cognito' | 'demo';

function resolveMode(): AuthMode {
  const explicit = import.meta.env.VITE_AUTH_MODE;
  if (explicit === 'demo' || explicit === 'cognito') return explicit;
  return import.meta.env.DEV ? 'demo' : 'cognito';
}

export const AUTH_MODE: AuthMode = resolveMode();
export const IS_DEMO = AUTH_MODE === 'demo';

/** Tempo sem uso após o qual a sessão é encerrada no modo cognito (tablets compartilhados). */
export const IDLE_TIMEOUT_MS = 30 * 60 * 1000;
