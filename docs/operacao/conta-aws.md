# Conta AWS: criação e configuração inicial

Registro de como a conta AWS da clínica deve ser criada e protegida. É o primeiro passo antes do Cognito
([cognito.md](cognito.md)) e da infraestrutura ([ADR 0002](../adr/0002-infraestrutura-aws-custos.md)).

## Decisão em aberto: em nome de quem fica a conta

| Opção | Prós | Pontos de atenção |
|---|---|---|
| **Pessoa física** (responsável técnico) | Mais simples de abrir agora | A clínica é a controladora dos dados dos pacientes (LGPD). Documentar por escrito que a conta é operada **em nome da clínica**, e não pode haver dependência de uma única pessoa para acessar o usuário raiz |
| **Pessoa jurídica** (CNPJ da clínica) | Nota fiscal em nome da empresa; a propriedade dos dados fica clara | Exige os dados da empresa no cadastro |

A AWS permite trocar depois o e-mail do usuário raiz, os dados de contato e a forma de pagamento.
Se a conta começar em nome de uma pessoa, já use um **e-mail da clínica** para facilitar a transferência.

**Decisão:** ____________________ · **Data:** ____/____/______

## 1. Antes de começar
- **E-mail dedicado e não pessoal** para o usuário raiz (ex.: `aws@suaclinica.com.br` ou um grupo `ti@`).
  Se a pessoa sair, a conta não fica presa ao e-mail dela.
- **Cartão** para cobrança (de preferência corporativo) e **CNPJ**, se a conta for da empresa.
- **Celular** para a verificação do cadastro.

## 2. Criar a conta
Em https://aws.amazon.com/pt/ → **Criar uma conta da AWS**:
- **Tipo de conta:** Profissional (ou Pessoal, conforme a decisão acima).
- **Plano:** **plano pago**. Pela documentação da AWS, os créditos de boas-vindas também valem nele (US$ 100 + até US$ 100 por atividades).
  O plano gratuito suspende a conta após 6 meses se não for convertido, o que não pode acontecer com prontuário.
  Confirme essas condições na tela de cadastro.
- **Suporte:** Basic (gratuito).

## 3. Proteger a conta (antes de criar qualquer recurso)
- [ ] **MFA no usuário raiz:** menu da conta → *Credenciais de segurança* → *Atribuir dispositivo de MFA* (aplicativo autenticador).
- [ ] **Guardar o acesso raiz com segurança:** senha num gerenciador de senhas. Defina quem mais, além do titular, consegue recuperar
      o acesso em emergência (ex.: envelope lacrado com o diretor) e registre aqui: ____________________
- [ ] **Nunca criar chaves de acesso (access keys) para o usuário raiz.**
- [ ] **IAM Identity Center** (gratuito): ativar na região São Paulo e criar um usuário pessoal com o conjunto de permissões
      *AdministratorAccess*, com MFA. Usar sempre esse usuário no dia a dia, nunca o raiz.
- [ ] **Região padrão:** no console, selecionar **América do Sul (São Paulo) sa-east-1**.
- [ ] **Contatos alternativos:** *Conta* → *Contatos alternativos* → e-mails de cobrança, operações e segurança.

## 4. Controle de custos
- [ ] **AWS Budgets:** *Billing* → *Budgets* → orçamento mensal com o teto aprovado pelo time (referência: US$ 60/mês, conforme o ADR 0002),
      com alertas por e-mail em **50%, 80% e 100%**.
- [ ] *Billing* → *Preferências de faturamento*: ativar o recebimento da fatura por e-mail.
- [ ] Anotar aqui a data de expiração dos créditos (página *Credits*): ____/____/______

## 5. Próximo passo
Com a conta protegida, criar o **Cognito de desenvolvimento** com o template `infra/cognito-user-pool.yaml`
([cognito.md](cognito.md)) e rodar a validação ponta a ponta do PR #1.
