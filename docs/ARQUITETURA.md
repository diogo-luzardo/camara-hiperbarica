# Mapa Técnico do Projeto — Clínica OHB

> Base de conhecimento técnica. Atualizado para **v0.2.0 (em desenvolvimento)**: login com Amazon Cognito. Linha de base v0.1.0 = commit `40eb7fe`.
> Manual do operador: [../DOCUMENTACAO.md](../DOCUMENTACAO.md) · Decisões: [adr/](adr/) · Histórico: [../CHANGELOG.md](../CHANGELOG.md)

---

## 1. Visão geral

Sistema de gestão de clínica de **oxigenoterapia hiperbárica (OHB)**: cadastro de pacientes/prontuário,
registro de sessões na câmara (checklist de segurança, sinais vitais, SAE), agendamentos com lembrete
via WhatsApp, cofre digital (scanner por câmera, fotos de lesões), catálogo CID-11/CID-10 e painel financeiro (TISS/TUSS).

Dados tratados são **dados pessoais sensíveis de saúde** (LGPD art. 5º II e art. 11; CFM 2.299/2021 para prontuário).

| Camada | Tecnologia | Local |
|---|---|---|
| Frontend | React 19 · TypeScript 5.8 · Vite 6 · Tailwind 4 · lucide-react · motion | [../src/](../src/) |
| Testes frontend | Vitest 5 · Testing Library · jsdom | [../src/test/](../src/test/) |
| Backend | Java 21 · Quarkus 3.39.2 · Hibernate ORM Panache · REST Jackson · SmallRye OpenAPI | [../backend/](../backend/) |
| Banco | H2 em arquivo (dev) · H2 em memória (test) · PostgreSQL (prod) | `application.properties` |
| Arquivos | AWS S3 (presigned URL) · IndexedDB no navegador (offline) | `S3StorageService`, `storage.ts` |
| CI/CD | GitHub Actions → build Vite → branch `gh-pages` | [../.github/workflows/deploy.yml](../.github/workflows/deploy.yml) |

Repositório: `github.com/diogo-luzardo/camara-hiperbarica` · branch principal `main`.

---

## 2. Estrutura de pastas

```
camara-hiperbarica/
├── src/                         Frontend React
│   ├── App.tsx                  Shell: navegação por abas (pacientes, agendamentos, acervo, financeiro, arquitetura)
│   ├── main.tsx                 Bootstrap React + AuthProvider
│   ├── types.ts                 Tipos de domínio (Patient, HyperbaricSession, Appointment, DigitalizedDocument, CID)
│   ├── types/auth.ts            UserRole, Permission, User, RoleConfig, FinancialBillingItem
│   ├── config/appMode.ts        Modo "cognito" (sistema real) ou "demo" (dados fictícios) — ver §6
│   ├── contexts/AuthContext.tsx Sessão: GET /api/me (cognito) ou login simulado (demo)
│   ├── utils/rbac.ts            Rótulos e matriz de permissões para a UI + MOCK_USERS (só demo)
│   ├── services/apiClient.ts    fetch da /api com cabeçalho anti-CSRF e tratamento de sessão expirada
│   ├── services/storage.ts      Camada de dados: ServerStorage (cognito) ou localStorage/IndexedDB (demo)
│   ├── components/              Telas e modais (LoginPage, Navbar, PatientList, PatientDetailView,
│   │                            PatientFormModal, SessionFormModal, AppointmentManager, DigitalVault,
│   │                            CameraScannerModal, CidLookupModal, FinancialDashboard, PermissionsModal,
│   │                            PrintSheetModal, ArchitectureModal, CoverageBadge, RoleBadge)
│   ├── utils/                   cpfValidator, emailValidator, cepService (ViaCEP), calendarExport (.ics),
│   │                            imageOptimizer (compressão de digitalizações)
│   ├── data/                    mockPatients50.ts (dataset fictício), cidDataset.ts (CID offline)
│   └── test/                    13 arquivos de teste Vitest
├── backend/                     API Quarkus
│   └── src/main/java/com/clinicahiperbarica/
│       ├── model/               Entidades JPA (Patient, HyperbaricSession, Appointment, DigitalizedDocument, CidCatalog)
│       ├── resource/            Endpoints REST
│       ├── security/            Permissions (matriz perfil→permissão), RolePermissionAugmentor, CsrfHeaderFilter
│       ├── audit/               AccessAuditLog + filtro que registra cada acesso autenticado
│       ├── service/             S3StorageService (presigned URLs)
│       ├── dto/                 UploadRequest/UploadResponse
│       └── config/              CidDataInitializer (carga do cid11_dataset.json), H2ConsoleInitializer (porta 8082, dev)
├── infra/cognito-user-pool.yaml CloudFormation do Cognito (user pool, grupos, app client, domínio)
├── scripts/generateMockData.cjs Gerador do dataset de 50 pacientes
├── clinica_ohb_postman_collection.json
├── DOCUMENTACAO.md              Manual do operador + guia técnico resumido
└── docs/                        Esta base de conhecimento
```

---

## 3. Modelo de dados (backend)

Todas as entidades usam **UUID** como chave e têm `created_at`, `updated_at` e `deleted_at` (**soft delete**:
nada de prontuário é apagado fisicamente).

| Entidade | Tabela | Campos-chave | Relações |
|---|---|---|---|
| `Patient` | `patients` | `registro_ohb` (único, obrigatório), `cpf` (índice), `nome`, dados de convênio, endereço, histórico clínico, `cid10`, `cid11` | — |
| `HyperbaricSession` | `hyperbaric_sessions` | `session_number`, `data`, `ata` (obrigatório), sinais vitais, checklist de segurança (booleans), responsáveis, diagnósticos SAE | `@ManyToOne Patient` |
| `Appointment` | `appointments` | `data`, `horario`, `pressao_ata` (obrigatório), `status` (agendado/confirmado/realizado/cancelado) | `@ManyToOne Patient` |
| `DigitalizedDocument` | `digitalized_documents` | metadados de arquivo, chave S3 | Patient / Session |
| `CidCatalog` | `cid_catalog` | `codigoCid11`, `codigoCid10`, `nome` | — |

Regra de negócio importante: `POST /api/patients` é um **upsert**. Se já existir paciente com o mesmo id,
Registro OHB ou CPF, ele é atualizado e reativado (`deleted_at = null`).

**Schema:** gerado pelo Hibernate (`drop-and-create` em dev, `update` em prod). **Não há migrações versionadas.**

---

## 4. API REST

Base `/api` na mesma origem do frontend. Swagger em `/q/swagger-ui` (só dev). **Todo `/api/*` exige login**; cada endpoint exige a permissão indicada.

| Recurso | Endpoints |
|---|---|
| Autenticação | `GET /api/auth/login` · `GET /api/auth/logout` · `GET /api/me` (perfil e permissões) |
| Pacientes | `GET /api/patients?search=` · `GET /{id}` · `GET /ohb/{registroOHB}` · `POST` (upsert) · `PUT /{id}` · `DELETE /{id}` (soft) |
| Sessões | `GET /api/sessions?patientId=` · `GET /{id}` · `POST` (numeração automática) · `PUT /{id}` · `DELETE /{id}` |
| Agendamentos | `GET /api/appointments` · `GET /{id}` · `POST` · `PUT /{id}` · `DELETE /{id}` |
| Documentos | `GET /api/documents?patientId=&sessionId=&registroOHB=` · `GET /{id}` · `POST /presigned-upload-url` · `POST` · `DELETE /{id}` |
| CID | `GET /api/cids?q=&limit=` |

---

## 5. Fluxo de dados no frontend

[`src/services/storage.ts`](../src/services/storage.ts) é o único ponto de acesso a dados. O comportamento depende do modo
([`src/config/appMode.ts`](../src/config/appMode.ts)):

| | Modo `cognito` (sistema real) | Modo `demo` (demonstração) |
|---|---|---|
| Quando | Qualquer build de produção (`npm run build`) e `npm run dev:server` | `npm run dev` e `npm run build:demo` (GitHub Pages) |
| Dados | Só no servidor, via `/api` (`ServerStorage` + `apiClient`) | localStorage/IndexedDB com 50 pacientes fictícios |
| Falha do servidor | Erro visível na tela; nunca troca por dados fictícios | Não se aplica |
| Login | Cognito (senha + 2FA), conduzido pelo backend | Simulado, com troca de perfil em 1 clique |

Em dev, o Vite encaminha `/api` para `localhost:8080`. Em produção, o CloudFront faz o mesmo papel (mesma origem).
CEP via ViaCEP (chamada externa direta do navegador; não envia dados de paciente além do CEP).

---

## 6. Autenticação e autorização (v0.2.0)

Decisão completa em [adr/0003-login-amazon-cognito.md](adr/0003-login-amazon-cognito.md); operação em [operacao/cognito.md](operacao/cognito.md).

```
Navegador ──/api/auth/login──▶ Quarkus (quarkus-oidc, web-app) ──Code + PKCE──▶ Amazon Cognito (senha + TOTP)
    ◀──── cookie de sessão HttpOnly cifrado (tokens nunca chegam ao JavaScript) ────
Navegador ──/api/* + cookie + X-Requested-With──▶ @PermissionsAllowed ──▶ recurso ──▶ access_audit_log
```

- **Perfis:** grupos do Cognito `administrador`, `administrativo`, `operacional`, `financeiro` (claim `cognito:groups`).
- **Permissões:** `Permissions.java` é a fonte da verdade (21 permissões `recurso:ação`). `src/utils/rbac.ts` espelha a matriz para a UI.
- **Sessão:** tokens de 15 min com renovação automática, limite de 12 h e logout após 30 min sem uso (frontend).
- **CSRF:** cookie SameSite=Lax + cabeçalho `X-Requested-With: JavaScript` obrigatório em alterações; CORS desligado.
- **Auditoria:** cada chamada autenticada grava usuário, método, caminho, status, IP e data em `access_audit_log`.

---

## 7. Riscos e dívidas técnicas conhecidas

Prioridade: 🔴 bloqueia produção com dados reais · 🟠 corrigir junto com o login · 🟡 melhoria.

| # | Item | Prioridade |
|---|---|---|
| R1 | ~~Backend sem autenticação~~ → **resolvido na v0.2.0** (Cognito + `/api/*` autenticado) | ✅ |
| R2 | ~~Login simulado e sessão forjável~~ → **resolvido**: simulação só no modo demo | ✅ |
| R3 | ~~RBAC só no cliente~~ → **resolvido**: `@PermissionsAllowed` no servidor | ✅ |
| R4 | ~~CORS `*`~~ → **resolvido**: CORS desligado, mesma origem | ✅ |
| R5 | ~~Dados de saúde no navegador~~ → **resolvido no modo cognito** (continua só no modo demo, com dados fictícios) | ✅ |
| R6 | ~~Sem auditoria de acesso~~ → **resolvido**: `access_audit_log` (consulta pela UI fica para a v0.3) | ✅ |
| R7 | Schema por `hibernate.database.generation=update` em prod, sem migrações versionadas (Flyway) | 🟠 |
| R8 | ~~Swagger em produção~~ → **resolvido**: só em dev | ✅ |
| R9 | ~~H2 Console aberto na rede~~ → **resolvido**: só nesta máquina, só em dev | ✅ |
| R10 | Dependências sem uso herdadas do template AI Studio: `@google/genai`, `express`, `dotenv`; `package.json` com `name: react-example`, `version: 0.0.0` | 🟡 |
| R11 | `DOCUMENTACAO.md` contém links `file:///c:/Workspace/...` de outra máquina | 🟡 |
| R12 | CI roda os testes do frontend antes do deploy da demo; testes do backend ainda não rodam no CI | 🟡 |
| R13 | Documentos digitalizados trafegam como imagem dentro do JSON (falta upload direto ao S3 por URL pré-assinada) | 🟠 |
| R14 | Perfil financeiro lê sessões completas (inclui dados clínicos); falta endpoint de faturamento só com campos de cobrança | 🟡 |
| R15 | `POST /api/documents` e `/api/sessions` devolvem a entidade `Patient` aninhada inteira (excesso de dados na resposta) | 🟡 |
| R16 | Código antigo de sincronização "local primeiro" (`API_BASE`) em `storage.ts` ficou sem uso; remover ao migrar a demo | 🟡 |

---

## 8. Como rodar e testar

```powershell
# Backend (porta 8080; H2 console 8082)
cd backend; .\mvnw.cmd quarkus:dev
.\mvnw.cmd test                       # 45 testes (6 classes) na v0.2.0

# Frontend (porta 3000)
npm install
npm run dev                           # demonstração (sem backend, dados fictícios)
npm run dev:server                    # sistema real: precisa do backend + backend/.env do Cognito
npm test                              # 87 testes (15 arquivos) na v0.2.0
npm run lint                          # tsc --noEmit
```

Toolchain verificado: Node 22.18, Java 25 (compila com `release 21`).
