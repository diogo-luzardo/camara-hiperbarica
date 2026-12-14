# 🏥 Sistema da Clínica de Medicina Hiperbárica (OHB)

Aplicação web e backend para gestão clínica de medicina e oxigenoterapia hiperbárica, prontuário eletrônico de pacientes, protocolo de segurança da câmara hiperbárica (enfermagem), agendamentos e cofre digital com AWS S3.

## 📄 Documentação & Manual do Operador
Para ler o manual passo a passo de como operar o sistema (cadastro, câmara, agendamento, scanner e faturamento) e a arquitetura técnica, consulte:
👉 **[DOCUMENTACAO.md](DOCUMENTACAO.md)**

## 🧭 Base de Conhecimento Técnica
- [docs/ARQUITETURA.md](docs/ARQUITETURA.md) — mapa do código, modelo de dados, API, riscos e dívidas técnicas
- [docs/adr/](docs/adr/) — decisões de arquitetura (ADR)
- [CONTRIBUTING.md](CONTRIBUTING.md) — versionamento SemVer, branches e commits
- [CHANGELOG.md](CHANGELOG.md) — histórico de versões

## 🚀 Início Rápido

### Só as telas, sem backend (modo demonstração)
```bash
npm install
npm run dev          # http://localhost:3000 — 50 pacientes fictícios, login simulado
```

### Sistema real (login Cognito + backend)
Pré-requisito: um user pool Cognito de desenvolvimento e o arquivo `backend/.env`. Veja [docs/operacao/cognito.md](docs/operacao/cognito.md).
```bash
cd backend && ./mvnw quarkus:dev     # API em :8080 (Swagger: /q/swagger-ui, H2: localhost:8082)
npm run dev:server                   # outro terminal: http://localhost:3000 (proxy /api → :8080)
```

### Testes
```bash
npm test                             # frontend (Vitest)
cd backend && ./mvnw test            # backend (inclui testes de segurança, sem precisar do Cognito)
```

### 📦 Coleção do Postman
A API exige login: a coleção [`clinica_ohb_postman_collection.json`](clinica_ohb_postman_collection.json) precisa do cookie
`q_session` de uma sessão aberta no navegador e do cabeçalho `X-Requested-With: JavaScript` nas alterações.

## 🔐 Acesso dos funcionários
- [Guia de acesso (funcionários)](docs/guia-acesso-funcionarios.md)
- [Manual do administrador do Cognito](docs/operacao/cognito.md)
- [Criação e proteção da conta AWS](docs/operacao/conta-aws.md)
