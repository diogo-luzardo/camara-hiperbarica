# Mapa Técnico do Projeto — Clínica OHB

> Base de conhecimento técnica. Linha de base: **v0.1.0** (commit `40eb7fe`, 14/12/2026).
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
│   ├── contexts/AuthContext.tsx Autenticação (MOCK — ver §6)
│   ├── utils/rbac.ts            Matriz de papéis/permissões + MOCK_USERS
│   ├── services/storage.ts      Camada de dados: API REST (só em localhost) com fallback localStorage/IndexedDB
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
│       ├── service/             S3StorageService (presigned URLs)
│       ├── dto/                 UploadRequest/UploadResponse
│       └── config/              CidDataInitializer (carga do cid11_dataset.json), H2ConsoleInitializer (porta 8082, dev)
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

Base `http://localhost:8080`. Swagger em `/q/swagger-ui`. **Nenhum endpoint exige autenticação hoje.**

| Recurso | Endpoints |
|---|---|
| Pacientes | `GET /api/patients?search=` · `GET /{id}` · `GET /ohb/{registroOHB}` · `POST` (upsert) · `PUT /{id}` · `DELETE /{id}` (soft) |
| Sessões | `GET /api/sessions?patientId=` · `GET /{id}` · `POST` (numeração automática) · `PUT /{id}` · `DELETE /{id}` |
| Agendamentos | `GET /api/appointments` · `GET /{id}` · `POST` · `PUT /{id}` · `DELETE /{id}` |
| Documentos | `GET /api/documents?patientId=&sessionId=&registroOHB=` · `GET /{id}` · `POST /presigned-upload-url` · `POST` · `DELETE /{id}` |
| CID | `GET /api/cids?q=&limit=` |

---

## 5. Fluxo de dados no frontend

[`src/services/storage.ts`](../src/services/storage.ts) é o único ponto de acesso a dados:

- `API_BASE` = `http://localhost:8080/api` **somente** quando a página roda em `localhost`/`127.0.0.1`.
  Em qualquer outro host (ex.: GitHub Pages) `API_BASE` é vazio e o sistema roda **100% local**.
- Fallback/offline: pacientes, sessões e agendamentos em `localStorage`
  (`ohb_patients_v1`, `ohb_sessions_v1`, `ohb_appointments_v1`); documentos/imagens em IndexedDB (`ClinicaOHB_Database`).
- Na primeira carga (ou se houver < 20 pacientes), o dataset fictício de 50 pacientes é injetado (`CURRENT_DATASET_VERSION`).
- CEP via ViaCEP (chamada externa direta do navegador).

O deploy publicado (GitHub Pages) é, portanto, uma **demonstração com dados fictícios** e não usa o backend.

---

## 6. Autenticação e autorização — estado atual (v0.1.0)

**A autenticação atual é uma simulação de front-end e não oferece segurança real.**

- [`AuthContext.tsx`](../src/contexts/AuthContext.tsx): `login()` aceita qualquer e-mail/usuário com senha ≥ 3 caracteres;
  usuário desconhecido vira **Administrador**. Não há verificação de senha.
- Sessão = objeto `User` em JSON no `localStorage` (`ohb_auth_user_v1`): pode ser editado no DevTools.
- `quickLogin(role)` e `switchRole(role)`: qualquer pessoa troca de perfil sem credencial.
- RBAC em [`rbac.ts`](../src/utils/rbac.ts): 4 papéis (`administrador`, `administrativo`, `operacional`, `financeiro`)
  e 21 permissões `recurso:ação`. A matriz é editável na UI e salva em `localStorage`.
- **"Modo rigoroso" desligado por padrão** → `hasPermission()` e `canAccessView()` retornam `true` para tudo.
- Backend: **sem autenticação, sem autorização**, `CORS origins=*`.

O plano de substituição está em [adr/0001-autenticacao-jwt-refresh-totp.md](adr/0001-autenticacao-jwt-refresh-totp.md).

---

## 7. Riscos e dívidas técnicas conhecidas

Prioridade: 🔴 bloqueia produção com dados reais · 🟠 corrigir junto com o login · 🟡 melhoria.

| # | Item | Prioridade |
|---|---|---|
| R1 | Backend sem autenticação: qualquer um na rede lê/altera prontuários | 🔴 |
| R2 | Login simulado, sessão forjável no `localStorage`, `switchRole`/`quickLogin` liberados | 🔴 |
| R3 | RBAC só no cliente e desligado por padrão | 🔴 |
| R4 | `quarkus.http.cors.origins=*` | 🟠 |
| R5 | Dados de saúde em `localStorage`/IndexedDB sem criptografia (tablets compartilhados) | 🟠 |
| R6 | Sem trilha de auditoria de acesso (quem viu/alterou qual prontuário), exigida na prática pela LGPD/CFM | 🟠 |
| R7 | Schema por `hibernate.database.generation=update` em prod, sem migrações versionadas (Flyway) | 🟠 |
| R8 | Swagger UI exposto em produção (`always-include=true`) | 🟡 |
| R9 | H2 Console com `-webAllowOthers` e `sa/sa` (apenas dev, mas acessível na rede local) | 🟡 |
| R10 | Dependências sem uso herdadas do template AI Studio: `@google/genai`, `express`, `dotenv`; `package.json` com `name: react-example`, `version: 0.0.0` | 🟡 |
| R11 | `DOCUMENTACAO.md` contém links `file:///c:/Workspace/...` de outra máquina | 🟡 |
| R12 | CI não roda testes (nem `vitest`, nem `mvnw test`) antes do deploy | 🟡 |

---

## 8. Como rodar e testar

```powershell
# Backend (porta 8080; H2 console 8082)
cd backend; .\mvnw.cmd quarkus:dev
.\mvnw.cmd test                       # 38 testes (5 classes) na linha de base

# Frontend (porta 3000)
npm install; npm run dev
npm test                              # 74 testes (13 arquivos) na linha de base
npm run lint                          # tsc --noEmit
```

Toolchain verificado: Node 22.18, Java 25 (compila com `release 21`).
