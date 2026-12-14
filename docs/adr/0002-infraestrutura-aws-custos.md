# ADR 0002 — Infraestrutura AWS de menor custo

- **Status:** Proposto. Será decidido em reunião do time.
- **Data:** 14/12/2026
- **Contexto da empresa:** cerca de 8 funcionários, orçamento enxuto, dados de saúde (LGPD art. 11).

> Valores em **dólar por mês, sem impostos**. São estimativas feitas com preços públicos de dez/2026.
> Os preços de São Paulo vêm em parte de agregadores e devem ser confirmados no
> [AWS Pricing Calculator](https://calculator.aws/) com a região `sa-east-1` antes da contratação.
> A cobrança para empresas brasileiras pode incluir impostos locais: confirmar com a contabilidade.

## Recomendação resumida

Começar com **um servidor pequeno, um PostgreSQL gerenciado, S3 para prontuários e CloudFront no plano gratuito**,
sem load balancer, sem NAT Gateway, sem Multi-AZ e com logs no mínimo. Estimativa: **US$ 30–50/mês**.
Uma arquitetura "de livro" (ALB + Fargate + RDS Multi-AZ + NAT) custaria **US$ 200+/mês** para o mesmo uso.

| Item | Escolha recomendada | US$/mês (estimado) |
|---|---|---|
| Servidor da API (Quarkus) | EC2 `t4g.small` (2 GB) ou Lightsail 2 GB | 12–20 |
| Banco PostgreSQL | Lightsail Database (1 GB) ou RDS `db.t4g.micro` Single-AZ | 15–30 |
| Site + proteção | S3 + CloudFront, plano flat-rate **Free** (inclui WAF e DDoS) | 0 |
| Prontuários e fotos | S3 Standard → Glacier Instant Retrieval após 1 ano | 1–5 |
| Login + 2FA | Login próprio no Quarkus ou Cognito Essentials (grátis até 10.000 usuários ativos) | 0 |
| E-mail, DNS, IP público | SES, Route 53, 1 IPv4 | 4–5 |
| Logs | No próprio servidor, com rotação (ver D11) | 0 |
| **Total** | | **≈ 30–50** |

## Pontos de decisão

### D1. Região: São Paulo (`sa-east-1`) ou N. Virgínia (`us-east-1`)
- São Paulo custa mais: o S3 sai por cerca de US$ 0,0405/GB contra US$ 0,023, e o RDS micro por cerca de 2× o preço de N. Virgínia.
  Neste porte, a diferença total fica em torno de **US$ 10–20/mês**.
- São Paulo tem menor latência para os tablets e mantém os dados no Brasil, o que evita a discussão de transferência internacional (LGPD art. 33).
- **Recomendação:** São Paulo.

### D2. Servidor da aplicação
| Opção | Custo | Prós | Contras |
|---|---|---|---|
| **EC2 t4g.small** + Docker | ~US$ 15–20 com disco e IPv4 | Permite *IAM role*, então não há chave AWS gravada no servidor; preço cai com Savings Plan | Exige um pouco mais de conhecimento de AWS |
| Lightsail 2 GB | ~US$ 12, com IP e tráfego incluídos | O mais simples, preço fixo | Não suporta IAM role: precisa de chave de acesso guardada no servidor para usar o S3 |
| Lambda (Quarkus nativo) | Perto de US$ 0 | Paga só pelo uso | Cold start, build nativo e mais complexidade |
| Fargate + ALB | US$ 60+ | Escala sozinho | Caro para 8 usuários |
- **Recomendação:** EC2 t4g.small em subnet pública, com Security Group liberando só o CloudFront.

### D3. Banco de dados
| Opção | Custo | Observação |
|---|---|---|
| Lightsail Database PostgreSQL | ~US$ 15 | Backup automático e preço fixo |
| **RDS db.t4g.micro Single-AZ** | ~US$ 25–30 em SP | Backup com recuperação a qualquer ponto no tempo, criptografia e IAM; caminho natural para crescer |
| PostgreSQL no mesmo servidor | US$ 0 extra | Backup, atualização e segurança ficam por nossa conta. **Não recomendado** para prontuário |
| Multi-AZ | 2× o valor | Alta disponibilidade. Adiar até haver necessidade |
- **Recomendação:** RDS t4g.micro Single-AZ, com backups de 7 a 14 dias.

### D4. Entrega do site e proteção
- Frontend em S3 + **CloudFront plano flat-rate Free (US$ 0)**: 1 milhão de requisições e 100 GB/mês, WAF com 5 regras e proteção DDoS.
- O mesmo CloudFront encaminha `/api/*` para o servidor. Site e API ficam no **mesmo domínio**,
  o que simplifica o cookie seguro do login (ADR 0001), elimina o CORS e põe a API atrás do WAF.
- Certificado TLS gratuito pelo ACM. Domínio `.com.br` no Registro.br (custo anual baixo).

### D5. Armazenamento de prontuários (S3)
- O volume é pequeno com a compressão do scanner: 50 GB custam cerca de **US$ 2/mês** em SP.
- Regra de ciclo de vida: depois de 1 ano, os arquivos vão para **Glacier Instant Retrieval** (cerca de 5× mais barato, com abertura imediata).
- **Versionamento + Object Lock** (impede apagar ou alterar prontuários) com retenção de **20 anos**, conforme a Lei 13.787/2018, art. 6º.
- Bucket privado, criptografia SSE-S3 (gratuita) e acesso só por URL pré-assinada, como já está no código.

### D6. Login e 2FA
- **Login próprio no Quarkus (ADR 0001):** US$ 0, controle total, mas a segurança é responsabilidade nossa.
- **Amazon Cognito Essentials:** US$ 0 até 10.000 usuários ativos/mês. Já traz TOTP, passkeys, bloqueio e recuperação de senha. Em troca, prende mais à AWS e oferece menos liberdade de personalização.
- SMS é cobrado por mensagem e não é recomendado.
- **Decidir:** construir no Quarkus ou usar o Cognito. O custo é zero nos dois casos; a diferença está em manutenção e controle.

### D7. Ambientes (produção e beta/dev)
| Opção | Custo extra |
|---|---|
| Dev só local + produção na AWS | US$ 0 |
| **Beta no mesmo servidor** (outro container + outro banco no mesmo RDS) | ~US$ 0–2 |
| Beta em infraestrutura separada | +US$ 30–50 |
- **Regra:** a beta nunca recebe dados reais de pacientes.

### D8. Backup e recuperação
- Backup automático do RDS (incluído até o tamanho do banco) + versionamento do S3.
- Cópia para outra região ou conta: protege contra perda da conta ou desastre regional, mas dobra o custo de armazenamento do backup (centavos a poucos dólares).
- **Decidir:** quanto tempo o sistema pode ficar fora do ar (RTO) e quantos dados podemos perder (RPO).

### D9. Valor legal dos prontuários digitalizados
- Pela Lei 13.787/2018, para o digitalizado **substituir o papel**, a digitalização deve usar certificado digital **ICP-Brasil**.
  Isso tem custo anual de certificado e muda o fluxo do scanner.
- Se o papel continuar guardado, o digitalizado serve como cópia de consulta e esse custo não existe.
- **Decidir:** a clínica pretende descartar o papel?

### D10. Controle de gastos
- **AWS Budgets** com alertas por e-mail (US$ 0 para poucos orçamentos): alerta em 50%, 80% e 100% do valor aprovado.
- Conta nova: US$ 100 de crédito + até US$ 100 por atividades. O plano Free dura até 6 meses e depois exige passar para o plano pago.
- Após 2 a 3 meses estáveis, avaliar Savings Plan ou instância reservada de 1 ano (desconto relevante em EC2/RDS).
- Verificar elegibilidade a créditos de programas para startups (AWS Activate).

### D11. Logs e monitoramento no mínimo
Com 8 usuários, não precisamos de uma plataforma de logs.
- **Logs da aplicação:** ficam no disco do próprio servidor (Docker/journald) com rotação de **14 dias**. Custo US$ 0.
  Não enviar ao CloudWatch Logs por enquanto.
- **Monitoramento:** só as métricas básicas do EC2/RDS (gratuitas) e 2–3 alarmes (CPU alta, disco cheio, servidor fora do ar)
  avisando por e-mail. Esses alarmes ficam dentro da franquia gratuita do CloudWatch (confirmar os limites atuais).
- **Não ativar por enquanto:** logs do CloudFront e do WAF, VPC Flow Logs, eventos de dados do CloudTrail, GuardDuty.
- **Manter, porque é barato e tem peso legal:** o histórico de ações administrativas da conta (CloudTrail Event History,
  90 dias, gratuito) e a **trilha de auditoria de login e de acesso a prontuários** da própria aplicação.
  Essa trilha é uma tabela no banco (ADR 0001), não um serviço de logs: custa centavos e responde à LGPD/CFM
  ("quem acessou o prontuário de quem e quando").
- **Quando revisar:** ao passar de um servidor, ao ter um incidente que os logs locais não expliquem, ou por exigência de auditoria externa.

### D12. Load balancer: desnecessário neste porte
Um load balancer (ALB, ≈ US$ 16–25/mês) serve para dividir tráfego entre **vários** servidores e trocar versões sem parar o sistema.
Com 8 usuários e um servidor, ele não traz ganho:
- O **CloudFront** já faz o papel de porta de entrada: HTTPS com certificado grátis, WAF, proteção DDoS e cache do site.
- Um deploy causa de 10 a 30 segundos de indisponibilidade. Feito fora do horário de atendimento, ninguém percebe.
- **Quando passa a valer a pena:** dois ou mais servidores, exigência de deploy sem interrupção ou alta disponibilidade contratual.

## Custos escondidos a evitar
| Armadilha | Custo aproximado | Como evitamos |
|---|---|---|
| NAT Gateway | a partir de ~US$ 33/mês cada (mais caro em SP) + tráfego | Servidor em subnet pública com Security Group restrito; endpoint gateway do S3 (grátis) |
| Application Load Balancer | ~US$ 16–25/mês | CloudFront direto para o servidor |
| IPv4 público | US$ 3,65/mês por endereço | Só um IP |
| RDS Multi-AZ | 2× o banco | Adiado |
| CloudWatch Logs, logs do CloudFront/WAF, Flow Logs | Cobrança por GB ingerido e guardado | Logs no disco do servidor com rotação (D11) |
| GuardDuty, Security Hub, Config, KMS próprio | Pequenos, mas somam | Ativar conscientemente, item a item |

## Consequências
- Um único servidor é ponto único de falha: uma queda dura minutos até o restart ou a restauração. Isso é aceitável para 8 usuários, desde que o backup seja testado.
- A decisão D4 (mesmo domínio via CloudFront) altera o ADR 0001: o cookie de refresh fica mais simples e o CORS deixa de ser necessário.
