# ADR 0003 — Login com Amazon Cognito conduzido pelo backend (BFF)

- **Status:** Aceito
- **Data:** 14/12/2026
- **Versão:** v0.2.0
- **Substitui:** a parte de implementação do [ADR 0001](0001-autenticacao-jwt-refresh-totp.md). Os princípios de segurança do 0001 continuam valendo.
- **Relacionado:** [ADR 0002](0002-infraestrutura-aws-custos.md), decisão D6 (Cognito, custo zero até 10.000 usuários ativos/mês)

## Decisão

1. **Identidade no Amazon Cognito (plano Essentials):** a conta é o e-mail, a senha tem no mínimo 12 caracteres sem regras de composição,
   o 2FA por aplicativo autenticador (TOTP) é **obrigatório** e não há SMS. Só o administrador cria contas.
   O perfil de cada pessoa é o **grupo** no Cognito: `administrador`, `administrativo`, `operacional` ou `financeiro`.
2. **O backend conduz o login (padrão BFF):** o Quarkus (`quarkus-oidc`, `application-type=web-app`) faz o
   Authorization Code + PKCE com o Cognito como *confidential client*. Os tokens ficam num **cookie de sessão HttpOnly,
   cifrado e SameSite=Lax**. O JavaScript do navegador **nunca vê senha nem token**.
3. **Mesma origem:** o frontend e a `/api` são servidos no mesmo domínio (proxy do Vite em dev, CloudFront em produção).
   Por isso o CORS fica desligado.
4. **Autorização no servidor:** `/api/*` exige login. Cada endpoint declara a permissão com `@PermissionsAllowed`, e a matriz
   perfil → permissão fica em `backend/.../security/Permissions.java`. O frontend recebe as permissões efetivas em `GET /api/me`
   e usa a lista só para esconder botões.
5. **CSRF:** toda alteração exige o cabeçalho `X-Requested-With: JavaScript`, além do SameSite. O mesmo cabeçalho faz o Quarkus responder
   `499` em vez de redirecionar quando a sessão expira, e o frontend então mostra a tela de login.
6. **Sessão:** tokens de 15 min, renovados automaticamente pelo backend com o refresh token, que dura 12 h (um turno).
   O frontend encerra a sessão após **30 min sem uso** (tablets compartilhados). Um desligamento ou troca de grupo
   passa a valer em até 15 min.
7. **Auditoria:** toda chamada autenticada à API grava em `access_audit_log` quem acessou, o caminho (com o id do registro),
   o método, o resultado, o IP e a data. Não grava corpo, query string nem dados do paciente.
   Os eventos de login (senha errada, 2FA etc.) ficam no Cognito.
8. **Dois modos no frontend** ([src/config/appMode.ts](../../src/config/appMode.ts)):
   - `cognito` (padrão de qualquer build de produção): dados só no servidor, sem cópia de paciente no navegador e sem dados fictícios.
   - `demo` (`npm run dev`, `npm run build:demo` → GitHub Pages): 50 pacientes fictícios e login simulado.
     Troca de perfil, "modo aberto" e matriz editável só existem aqui.

## Endpoints

| Rota | Quem trata | O que faz |
|---|---|---|
| `GET /api/auth/login` | `AuthResource` + Quarkus OIDC | Sem sessão: redireciona ao Cognito. Com sessão: volta para `/` |
| `GET /api/auth/logout` | Quarkus OIDC (`logout.path`) | Encerra a sessão local e a do Cognito, depois volta para `/` |
| `GET /api/me` | `AuthResource` | Nome, e-mail, perfil, permissões efetivas, cargo e registro profissional |

## Alternativas descartadas
- **Login próprio (ADR 0001 original):** mesmo custo, mas a guarda de senhas, o TOTP, o bloqueio e a recuperação de conta ficariam por nossa conta.
- **SPA falando direto com o Cognito (Amplify):** o refresh token ficaria acessível ao JavaScript e, portanto, exposto a XSS.
- **2FA por SMS:** custo por mensagem e risco de clonagem de chip.

## Consequências
- **Dev do backend:** precisa de um user pool de desenvolvimento (grátis), criado com o mesmo template `infra/cognito-user-pool.yaml`.
  Telas podem ser desenvolvidas sem backend com `npm run dev` (modo demonstração).
- **Testes automatizados:** usam `@TestSecurity` e não dependem do Cognito. **O fluxo completo com o Cognito real precisa ser validado
  manualmente** com o roteiro em [docs/operacao/cognito.md](../operacao/cognito.md#validação-ponta-a-ponta).
- **Escopo desta versão:** os documentos digitalizados ainda viajam como imagem dentro do JSON da API.
  A troca por upload direto ao S3 com URL pré-assinada entra junto com o deploy na AWS.
- **Perfil financeiro:** recebeu `sessions:view` porque o faturamento é por sessão.
  Melhoria futura (minimização, LGPD): um endpoint de faturamento que devolva só os campos de cobrança.
