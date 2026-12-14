/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "cognito" (sistema real) ou "demo" (dados fictícios, sem backend). Ver src/config/appMode.ts */
  readonly VITE_AUTH_MODE?: 'cognito' | 'demo';
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
