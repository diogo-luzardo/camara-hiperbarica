# CLAUDE.md

Sistema de gestão de clínica de oxigenoterapia hiperbárica. Frontend React 19 + Vite em `src/`, backend Quarkus 3 (Java 21) em `backend/`.
Idioma do domínio, da UI e da documentação: **português (BR)**.

- Mapa técnico, riscos e dívidas: `docs/ARQUITETURA.md`
- Decisões de arquitetura: `docs/adr/` (auth: ADR 0001)
- Versionamento, branches e commits: `CONTRIBUTING.md` · histórico: `CHANGELOG.md`
- Manual do operador: `DOCUMENTACAO.md`

## Comandos
- Frontend: `npm run dev` (demonstração, sem backend) · `npm run dev:server` (sistema real, proxy /api → :8080) · `npm test` · `npm run lint` (tsc)
- Backend: `cd backend; .\mvnw.cmd quarkus:dev` (porta 8080, Swagger em `/q/swagger-ui`) · `.\mvnw.cmd test`

## Regras
- Dados de pacientes são dados sensíveis de saúde (LGPD art. 11): nunca logar dados de paciente, senhas, tokens ou códigos 2FA.
- Prontuário nunca é apagado fisicamente: usar soft delete (`deleted_at`).
- Toda leitura de dados do front passa por `src/services/storage.ts`.
- Conventional Commits; registrar mudanças em `CHANGELOG.md` → `[Não lançado]`.
- Login real = Amazon Cognito via backend (ADR 0003). Todo endpoint novo em `/api` precisa de `@PermissionsAllowed` e de teste em `SecurityTest`.
- Nova permissão: adicionar em `Permissions.java` **e** em `src/utils/rbac.ts` + `src/types/auth.ts`.
- `MOCK_USERS`, troca de perfil e matriz editável só existem no modo demo (`IS_DEMO`). Nunca gravar dados de paciente no navegador no modo cognito.
- Alterações (POST/PUT/DELETE) do frontend devem passar por `apiClient` (cabeçalho `X-Requested-With`).
