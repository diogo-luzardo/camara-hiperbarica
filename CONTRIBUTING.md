# Fluxo de trabalho e versionamento

## Versionamento (SemVer)
`MAJOR.MINOR.PATCH`, com tag git `vX.Y.Z` em `main`.

- Enquanto não houver produção com dados reais, o projeto fica em **0.x**: `MINOR` = funcionalidade ou mudança incompatível, `PATCH` = correção.
- **1.0.0** = primeira versão apta a dados reais (login seguro, API protegida, auditoria, migrações).
- Frontend (`package.json`) e backend (`backend/pom.xml`) usam **a mesma versão**.

Roteiro previsto:
| Versão | Conteúdo |
|---|---|
| 0.1.0 | Linha de base atual (protótipo, auth simulada) |
| 0.2.0 | Login com JWT + refresh rotativo + 2FA TOTP, API protegida, Flyway, auditoria ([ADR 0001](docs/adr/0001-autenticacao-jwt-refresh-totp.md)) |
| 0.3.0 | Gestão de usuários pela UI, passkeys, auditoria de acesso a prontuário |

## Branches
- `main`: sempre implantável; não recebe commits diretos de funcionalidade.
- `feat/<assunto>`, `fix/<assunto>`, `docs/<assunto>`, `chore/<assunto>`: saem de `main` e voltam por Pull Request.
- Exemplo para o próximo passo: `feat/auth-jwt-2fa`.

## Commits (Conventional Commits, já em uso no histórico)
```
<tipo>(<escopo opcional>): <descrição no imperativo, minúsculas>
```
Tipos: `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`, `ci`, `perf`, `security`.
Escopos sugeridos: `auth`, `api`, `pacientes`, `sessoes`, `agenda`, `scanner`, `cid`, `financeiro`, `ui`, `mobile`.
Mudança incompatível: `feat(auth)!: ...` e rodapé `BREAKING CHANGE: ...`.

## Checklist de release
1. `npm run lint` e `npm test` passando; `cd backend; .\mvnw.cmd test` passando.
2. Atualizar a versão em `package.json` e `backend/pom.xml`.
3. Mover os itens de `[Não lançado]` do `CHANGELOG.md` para a nova versão, com data.
4. Atualizar `docs/ARQUITETURA.md` se a arquitetura mudou; registrar decisões novas em `docs/adr/`.
5. Commit `chore(release): vX.Y.Z`, tag `git tag -a vX.Y.Z -m "vX.Y.Z"` e `git push --follow-tags`.

## Decisões de arquitetura (ADR)
Decisões relevantes ficam em `docs/adr/NNNN-titulo.md` com: contexto, decisão, consequências e status
(Proposto → Aceito → Substituído). ADRs aceitos não são reescritos: uma mudança vira um ADR novo.

## Segredos
Nunca versionar `.env`, chaves JWT, chaves de cifragem, credenciais AWS/DB ou o banco `backend/data/`.
O `.gitignore` já cobre `.env*` e `backend/data/`.
