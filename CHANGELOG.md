# Changelog

Todas as mudanças relevantes deste projeto são registradas aqui.
Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e versionamento [SemVer](https://semver.org/lang/pt-BR/).
Regras de versionamento: [CONTRIBUTING.md](CONTRIBUTING.md).

## [Não lançado]

### Adicionado
- Base de conhecimento técnica: `docs/ARQUITETURA.md`, `docs/adr/`, `CONTRIBUTING.md`, `CHANGELOG.md`, `CLAUDE.md`.
- ADR 0001 (proposto): login com JWT + refresh token rotativo + 2FA TOTP.
- ADR 0002 (proposto): infraestrutura AWS de menor custo e pontos de decisão para o time.

## [0.1.0] - 14/12/2026

Linha de base (commit `40eb7fe`). Protótipo funcional com **autenticação simulada no front-end** e **API sem autenticação**:
não deve receber dados reais de pacientes.

### Funcionalidades existentes
- Cadastro de pacientes em 5 abas, com validação de CPF e e-mail, endereço automático por CEP (ViaCEP) e máscara `OHB-`.
- Prontuário central do paciente com histórico de sessões, documentos e impressão de fichas.
- Registro de sessão hiperbárica com checklist de segurança, sinais vitais, SAE e pressão ATA obrigatória.
- Agendamentos avulsos e em pacote (10/20 sessões), lembrete por WhatsApp e exportação `.ics`.
- Cofre digital: scanner por câmera, importação de PDF, filtros e compressão inteligente de imagem.
- Catálogo CID-11/CID-10 com busca sem acentos e fallback offline.
- Painel financeiro com guias TISS/TUSS e exportação.
- RBAC com 4 perfis e 21 permissões, matriz editável na UI (somente no cliente).
- Backend Quarkus com soft delete, upsert de pacientes, presigned URL S3 e Swagger.
- Deploy automático do frontend no GitHub Pages (modo demonstração com 50 pacientes fictícios).
- Testes: 74 no frontend (Vitest) e 38 no backend (Quarkus/RestAssured).

[Não lançado]: https://github.com/diogo-luzardo/camara-hiperbarica/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/diogo-luzardo/camara-hiperbarica/releases/tag/v0.1.0
