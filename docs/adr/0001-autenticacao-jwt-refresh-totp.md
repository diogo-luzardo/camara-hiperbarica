# ADR 0001 — Autenticação com access token JWT, refresh token rotativo e 2FA TOTP

- **Status:** Substituído pelo [ADR 0003](0003-login-amazon-cognito.md) quanto à implementação (o time escolheu o Amazon Cognito).
  Os princípios de segurança abaixo continuam como referência.
- **Data:** 14/12/2026
- **Versão alvo:** v0.2.0
- **Substitui:** autenticação simulada no front-end (ver [ARQUITETURA.md §6](../ARQUITETURA.md))

## Contexto

O sistema guarda dados de saúde (LGPD art. 11) e hoje não tem autenticação real: o login aceita qualquer senha,
a sessão fica no `localStorage` e a API Quarkus está aberta. Precisamos de login com tokens e duplo fator,
seguindo as referências atuais: OWASP ASVS 5.0, OWASP Cheat Sheets (Authentication, Session Management, JWT,
Password Storage, MFA) e NIST SP 800-63B-4.

## Decisão

### 1. O servidor é a única autoridade
Autenticação, papéis e permissões passam a ser validados no backend em **todos** os endpoints
(`@Authenticated` por padrão + `@RolesAllowed`/`@PermissionsAllowed` do Quarkus). O RBAC do front-end
vira apenas cosmético (esconder botões). A matriz papel→permissão sai do `localStorage` e vai para o banco.

### 2. Senhas
- Hash **Argon2id** (OWASP: m=19 MiB, t=2, p=1 no mínimo), com parâmetros guardados junto do hash para permitir re-hash.
- Política NIST 800-63B: mínimo **12 caracteres**, máximo ≥ 64, sem regras de composição forçada,
  bloqueio de senhas comuns/vazadas (lista local; consulta HIBP por k-anonimato é opcional).
- Sem expiração periódica; troca obrigatória só em suspeita de comprometimento ou senha provisória.

### 3. Tokens
| Token | Formato | Vida | Onde fica no cliente |
|---|---|---|---|
| **Access token** | JWT assinado **ES256** (chave privada só no servidor), claims `iss`, `aud`, `sub`, `exp`, `iat`, `jti`, `groups` (papel), `amr=["pwd","otp"]` | **10 min** | **Memória** (variável JS). Nunca `localStorage`/`sessionStorage`. |
| **Refresh token** | Opaco, 256 bits aleatórios; no banco só o **SHA-256** | ociosidade 30 min (configurável) · absoluta 12 h (um turno) | Cookie `__Host-ohb_rt`: `HttpOnly; Secure; SameSite=Strict; Path=/` |
| **MFA challenge** | JWT de propósito único (`typ=mfa`), sem acesso a dados | **5 min**, uso único | Memória, apenas entre as etapas 1 e 2 do login |

- **Rotação a cada refresh** com **detecção de reuso**: se um refresh token já usado reaparecer,
  toda a família de tokens é revogada e o evento é auditado (indicador de roubo).
- Validação JWT com algoritmo fixo (`alg` do header nunca é confiado), `aud`/`iss` obrigatórios, tolerância de relógio ≤ 30 s.
- Logout revoga a família no servidor e apaga o cookie. Admin pode revogar todas as sessões de um usuário.
- Ao recarregar a página, o front chama `POST /api/auth/refresh` silenciosamente para obter um novo access token.

### 4. Segundo fator — TOTP obrigatório para todos os perfis
- **TOTP (RFC 6238)**: SHA-1, 6 dígitos, passo de 30 s, janela ±1 passo. Compatível com Google Authenticator,
  Microsoft Authenticator, Authy, 1Password etc.
- Segredo de 160 bits, **cifrado em repouso** (AES-256-GCM, chave vinda de variável de ambiente/KMS, nunca no repositório).
- **Anti-replay:** guarda o último passo usado; o mesmo código não vale duas vezes.
- **Cadastro:** no primeiro login o usuário é obrigado a cadastrar o 2FA. O QR Code é gerado **localmente**
  no navegador a partir do `otpauth://` (nenhum serviço externo de QR). O cadastro só vale após confirmar um código.
- **10 códigos de recuperação** de uso único, exibidos uma vez, armazenados com hash.
- Reset de 2FA só por administrador, com auditoria.
- **Evolução recomendada (v0.3+):** passkeys/WebAuthn como fator resistente a phishing.

### 5. Fluxo de login
```
1. POST /api/auth/login        {email, senha}
      ├─ credenciais inválidas → 401 "E-mail ou senha inválidos" (mensagem genérica, tempo constante)
      ├─ 2FA não cadastrado   → 200 {status:"MFA_ENROLL_REQUIRED", mfaToken}
      └─ ok                   → 200 {status:"MFA_REQUIRED", mfaToken}
2. POST /api/auth/mfa/verify   {mfaToken, código TOTP | código de recuperação}
      └─ ok → 200 {accessToken, expiresIn, user} + Set-Cookie refresh
3. POST /api/auth/refresh      (cookie)              → novo par, token antigo invalidado
4. POST /api/auth/logout       (cookie + Bearer)     → revoga família
   POST /api/auth/mfa/enroll   (mfaToken)            → {otpauthUri}
   POST /api/auth/mfa/enroll/confirm {mfaToken, código} → {recoveryCodes[]} + tokens
   GET  /api/auth/me           (Bearer)              → perfil e permissões efetivas
   POST /api/auth/password     (Bearer + senha atual) → troca de senha, revoga outras sessões
```

### 6. Proteções contra abuso
- **Rate limit** por IP e por conta em `/login` e `/mfa/verify`; atraso progressivo e bloqueio temporário
  da conta após 5 falhas de senha ou 5 falhas de TOTP (desbloqueio automático em 15 min ou pelo admin).
- Sem enumeração de usuários (mesma resposta e tempo para e-mail inexistente).
- **CSRF:** o cookie de refresh só é aceito com `SameSite=Strict` + checagem do header `Origin`
  contra a lista de origens permitidas + header customizado obrigatório.
- **CORS:** lista explícita de origens (fim do `*`), `allow-credentials=true` apenas nessas origens.

### 7. Auditoria (LGPD/CFM)
Tabela `auth_audit_log` (somente inserção): login ok/falha, 2FA ok/falha, refresh, reuso detectado, logout,
bloqueio, troca de senha, reset de 2FA, alteração de permissões. Campos: usuário, evento, IP, user-agent, data/hora.
Senhas, códigos e tokens **nunca** são registrados em log.

### 8. Endurecimento que entra junto
- Migrações versionadas com **Flyway** a partir desta versão (tabelas de auth + baseline do schema atual).
- Cabeçalhos: `Strict-Transport-Security`, `Content-Security-Policy`, `X-Content-Type-Options`,
  `Referrer-Policy`, `Cache-Control: no-store` nas respostas de `/api/auth/*`.
- Swagger UI e H2 Console desabilitados fora de dev.
- Remoção de `quickLogin`, `switchRole`, "modo permissivo" e `MOCK_USERS` do build de produção.
- Primeiro administrador criado por variável de ambiente no primeiro boot, com senha provisória de troca obrigatória.

## Modelo de dados novo

| Tabela | Conteúdo |
|---|---|
| `users` | id, email (único), nome, título, registro profissional (CRM/COREN), departamento, papel, `password_hash`, `must_change_password`, `failed_attempts`, `locked_until`, `active`, timestamps |
| `user_mfa` | user_id, `totp_secret_enc`, `enabled_at`, `last_used_step` |
| `mfa_recovery_codes` | user_id, `code_hash`, `used_at` |
| `refresh_tokens` | id, user_id, `family_id`, `token_hash`, `expires_at`, `absolute_expires_at`, `revoked_at`, `replaced_by`, ip, user-agent |
| `role_permissions` | papel, permissão (substitui a matriz do `localStorage`) |
| `auth_audit_log` | id, user_id, evento, ip, user-agent, detalhes, `created_at` |

## Bibliotecas previstas
- Backend: `quarkus-smallrye-jwt`, `quarkus-smallrye-jwt-build`, `quarkus-flyway`, Argon2id (Password4j ou Bouncy Castle),
  TOTP implementado com `javax.crypto` (HMAC) ou biblioteca auditada.
- Frontend: cliente HTTP central com renovação automática (fila única de refresh em respostas 401) e gerador de QR Code local.

## Consequências
- O deploy estático no GitHub Pages deixa de funcionar com login real, porque não há backend lá. Ver ponto em aberto 2.
- Ambientes precisam de HTTPS (cookie `Secure` e `__Host-`). Em dev, `localhost` é tratado como contexto seguro pelos navegadores.
- Todos os testes de recursos do backend passam a precisar de um usuário autenticado (`@TestSecurity`).
- Novos segredos de ambiente: chave privada JWT, chave de cifragem do TOTP e credenciais do admin inicial.

## Pontos em aberto
1. **2FA:** TOTP obrigatório para todos (proposto) ou TOTP + passkeys já nesta versão?
2. **Demo no GitHub Pages:** manter um "modo demonstração" com dados fictícios (build separado e sem login real)
   ou retirar a demo pública?
3. **Duração da sessão:** confirmar 30 min de ociosidade e 12 h absolutas, considerando tablets compartilhados na câmara.
4. **Hospedagem de produção do backend:** define onde ficam as chaves (variável de ambiente, AWS Secrets Manager/KMS).
